<?php
declare(strict_types=1);

require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../services/ClassLearningAccess.php';
require_once __DIR__.'/../services/AcademicWorkspaceAccess.php';
require_once __DIR__.'/../services/AcademixyJaas.php';
require_once __DIR__.'/../services/AcademixyJitsiPilot.php';
require_once __DIR__.'/../services/LearningPdf.php';
require_once __DIR__.'/../services/LearningAssessmentDraft.php';
require_once __DIR__.'/../services/SchoolOperations.php';
require_once __DIR__.'/../services/UploadPathService.php';

final class ClassroomController {
    private PDO $db;
    private ClassLearningAccess $access;

    public function __construct() {
        $this->db = getDB();
        $this->access = new ClassLearningAccess($this->db);
    }

    public function handle(string $action, array $params = [], string $room = ''): array {
        header('Cache-Control: no-store');
        try {
            if ($action === 'webhook') return $this->webhook();
            $testAction = in_array($action, ['library','list','create','join','roster','remove','status','end'], true);
            $actor = $this->access->actor(false, $testAction);
            if (isset($actor['school_role_test']) && !SchoolRoleTest::liveClassroomMode($actor)) {
                throw new DomainException('Use your own school account', 403);
            }
            // Test sessions and ordinary lessons use separate room namespaces.
            $testMode = SchoolRoleTest::liveClassroomMode($actor);
            $prefix = $testMode ? 'acq-' : 'acx-';
            if ($action === 'library') return $this->library($actor, $params);
            if ($action === 'add-resource') return $this->addResource($actor, $params);
            if ($action === 'download') return $this->download($actor, $room);
            if ($action === 'like') return $this->setLike($actor, $room, $params['liked'] ?? null);
            if ($action === 'draft') return $this->draft($actor, $params);
            $jitsi = $testMode ? AcademixyJitsiPilot::fromEnvironment() : null;
            $recordingClass = $jitsi?->classId($this->db);
            if ($recordingClass === null || $recordingClass !== SchoolRoleTest::liveClassroomClass($actor)) $jitsi = null;

            $recordingRoom = preg_match(AcademixyJitsiPilot::ROOM_PATTERN, $room) === 1;
            if ($recordingRoom && !$jitsi) throw new DomainException('Classroom not found', 404);
            $useJitsi = $jitsi && ($recordingRoom || in_array($action, ['create','list'], true));
            if ($useJitsi) {
                $this->requireCentralProof($actor);
                if ($action === 'create' || $recordingRoom) $prefix = 'acr-';
            }
            $jaas = $useJitsi ? null : $this->pilot($actor);
            if ($action === 'list') {
                $classes = $this->access->classes($actor);
                $query = $this->db->prepare('SELECT r.*,c.class_code,s.subject_code FROM live_classrooms r JOIN classes c ON c.id=r.class_id AND c.school_id=r.school_id
                    LEFT JOIN subjects s ON s.id=r.subject_id AND s.school_id=r.school_id WHERE r.school_id=? AND r.ends_at>? AND (r.room LIKE ? OR (r.room LIKE ? AND r.class_id=?)) ORDER BY r.ends_at LIMIT 200');
                $query->execute([$actor['school_id'], time(), $prefix.'%', 'acr-%', $jitsi ? $recordingClass : 0]);
                $visible = array_column($classes, null, 'class_code');
                $rooms = [];
                foreach ($query->fetchAll(PDO::FETCH_ASSOC) as $row) {
                    if (!isset($visible[$row['class_code']])) continue;
                    if (!$this->moduleAccess($actor,(int)$row['class_id'],$row['subject_id'])) continue;
                    $rooms[] = ['room'=>$row['room'],'title'=>$row['title'],'class_code'=>$row['class_code'],
                        'subject_code'=>$row['subject_code'],'ends_at'=>(int)$row['ends_at'],
                        'automatic_recording'=>str_starts_with($row['room'], 'acr-')];
                }
                return $this->ok(['rooms'=>$rooms, 'automatic_recording'=>$jitsi !== null]);
            }
            if ($action === 'create') {
                return $this->transaction(function () use ($actor, $params, $prefix, $recordingClass) {
                    $class = $this->access->classId($actor, $params['class_code'] ?? null);
                    if ($prefix === 'acr-' && $class !== $recordingClass) throw new DomainException('Test class required', 403);
                    if ($this->access->access($actor, $class, true) !== 'facilitator') throw new DomainException('Facilitator required', 403);
                    $title = $this->title($params['title'] ?? null);
                    $minutes = filter_var($params['minutes'] ?? null, FILTER_VALIDATE_INT, ['options'=>['min_range'=>5,'max_range'=>120]]);
                    if ($minutes === false) throw new DomainException('Choose 5 to 120 minutes', 422);
                    $subject=$this->module($actor,$class,$params['subject_code']??null);
                    $room = $prefix.bin2hex(random_bytes(16));
                    $this->db->prepare('INSERT INTO live_classrooms (room,school_id,class_id,title,ends_at,created_by,subject_id) VALUES (?,?,?,?,?,?,?)')
                        ->execute([$room,$actor['school_id'],$class,$title,time()+$minutes*60,$actor['user_id'],$subject]);
                    return $this->ok(['room'=>$room], 201);
                });
            }
            if (!preg_match('/\A'.$prefix.'[a-f0-9]{32}\z/', $room)) throw new DomainException('Classroom not found', 404);
            if ($recordingRoom && in_array($action, ['roster', 'remove'], true)) {
                throw new DomainException('Use the meeting participant controls', 409);
            }
            if ($action === 'remove') {
                $result = $this->transaction(fn() => $this->roomAction($actor, $jaas, 'remove', $room, $params));
                return $this->enforceRemoval($jaas, $room, $result);
            }
            return $this->transaction(fn() => $this->roomAction($actor, $jaas, $action, $room, $params, $recordingRoom ? $jitsi : null));
        } catch (DomainException $error) {
            http_response_code($error->getCode());
            return ['success'=>false,'message'=>$error->getMessage()];
        }
    }

    private function module(array $actor, int $class, mixed $code): ?int
    {
        if ($code===null || $code==='') return null;
        if (SchoolRoleTest::liveClassroomMode($actor)) throw new DomainException('Test lessons use the shared test class',403);
        return (new AcademicWorkspaceAccess($this->db))->subject($actor,$class,$code);
    }

    private function moduleAccess(array $actor, int $class, mixed $subject): bool
    {
        return $subject===null || ($actor['role']!=='teacher'
            || (new AcademicWorkspaceAccess($this->db))->assignedModule($actor,$class,(int)$subject));
    }

    private function pilot(array $actor): AcademixyJaas {
        if (!$this->pilotSchool($actor) || !($jaas = AcademixyJaas::fromEnvironment())) {
            throw new DomainException('Live classrooms are unavailable', 503);
        }
        $this->requireCentralProof($actor);
        return $jaas;
    }

    private function requireCentralProof(array $actor): void {
        $proof = SchoolRoleTest::liveClassroomMode($actor)
            ? $actor['school_role_test']['proof'] : ($actor['central_login'] ?? []);
        if (empty($proof['issuer']) || empty($proof['sub'])) {
            throw new DomainException('Sign in with IEOSUIA to join a live class', 403);
        }
    }

    private function pilotSchool(array $actor): bool {
        $query = $this->db->prepare("SELECT school_code FROM schools WHERE id=? AND status='active'");
        $query->execute([$actor['school_id']]);
        return $query->fetchColumn() === 'cdb8e45382e08';
    }

    private function roomAction(array $actor, ?AcademixyJaas $jaas, string $action, string $room, array $params,
        ?AcademixyJitsiPilot $jitsi = null): array {
        $query = $this->db->prepare('SELECT * FROM live_classrooms WHERE room=? AND school_id=? FOR UPDATE');
        $query->execute([$room,$actor['school_id']]);
        $classroom = $query->fetch(PDO::FETCH_ASSOC);
        if ($jitsi && $classroom && (int)$classroom['class_id'] !== $jitsi->classId($this->db)) {
            throw new DomainException('Classroom not found', 404);
        }
        $role = $classroom ? $this->access->access($actor, (int)$classroom['class_id'], true) : null;
        if (!$role || !$this->moduleAccess($actor,(int)$classroom['class_id'],$classroom['subject_id'])) {
            throw new DomainException('Access denied', 403);
        }
        $ended = (int)$classroom['ends_at'] <= time();
        if ($action === 'status') {
            if ($ended) return $this->ok(['state'=>'ended']);
            if ($jitsi) return $this->ok(['state'=>'active']);
            $query = $this->db->prepare("SELECT a.blocked_at, MAX(p.connected) AS connected, MAX(p.event_at) AS event_at
                FROM live_classroom_admissions a LEFT JOIN live_classroom_presence p ON a.provider_user=p.provider_user
                WHERE a.room=? AND a.user_id=? GROUP BY a.blocked_at");
            $query->execute([$room,$actor['user_id']]);
            $presence = $query->fetch(PDO::FETCH_ASSOC);
            if (!$presence) throw new DomainException('Classroom admission not found', 404);
            if ($presence['blocked_at'] !== null) return $this->ok(['state'=>'removed']);
            $since = filter_var($params['since'] ?? 0, FILTER_VALIDATE_INT);
            $state = (int)$presence['connected'] === 1 ? 'connected'
                : ($since !== false && $since > 0 && (int)$presence['event_at'] >= $since ? 'left' : 'waiting');
            return $this->ok(['state'=>$state]);
        }
        if ($action === 'end') {
            if ($role !== 'facilitator' || ((int)$classroom['created_by'] !== (int)$actor['user_id']
                && !in_array($actor['role'], ['admin','owner','master'],true))) {
                throw new DomainException('Only the host or school administrator can end this lesson', 403);
            }
            $this->db->prepare('UPDATE live_classrooms SET ends_at=LEAST(ends_at,?) WHERE room=? AND school_id=?')
                ->execute([time(),$room,$actor['school_id']]);
            return $this->ok(['state'=>'ended']);
        }
        if ($ended) throw new DomainException('This lesson has ended', 404);
        if ($action === 'join') {
            $query = $this->db->prepare('SELECT * FROM live_classroom_admissions WHERE room=? AND user_id=? FOR UPDATE');
            $query->execute([$room,$actor['user_id']]);
            $admission = $query->fetch(PDO::FETCH_ASSOC);
            if ($admission && $admission['blocked_at'] !== null) throw new DomainException('You were removed from this classroom', 403);
            $moderator = $role === 'facilitator';
            $participant = $admission['provider_user'] ?? 'acx-'.bin2hex(random_bytes(16));
            $this->db->prepare('INSERT INTO live_classroom_admissions (room,user_id,provider_user,moderator) VALUES (?,?,?,?)
                ON DUPLICATE KEY UPDATE moderator=VALUES(moderator)')->execute([$room,$actor['user_id'],$participant,(int)$moderator]);
            $expires = min((int)$classroom['ends_at'], (int)($actor['school_role_test']['expiry'] ?? PHP_INT_MAX));
            if ($jitsi) {
                return $this->ok(['provider'=>'jitsi','origin'=>$jitsi->origin,'room'=>$room,
                    'moderator'=>$moderator,'joined_at'=>(int)floor(microtime(true)*1000),
                    'automatic_recording'=>true,'token'=>$jitsi->ticket($room,$participant,$moderator,$expires)]);
            }
            return $this->ok(['app'=>$jaas->app,'room'=>$room,'moderator'=>$moderator,
                'joined_at'=>(int)floor(microtime(true)*1000),
                'recording'=>$moderator && !SchoolRoleTest::liveClassroomMode($actor) && getenv('ACADEMIXY_JAAS_RECORDING_ENABLED')==='true',
                'token'=>$jaas->ticket($room,$participant,$moderator,$expires,
                    !SchoolRoleTest::liveClassroomMode($actor) && getenv('ACADEMIXY_JAAS_RECORDING_ENABLED')==='true')]);
        }
        if ($role !== 'facilitator') throw new DomainException('Facilitator required', 403);
        if ($action === 'roster') {
            $query = $this->db->prepare("SELECT a.provider_user, CONCAT(s.first_name,' ',s.last_name) AS name, a.blocked_at, a.provider_banned_at,
                EXISTS(SELECT 1 FROM live_classroom_presence p WHERE p.provider_user=a.provider_user AND p.connected=1) AS connected
                FROM live_classroom_admissions a JOIN students s ON s.user_id=a.user_id AND s.school_id=? AND s.class_id=?
                WHERE a.room=? AND a.moderator=0 ORDER BY name");
            $query->execute([$actor['school_id'],$classroom['class_id'],$room]);
            return $this->ok($query->fetchAll(PDO::FETCH_ASSOC));
        }
        $ident = $params['participant'] ?? '';
        if (!is_string($ident) || !preg_match('/\Aacx-[a-f0-9]{32}\z/', $ident)) throw new DomainException('Learner not found', 404);
        $query = $this->db->prepare('SELECT a.user_id,a.provider_banned_at FROM live_classroom_admissions a JOIN students s ON s.user_id=a.user_id
            WHERE a.room=? AND a.provider_user=? AND a.moderator=0 AND a.user_id<>? AND s.school_id=? AND s.class_id=? FOR UPDATE');
        $query->execute([$room,$ident,$actor['user_id'],$actor['school_id'],$classroom['class_id']]);
        $learner = $query->fetch(PDO::FETCH_ASSOC);
        if (!$learner) throw new DomainException('Learner not found', 404);
        $this->db->prepare('UPDATE live_classroom_admissions SET blocked_by=?,blocked_at=? WHERE room=? AND provider_user=? AND blocked_at IS NULL')
            ->execute([$actor['user_id'],time(),$room,$ident]);
        return ['participant'=>$ident,'banned'=>$learner['provider_banned_at'] !== null];
    }

    private function enforceRemoval(AcademixyJaas $jaas, string $room, array $result): array {
        $target = $result['participant'];
        $banned = $result['banned'] || $jaas->ban($target);
        if ($banned) {
            $this->db->prepare('UPDATE live_classroom_admissions SET provider_banned_at=COALESCE(provider_banned_at,?) WHERE room=? AND provider_user=? AND blocked_at IS NOT NULL')
                ->execute([time(),$room,$target]);
        }
        $query = $this->db->prepare('SELECT endpoint FROM live_classroom_presence WHERE provider_user=? AND connected=1');
        $query->execute([$target]);
        $accepted = true;
        foreach ($query->fetchAll(PDO::FETCH_COLUMN) as $endpoint) {
            if (!$jaas->kick($room,$endpoint)) $accepted = false;
        }
        return $this->ok(['blocked'=>true,'provider_ban_accepted'=>$banned,'connected_kick_commands_accepted'=>$accepted], $banned && $accepted ? 200 : 202);
    }

    private function webhook(): array {
        $jaas = AcademixyJaas::fromEnvironment();
        $body = (string)($GLOBALS['REQUEST_BODY'] ?? '');
        if (!$jaas || !$jaas->authenticWebhook($body, (string)($_SERVER['HTTP_X_JAAS_SIGNATURE'] ?? ''), time())) {
            throw new DomainException('Webhook authentication required', 401);
        }
        $event = json_decode($body, true);
        $kind = $event['eventType'] ?? null;
        $roomPrefix = $jaas->app.'/';
        $fqn = $event['fqn'] ?? null;
        if ($kind === 'ROOM_DESTROYED' && ($event['appId'] ?? null) === $jaas->app
            && ($event['data']['isBreakout'] ?? null) === false && is_string($fqn) && str_starts_with($fqn,$roomPrefix)
            && is_int($event['timestamp'] ?? null) && abs(time()*1000-$event['timestamp']) <= 300000) {
            $room = substr($fqn,strlen($roomPrefix));
            if (preg_match('/\Aac[xq]-[a-f0-9]{32}\z/', $room)) {
                $this->db->prepare("UPDATE live_classrooms r JOIN schools s ON s.id=r.school_id
                    SET r.ends_at=LEAST(r.ends_at,?) WHERE r.room=? AND BINARY s.school_code='cdb8e45382e08'")
                    ->execute([intdiv($event['timestamp'],1000),$room]);
            }
            return $this->ok(null);
        }
        if (!in_array($kind,['PARTICIPANT_JOINED','PARTICIPANT_LEFT'], true)) return $this->ok(null);
        $ident = $event['data']['id'] ?? null;
        $endpoint = $event['data']['participantId'] ?? null;
        $time = $event['timestamp'] ?? null;
        if (($event['appId'] ?? null) !== $jaas->app || !is_string($fqn) || !str_starts_with($fqn,$roomPrefix)
            || !is_string($ident) || !preg_match('/\Aacx-[a-f0-9]{32}\z/', $ident)
            || !is_string($endpoint) || !preg_match('~\A(?:[^/\s]{1,240}/)?([A-Za-z0-9_-]{1,80})\z~', $endpoint,$parts)
            || !is_int($time) || abs(time()*1000-$time) > 300000) return $this->ok(null);
        $room = substr($fqn,strlen($roomPrefix));
        if (!preg_match('/\Aac[xq]-[a-f0-9]{32}\z/', $room)) return $this->ok(null);
        $endpoint = $parts[1];
        $connected = $kind === 'PARTICIPANT_JOINED';
        $blocked = $this->transaction(function () use ($room,$ident,$endpoint,$time,$connected) {
            $query = $this->db->prepare("SELECT a.blocked_at FROM live_classroom_admissions a JOIN live_classrooms r ON a.room=r.room
                JOIN schools s ON s.id=r.school_id WHERE r.room=? AND a.provider_user=? AND BINARY s.school_code='cdb8e45382e08' FOR UPDATE");
            $query->execute([$room,$ident]);
            $record = $query->fetch(PDO::FETCH_ASSOC);
            if (!$record) return false;
            $this->db->prepare('INSERT INTO live_classroom_presence (provider_user,endpoint,event_at,connected) VALUES (?,?,?,?)
                ON DUPLICATE KEY UPDATE connected=IF(VALUES(event_at)>event_at,VALUES(connected),IF(VALUES(event_at)=event_at,LEAST(connected,VALUES(connected)),connected)),
                event_at=GREATEST(VALUES(event_at),event_at)')->execute([$ident,$endpoint,$time,(int)$connected]);
            if (!$connected || $record['blocked_at'] === null) return false;
            $query = $this->db->prepare('SELECT 1 FROM live_classroom_presence WHERE provider_user=? AND endpoint=? AND event_at=? AND connected=1');
            $query->execute([$ident,$endpoint,$time]);
            return (bool)$query->fetchColumn();
        });
        if ($connected && $blocked && !$jaas->kick($room,$endpoint)) throw new DomainException('Removal pending', 503);
        return $this->ok(null);
    }

    private function library(array $actor, array $params): array {
        $classes = $this->access->classes($actor);
        if (SchoolRoleTest::liveClassroomMode($actor)) {
            if (isset($params['class_code']) && !in_array($params['class_code'], array_column($classes, 'class_code'), true)) {
                throw new DomainException('Class not found', 404);
            }
            return $this->ok(['classes'=>$classes,'resources'=>[],'drafts'=>false,'test_lessons'=>true]);
        }
        $drafts = LearningAssessmentDraft::settings() !== null && SchoolOperations::forActor($actor)?->allows('assessment.draft') && $this->pilotSchool($actor) && !empty($actor['central_login']['sub']);
        if (!isset($params['class_code'])) return $this->ok(['classes'=>$classes,'resources'=>[],'drafts'=>$drafts]);
        $class = $this->access->classId($actor,$params['class_code']);
        if (!$this->access->access($actor,$class)) throw new DomainException('Class not found',404);
        $subject=$this->module($actor,$class,$params['subject_code']??null);
        $query = $this->db->prepare('SELECT r.resource_code,r.subject_id,r.title,r.video_url,r.file_name,r.created_at,
            (SELECT COUNT(*) FROM class_learning_resource_likes l WHERE l.resource_code=r.resource_code) AS likes,
            EXISTS(SELECT 1 FROM class_learning_resource_likes l WHERE l.resource_code=r.resource_code AND l.user_id=?) AS liked
            FROM class_learning_resources r WHERE r.school_id=? AND r.class_id=? AND r.subject_id <=> ? ORDER BY r.created_at DESC,r.resource_code LIMIT 100');
        $query->execute([$actor['user_id'],$actor['school_id'],$class,$subject]);
        $resources=$query->fetchAll(PDO::FETCH_ASSOC);
        foreach ($resources as &$resource) unset($resource['subject_id']);
        return $this->ok(['classes'=>$classes,'resources'=>$resources,'drafts'=>$drafts]);
    }

    private function addResource(array $actor, array $params): array {
        $class = $this->access->classId($actor,$params['class_code'] ?? null);
        if ($this->access->access($actor,$class) !== 'facilitator') throw new DomainException('Facilitator required',403);
        $title = $this->title($params['title'] ?? null);
        $subject=$this->module($actor,$class,$params['subject_code']??null);
        $video = $params['video_url'] ?? '';
        $resourceUrl = $params['resource_url'] ?? '';
        $bytes = LearningPdf::upload('document');
        $mp4 = self::uploadedVideo();
        $name = null;
        if ($resourceUrl !== '' && $video === '' && $bytes === null && $mp4 === null && self::validResourceLink($resourceUrl)) {
            $video = $resourceUrl;
        } elseif ($resourceUrl === '' && $video !== '' && $bytes === null && $mp4 === null && is_string($video) && preg_match(
            '~\Ahttps://(?:www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}|youtu\.be/[A-Za-z0-9_-]{11}|vimeo\.com/[0-9]{1,16})\z~',$video)) {
            // Store only a curated link. Browser loads it after the user clicks.
        } elseif ($resourceUrl === '' && $video === '' && $bytes !== null && $mp4 === null) {
            $name = $title.'.pdf';
        } elseif ($resourceUrl === '' && $video === '' && $bytes === null && $mp4 !== null) {
            $name = $title.'.mp4';
            $bytes = $mp4;
        } else {
            throw new DomainException('Choose one PDF, MP4, supported video link or HTTPS resource',422);
        }
        $this->db->prepare('INSERT INTO class_learning_resources (resource_code,school_id,class_id,title,video_url,file_name,file_bytes,created_by,subject_id) VALUES (?,?,?,?,?,?,?,?,?)')
            ->execute([bin2hex(random_bytes(16)),$actor['school_id'],$class,$title,$video ?: null,$name,$bytes,$actor['user_id'],$subject]);
        return $this->ok(null,201);
    }

    private static function validResourceLink(mixed $url): bool
    {
        if (!is_string($url) || strlen($url)>500 || !str_starts_with($url,'https://')
            || str_contains($url,'\\') || !filter_var($url,FILTER_VALIDATE_URL)) return false;
        $parts=parse_url($url);
        return is_array($parts) && isset($parts['host']) && !isset($parts['user']) && !isset($parts['pass'])
            && !filter_var(trim($parts['host'],'[]'), FILTER_VALIDATE_IP)
            && str_contains($parts['host'],'.');
    }

    private static function uploadedVideo(): ?string
    {
        $file=$_FILES['video_file']??null;
        if ($file===null || ($file['error']??null)===UPLOAD_ERR_NO_FILE) return null;
        $path=$file['tmp_name']??null;
        $size=$file['size']??null;
        if (($file['error']??null)!==UPLOAD_ERR_OK || !is_string($path) || !is_uploaded_file($path)
            || !is_int($size) || $size<16 || $size>5*1024*1024 || UploadPathService::detectUploadedMime($path)!=='video/mp4') {
            throw new DomainException('Upload an MP4 video up to 5 MB',422);
        }
        $bytes=file_get_contents($path);
        if (!is_string($bytes) || strlen($bytes)!==$size || substr($bytes,4,4)!=='ftyp') {
            throw new DomainException('The MP4 video could not be read',422);
        }
        return $bytes;
    }

    private function setLike(array $actor, string $code, mixed $liked): array {
        if (!is_bool($liked)) throw new DomainException('Choose whether to like the resource',422);
        return $this->transaction(function () use ($actor,$code,$liked) {
            $query = $this->db->prepare('SELECT class_id,subject_id FROM class_learning_resources WHERE resource_code=? AND school_id=?');
            $query->execute([$code,$actor['school_id']]);
            $resource=$query->fetch(PDO::FETCH_ASSOC);
            if (!$resource || !$this->access->access($actor,(int)$resource['class_id'],true)
                || !$this->moduleAccess($actor,(int)$resource['class_id'],$resource['subject_id'])) {
                throw new DomainException('Access denied',403);
            }
            $sql = $liked
                ? 'INSERT INTO class_learning_resource_likes (resource_code,user_id) VALUES (?,?) ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)'
                : 'DELETE FROM class_learning_resource_likes WHERE resource_code=? AND user_id=?';
            $this->db->prepare($sql)->execute([$code,$actor['user_id']]);
            $query = $this->db->prepare('SELECT COUNT(*) FROM class_learning_resource_likes WHERE resource_code=?');
            $query->execute([$code]);
            return $this->ok(['liked'=>$liked,'likes'=>(int)$query->fetchColumn()]);
        });
    }

    private function download(array $actor, string $code): array {
        $query = $this->db->prepare('SELECT class_id,subject_id,file_name FROM class_learning_resources WHERE resource_code=? AND school_id=? AND file_bytes IS NOT NULL');
        $query->execute([$code,$actor['school_id']]);
        $file = $query->fetch(PDO::FETCH_ASSOC);
        if (!$file || !$this->access->access($actor,(int)$file['class_id'])
            || !$this->moduleAccess($actor,(int)$file['class_id'],$file['subject_id'])) throw new DomainException('Access denied',403);
        $query = $this->db->prepare('SELECT file_bytes FROM class_learning_resources WHERE resource_code=? AND school_id=? AND class_id=?');
        $query->execute([$code,$actor['school_id'],$file['class_id']]);
        $bytes = $query->fetchColumn();
        if (!is_string($bytes)) throw new DomainException('Access denied',403);
        if (is_string($file['file_name']) && str_ends_with(strtolower($file['file_name']),'.mp4')) {
            header('Content-Type: video/mp4');
            header('X-Content-Type-Options: nosniff');
            header("Content-Disposition: attachment; filename=video.mp4; filename*=UTF-8''".rawurlencode($file['file_name']));
            header('Content-Length: '.strlen($bytes));
            echo $bytes;
            exit;
        }
        LearningPdf::download($bytes,$file['file_name']);
    }

    private function draft(array $actor, array $params): array {
        $ops=new SchoolOperations($this->db,$actor);
        $ops->requireWrite();
        $ops->need('assessment.draft');
        if (!$ops->ownSession) SchoolOperations::deny();
        $selection = LearningAssessmentDraft::selection($params);
        $settings = LearningAssessmentDraft::settings();
        if (!$settings || !$this->pilotSchool($actor) || empty($actor['central_login']['sub'])) {
            throw new DomainException('Assessment drafting is unavailable',503);
        }
        $this->transaction(function () use ($actor,$params) {
            $class = $this->access->classId($actor,$params['class_code'] ?? null);
            if ($this->access->access($actor,$class,true) !== 'facilitator') throw new DomainException('Facilitator required',403);
            $school = $actor['school_id'];
            $date = gmdate('Y-m-d');
            $this->db->prepare('INSERT INTO school_learning_ai_budget (school_id,usage_day) VALUES (?,?)
                ON DUPLICATE KEY UPDATE school_id=VALUES(school_id)')->execute([$school,$date]);
            $charge = $this->db->prepare('UPDATE school_learning_ai_budget SET attempts=attempts+1 WHERE school_id=? AND usage_day=? AND attempts<20');
            $charge->execute([$school,$date]);
            if ($charge->rowCount() !== 1) throw new DomainException('The daily school draft limit has been reached',429);
            return [];
        });
        return $this->ok(['draft'=>LearningAssessmentDraft::request($selection,$settings)]);
    }

    private function title(mixed $title): string {
        if (!is_string($title) || trim($title) === '' || mb_strlen($title) > 120 || preg_match('/[\x00-\x1f\x7f]/',$title)) {
            throw new DomainException('Enter a title of up to 120 characters',422);
        }
        return trim($title);
    }

    private function transaction(callable $work): mixed {
        $this->db->beginTransaction();
        try {
            $result = $work();
            $this->db->commit();
            return $result;
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $error;
        }
    }

    private function ok(mixed $data, int $status = 200): array {
        http_response_code($status);
        return ['success'=>true,'data'=>$data];
    }
}
