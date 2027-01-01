<?php
declare(strict_types=1);

require_once __DIR__.'/../services/ClassLearningAccess.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../services/LearningPdf.php';
require_once __DIR__.'/../config/db.php';

require_once __DIR__.'/../services/NoticeAudience.php';
require_once __DIR__.'/../services/SchoolOperations.php';
final class SchoolAnnouncementController
{
    public function __construct(private PDO $db) {}

    public static function dispatch(string $action, array $input, ?string $code = null): array
    {
        header('Cache-Control: no-store');
        try {
            $db = getDB();
            $actor = (new ClassLearningAccess($db))->actor($action === 'list', allowTestWorkspace: true);
            $controller = new self($db);
            return match ($action) {
                'tools' => $controller->tools($actor,$input),
                'list' => $controller->index($actor,$input),
                'publish' => $controller->publish($actor, $input),
                'attachment' => $controller->download($actor, $code),
                'acknowledge' => $controller->acknowledge($actor, $code, $input),
                'acknowledgements' => $controller->acknowledgements($actor, $code, $input['page'] ?? '1'),
            };
        } catch (DomainException $error) {
            return ApiResponse::error($error->getMessage(), $error->getCode());
        }
    }

    private function tools(array $actor,array $input):array
    {
        $auth=$this->authority($actor);
        if (!$this->author($auth))
            throw new DomainException('Publishing access required',403);
        $school=(int)$actor['school_id'];
        $user=(int)$actor['user_id'];
        $resolver=new NoticeAudience($this->db,$actor);
        $action=$input['action']??'';
        if (in_array($action,['event-preview','event-remind'],true)) {
            if (!in_array($auth['role'],['admin','owner'],true)) throw new DomainException('School administrator required.',403);
            RBACMiddleware::requirePermission('events.update');
            $this->db->beginTransaction();
            try {
                $q=$this->db->prepare("SELECT id,title,reminder_at IS NULL OR reminder_at<UTC_TIMESTAMP()-INTERVAL 1 DAY allowed FROM events
                    WHERE school_id=? AND id=? AND is_public=1 AND COALESCE(JSON_LENGTH(target_audience),0)=0
                    AND status IN ('scheduled','ongoing') AND COALESCE(end_date,start_date)>=DATE(UTC_TIMESTAMP()+INTERVAL 2 HOUR) FOR UPDATE");
                $q->execute([$school,(int)($input['event']??0)]);
                $event=$q->fetch(PDO::FETCH_ASSOC);
                if (!$event || !$event['allowed']) throw new DomainException('Choose an upcoming school-wide event. Reminders are limited to once per day.',409);
                $from=" FROM users u WHERE u.school_id=? AND u.status='active' AND u.id<>?
                    AND NOT EXISTS (SELECT 1 FROM campus_event_answers a WHERE a.school_id=u.school_id AND a.event_id=? AND a.user_id=u.id)";
                $args=[$school,$user,$event['id']];
                $q=$this->db->prepare('SELECT COUNT(*)'.$from);
                $q->execute($args);
                $count=(int)$q->fetchColumn();
                if ($action==='event-remind') {
                    if (!$count || ($input['count']??null)!==$count) throw new DomainException('Audience changed. Check again.',409);
                    $q=$this->db->prepare("INSERT INTO notifications(school_id,user_id,type,title,message)
                        SELECT u.school_id,u.id,'info','Are you coming?',?".$from);
                    $q->execute(['Open Events to reply to '.mb_substr($event['title'],0,150),...$args]);
                    if ($q->rowCount()!==$count) throw new DomainException('Audience changed. Check again.',409);
                    $this->db->prepare('UPDATE events SET reminder_at=UTC_TIMESTAMP() WHERE school_id=? AND id=?')->execute([$school,$event['id']]);
                }
                $this->db->commit();
                return ApiResponse::success(['count'=>$count]);
            } catch (Throwable $e) {
                if ($this->db->inTransaction()) $this->db->rollBack();
                throw $e;
            }
        }
        if ($action==='preview') {
            [, $ids]=$resolver->resolve($input);
            return ApiResponse::success(['count'=>count($ids),'faces'=>array_map(fn($id)=>$id%10,array_slice($ids,0,8))]);
        }
        if ($action==='save') {
            $kind=$input['kind']??'';
            $title=$input['title']??'';
            $details=$input['details']??'';
            if (!in_array($kind,['draft','template'],true) || !is_string($title) || !is_string($details)
                || trim($title)==='' || mb_strlen($title)>120 || mb_strlen($details)>4000)
                throw new DomainException('Enter a title and up to 4000 characters.',422);
            $body=json_encode(compact('title','details'),JSON_THROW_ON_ERROR);
            $this->db->prepare('INSERT INTO notice_saved(school_id,user_id,kind,content,updated_at) VALUES (?,?,?,?,UTC_TIMESTAMP())')
                ->execute([$school,$user,$kind,$body]);
            return ApiResponse::success(['saved'=>true]);
        }
        if ($action==='remove') {
            $this->db->prepare('DELETE FROM notice_saved WHERE school_id=? AND user_id=? AND id=?')
                ->execute([$school,$user,(int)($input['id']??0)]);
            return ApiResponse::success(['removed'=>true]);
        }
        if ($action!=='remind') throw new DomainException('Choose an action',422);
        $this->db->beginTransaction();
        try {
            $code=$input['notice_code']??'';
            $q=$this->db->prepare("SELECT a.* FROM school_announcements a WHERE school_id=? AND author_id=? AND notice_code=?
                AND ".self::RELEASED." AND reply_mode<>'none' AND (reply_by IS NULL OR reply_by>UTC_TIMESTAMP())
                AND (reminded_at IS NULL OR reminded_at<UTC_TIMESTAMP()-INTERVAL 1 DAY) FOR UPDATE");
            $q->execute([$school,$user,$code]);
            $row=$q->fetch(PDO::FETCH_ASSOC);
            if (!$row) throw new DomainException('Reminders require an active message and are limited to once per day.',409);
            $target=$row['target_json']?json_decode($row['target_json'],true):$row;
            [, $ids]=$resolver->resolve($target);
            $q=$this->db->prepare("INSERT INTO notifications(school_id,user_id,type,title,message)
                SELECT ?,?,'info','Response requested',? FROM DUAL WHERE NOT EXISTS
                (SELECT 1 FROM school_announcement_acknowledgements WHERE notice_code=? AND user_id=?)
                AND (? IS NULL OR EXISTS (SELECT 1 FROM notice_targets WHERE notice_code=? AND user_id=?))");
            $sent=0;
            foreach ($ids as $id) if ($id!==$user) {
                $q->execute([$school,$id,'Open Communications → Announcements · '.$row['title'],$code,$id,$row['target_json'],$code,$id]);
                $sent+=$q->rowCount();
            }
            $this->db->prepare('UPDATE school_announcements SET reminded_at=UTC_TIMESTAMP() WHERE notice_code=?')->execute([$code]);
            $this->db->commit();
            return ApiResponse::success(['count'=>$sent]);
        } catch(Throwable $e) {
            $this->db->rollBack();
            throw $e;
        }
    }

    private function author(array $auth):bool
    {
        return $this->canPublish($auth) || ($auth['role']==='teacher' && $auth['access_level']!=='view' && $auth['internal']);
    }

    private function canPublish(array $authority): bool
    {
        return in_array($authority['role'], ['owner','master','admin'], true)
            && $authority['access_level'] !== 'view' && $authority['internal'];
    }

    private function authority(array $actor, bool $lock = false): array
    {
        $current = AuthMiddleware::actorSchoolAuthority($actor, $lock);
        if (!$current || $current['role'] !== $actor['role']) {
            throw new DomainException('School access denied.', 403);
        }
        $current['internal']=SchoolOperations::forActor($actor)?->allows('messages.internal') ?? false;
        return $current;
    }

    private function recipients(string $role, int $user): array
    {
        $params = [];
        // Learners and guardians must have a current school-scoped record. Match no email or phone fields.
        $family = match ($role) {
            'student' => "s.user_id=?",
            'parent' => "EXISTS (SELECT 1 FROM student_parents sp JOIN parents p ON p.id=sp.parent_id
                AND p.school_id=s.school_id AND p.status='active' AND p.user_id=?
                WHERE sp.student_id=s.id AND sp.relation IN ('father','mother','guardian'))",
            default => null,
        };
        $visibility = "(a.audience='school'";
        if ($family !== null) {
            $visibility .= " OR EXISTS (
                SELECT 1 FROM students s WHERE s.school_id=a.school_id AND s.status='active' AND $family
                AND ((a.audience='grade' AND BINARY s.grade=BINARY a.grade)
                    OR (a.audience='group' AND EXISTS (
                        SELECT 1 FROM contact_group_members m JOIN contacts c ON c.id=m.contact_id
                        AND c.school_id=a.school_id AND c.source_active=1 AND c.source_type='student' AND c.source_id=s.id
                        WHERE m.group_id=a.group_id AND EXISTS (SELECT 1 FROM contact_groups g WHERE g.id=m.group_id AND g.school_id=a.school_id)
                    )))
            )";
            $params[] = $user;
        }
        // A directly selected guardian or staff contact is eligible only through its linked school record.
        $direct = match ($role) {
            'parent' => ['parents', 'parent', "r.status='active'"],
            'teacher' => ['teachers', 'teacher', "r.status='active'"],
            'staff' => ['staff', 'staff', "r.status='active'"],
            'driver' => ['drivers', 'driver', "r.employment_status='active'"],
            default => null,
        };
        if ($direct !== null) {
            [$table, $type, $active] = $direct;
            $visibility .= " OR (a.audience='group' AND EXISTS (
                SELECT 1 FROM contact_group_members m JOIN contacts c ON c.id=m.contact_id
                AND c.school_id=a.school_id AND c.source_active=1 AND c.source_type=?
                JOIN $table r ON r.id=c.source_id AND r.school_id=a.school_id AND $active AND r.user_id=?
                WHERE m.group_id=a.group_id AND EXISTS (SELECT 1 FROM contact_groups g WHERE g.id=m.group_id AND g.school_id=a.school_id)
            ))";
            array_push($params, $type, $user);
        }
        return ["((a.target_json IS NULL AND $visibility)) OR (a.target_json IS NOT NULL AND EXISTS
            (SELECT 1 FROM notice_targets nt WHERE nt.notice_code=a.notice_code AND nt.user_id=?)))", [...$params,$user]];
    }

    private const RELEASED = '(a.scheduled_at IS NULL OR a.scheduled_at<=UTC_TIMESTAMP())';

    private function index(array $actor,array $input): array
    {
        $history=isset($input['history_page']);
        $page=max(1,min(1000000,(int)($input['history_page']??1)));
        $size=$history?25:100;
        $offset=($page-1)*$size;
        $focus=$input['focus']??'';
        if (!is_string($focus)||($focus!==''&&!preg_match('/^[0-9a-f]{32}$/D',$focus))) throw new DomainException('Invalid message reference.',422);
        if ($focus!=='') $offset=0;
        $authority = $this->authority($actor);
        $school = (int)$actor['school_id'];
        $user = (int)$actor['user_id'];
        $testView = isset($actor['school_role_test']) && !SchoolRoleTest::workspaceMode($actor);
        $publisher = !$testView && $this->canPublish($authority);
        [$recipient, $bindings] = $this->recipients($authority['role'], $user);
        $eligible = self::RELEASED." AND $recipient";
        $author=!$testView && $this->author($authority);
        $visibility = $publisher ? '' : ($author?" AND (a.author_id=$user OR ($eligible))":" AND $eligible");
        $canInteract = $author ? "($eligible)" : '1';
        $count = $author
            ? ', (SELECT COUNT(*) FROM school_announcement_acknowledgements r WHERE r.notice_code=a.notice_code) AS acknowledgement_count'
            : '';
        if ($focus!=='') $visibility.=' AND a.notice_code='.$this->db->quote($focus);
        $query = $this->db->prepare("SELECT a.author_id=$user AS mine,a.notice_code,a.title,a.details,a.reply_mode,a.reply_by,a.reply_options,ack.choice,a.audience,a.audience_label,a.published_at,a.scheduled_at,
                ".self::RELEASED." AS released, $canInteract AS can_interact, f.file_name, ack.acknowledged_at $count
            FROM school_announcements a
            LEFT JOIN school_announcement_files f ON f.notice_code=a.notice_code
            LEFT JOIN school_announcement_acknowledgements ack ON ack.notice_code=a.notice_code AND ack.user_id=?
            WHERE a.school_id=? $visibility
            ORDER BY COALESCE(a.scheduled_at,a.published_at) DESC,a.notice_code DESC LIMIT $size OFFSET $offset");
        $query->execute([...($author?$bindings:[]),$user,$school,...($publisher?[]:$bindings)]);
        $notices = $query->fetchAll(PDO::FETCH_ASSOC);
        foreach ($notices as &$notice) {
            $notice['mine']=(bool)$notice['mine'];
            if (!$publisher && !$notice['mine']) unset($notice['acknowledgement_count']);
            $notice['reply_options']=json_decode($notice['reply_options']??'[]',true);
            $notice['thread']=$notice['reply_mode']==='open' && $notice['acknowledged_at'] ? $this->thread($notice['notice_code'],$user) : [];
            $notice['released'] = (bool)$notice['released'];
            $notice['can_interact'] = !$testView && (bool)$notice['can_interact'];
            if (isset($notice['acknowledgement_count'])) $notice['acknowledgement_count'] = (int)$notice['acknowledgement_count'];
        }
        unset($notice);
        $result = ['can_publish'=>$publisher,'notices'=>$notices];
        if ($author) {
            $result['choices']=(new NoticeAudience($this->db,$actor))->choices();
            $saved=$this->db->prepare('SELECT id,kind,content,updated_at FROM notice_saved WHERE school_id=? AND user_id=? ORDER BY updated_at DESC,id DESC');
            $saved->execute([$school,$user]);
            $result['saved']=array_map(fn($r)=>['id'=>$r['id'],'kind'=>$r['kind'],'updated'=>$r['updated_at']]+json_decode($r['content'],true),$saved->fetchAll(PDO::FETCH_ASSOC));
        }
        if ($publisher) {
            $query = $this->db->prepare("SELECT DISTINCT BINARY grade AS grade FROM students
                WHERE school_id=? AND status='active' AND TRIM(COALESCE(grade,''))<>'' ORDER BY grade");
            $query->execute([$school]);
            $result['grades'] = $query->fetchAll(PDO::FETCH_COLUMN);
            $query = $this->db->prepare("SELECT id,name FROM contact_groups WHERE school_id=? ORDER BY name,id");
            $query->execute([$school]);
            $result['groups'] = $query->fetchAll(PDO::FETCH_ASSOC);
        }
        return ApiResponse::success($result);
    }

    private function publish(array $actor, array $input): array
    {
        $school = (int)$actor['school_id'];
        $this->db->beginTransaction();
        try {
            if (!$this->author($this->authority($actor, true))) {
                throw new DomainException('School leadership access is required to publish announcements.', 403);
            }
            if (isset($_POST['announcement'])) {
                $input = is_string($_POST['announcement']) ? json_decode($_POST['announcement'], true) : null;
                if (!is_array($input)) throw new DomainException('Invalid announcement.', 422);
            }
            $code = $input['notice_code'] ?? null;
            $title = trim(is_string($input['title'] ?? null) ? $input['title'] : '');
            $details = trim(is_string($input['details'] ?? null) ? $input['details'] : '');
            $audience = $input['audience'] ?? null;
            $custom=in_array($audience,['class','module','people','role'],true);
            if ($actor['role']==='teacher' && !in_array($audience,['class','module'],true)) throw new DomainException('Choose an assigned class.',403);
            $targetJson=$custom?json_encode(['audience'=>$audience,'target'=>$input['target']??null],JSON_THROW_ON_ERROR):null;
            if ($custom) {
                [$label,$ids]=(new NoticeAudience($this->db,$actor))->resolve($input);
                if (!$ids) throw new DomainException('No eligible recipients.',422);
                $audience='school';
            }
            $grade = $input['grade'] ?? null;
            $group = $input['group_id'] ?? null;
            if (!is_string($code) || !preg_match('/\A[a-f0-9]{32}\z/', $code)
                || $title === '' || mb_strlen($title) > 120 || $details === '' || mb_strlen($details) > 4000
                || !in_array($audience, ['school','grade','group'], true)
                || ($audience === 'grade' ? (!is_string($grade) || trim($grade) === '' || mb_strlen($grade) > 50) : $grade !== null)
                || ($audience === 'group' ? (!is_int($group) || $group < 1) : $group !== null)) {
                throw new DomainException('Enter a title and message, then select one audience.', 422);
            }
            $scheduled = $this->schedule($input['scheduled_at'] ?? null);
            $mode=$input['reply_mode']??'confirm';
            $options=$input['reply_options']??[];
            if (!in_array($mode,['confirm','none','quick','open'],true) || !is_array($options) || !array_is_list($options)
                || ($mode==='quick'?(count($options)<2 || count($options)>5):count($options)>0))
                throw new DomainException('Choose a reply setting. Quick answers require two to five choices.',422);
            foreach ($options as &$option) {
                if (!is_string($option) || trim($option)==='' || mb_strlen($option)>100) throw new DomainException('Use short, non-empty choices.',422);
                $option=trim($option);
            }
            unset($option);
            if (count(array_unique(array_map('mb_strtolower',$options)))!==count($options)) throw new DomainException('Use distinct choices.',422);
            $replyBy=$this->schedule($input['reply_by']??null);
            if ($replyBy && ($mode==='none' || $replyBy<=($scheduled??gmdate('Y-m-d H:i:s'))))
                throw new DomainException('Choose an answer deadline after publication.',422);
            $bytes=$hash=null;
            if (isset($_FILES['document']) && ($_FILES['document']['error']??null)!==UPLOAD_ERR_NO_FILE) {
                [$bytes,,$hash]=LearningPdf::document('document');
            }
            $previous = $this->db->prepare('SELECT a.*, f.file_sha256 FROM school_announcements a
                LEFT JOIN school_announcement_files f ON f.notice_code=a.notice_code WHERE a.notice_code=? FOR UPDATE');
            $previous->execute([$code]);
            $existing = $previous->fetch(PDO::FETCH_ASSOC);
            if ($existing) {
                if ((int)$existing['school_id'] !== $school || (int)$existing['author_id'] !== (int)$actor['user_id']
                    || $existing['target_json']!==$targetJson || $existing['title'] !== $title || $existing['details'] !== $details || $existing['audience'] !== $audience
                    || $existing['reply_mode']!==$mode || json_decode($existing['reply_options']??'[]',true)!==$options || $existing['reply_by']!==$replyBy
                    || $existing['scheduled_at'] !== $scheduled || $existing['file_sha256'] !== $hash
                    || $existing['grade'] !== $grade || ($existing['group_id'] === null ? null : (int)$existing['group_id']) !== $group) {
                    throw new DomainException('This notice identifier has already been used.', 409);
                }
                $status = 200;
            } else {
                if ($scheduled !== null && $scheduled <= gmdate('Y-m-d H:i:s')) {
                    throw new DomainException('Schedule the announcement for a future time.', 422);
                }
                if (!$custom) $label = $this->audienceLabel($school, $audience, $grade, $group);
                if ($bytes!==null) {
                    // The school lock in authority() serialises uploads to this inbox.
                    $usage=$this->db->prepare('SELECT COALESCE(SUM(OCTET_LENGTH(f.file_data)),0)
                        FROM school_announcements a JOIN school_announcement_files f ON f.notice_code=a.notice_code WHERE a.school_id=?');
                    $usage->execute([$school]);
                    if ((int)$usage->fetchColumn()+strlen($bytes)>5368709120)
                        throw new DomainException('This school has reached the 5 GB limit for announcement attachments.',413);
                    // Existing schools keep their configured inbox policy. A required scan must pass before insertion.
                    if (getenv('ACADEMIXY_INBOX_SCAN_REQUIRED')==='true') {
                        require_once __DIR__.'/../services/ModuleScanner.php';
                        ModuleScanner::verify($_FILES['document']['tmp_name']);
                    }
                }
                $this->db->prepare("INSERT INTO school_announcements
                    (notice_code,school_id,author_id,audience,grade,group_id,audience_label,title,details,scheduled_at,published_at,reply_mode,reply_options,reply_by,target_json)
                    VALUES (?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(),?,?,?,?)")
                    ->execute([$code,$school,$actor['user_id'],$audience,$grade,$group,$label,$title,$details,$scheduled,$mode,json_encode($options,JSON_THROW_ON_ERROR),$replyBy,$targetJson]);
                if ($custom) {
                    $add=$this->db->prepare('INSERT INTO notice_targets VALUES (?,?)');
                    foreach ($ids as $id) $add->execute([$code,$id]);
                }
                if ($bytes !== null) {
                    $fileName = preg_replace('~[\x00-\x1f\x7f/<>:"|?*]~u', '_', str_replace(chr(92), '_', $title)).'.pdf';
                    $this->db->prepare('INSERT INTO school_announcement_files (notice_code,file_name,file_sha256,file_data) VALUES (?,?,?,?)')
                        ->execute([$code,$fileName,$hash,$bytes]);
                }
                $status = 201;
            }
            $this->db->commit();
            return ApiResponse::success(['notice_code'=>$code], $scheduled === null ? 'Announcement published' : 'Announcement scheduled', $status);
        } catch (Throwable $failure) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $failure;
        }
    }

    private function schedule(mixed $value): ?string
    {
        if ($value === null) return null;
        $date = is_string($value) ? DateTimeImmutable::createFromFormat('!Y-m-d\TH:i:s\Z', $value, new DateTimeZone('UTC')) : false;
        if ($date === false || $date->format('Y-m-d\TH:i:s\Z') !== $value || (int)$date->format('Y') > 9999) {
            throw new DomainException('Enter a valid scheduled time.', 422);
        }
        return $date->format('Y-m-d H:i:s');
    }

    private function download(array $actor, string $code): never
    {
        $authority = $this->authority($actor);
        [$recipient,$bindings] = $this->recipients($authority['role'], (int)$actor['user_id']);
        $query = $this->db->prepare("SELECT f.file_name,f.file_sha256,f.file_data FROM school_announcements a
            JOIN school_announcement_files f ON f.notice_code=a.notice_code
            WHERE a.school_id=? AND a.notice_code=? AND ".self::RELEASED." AND $recipient");
        $query->execute([$actor['school_id'],$code,...$bindings]);
        $file = $query->fetch(PDO::FETCH_ASSOC);
        if (!$file) throw new DomainException('Access denied.', 403);
        if (!hash_equals((string)$file['file_sha256'],hash('sha256',$file['file_data']))) {
            throw new DomainException('This attachment could not be verified. Ask the sender for another copy.',409);
        }
        LearningPdf::download($file['file_data'], $file['file_name']);
    }

    private function thread(string $code,int $recipient): array
    {
        $q=$this->db->prepare('SELECT author_id=recipient_id AS from_recipient,body,sent_at FROM school_announcement_threads WHERE notice_code=? AND recipient_id=? ORDER BY id DESC LIMIT 100');
        $q->execute([$code,$recipient]);
        return array_reverse($q->fetchAll(PDO::FETCH_ASSOC));
    }

    private function acknowledge(array $actor, string $code,array $input): array
    {
        $this->db->beginTransaction();
        try {
            $authority = $this->authority($actor, true);
            $user = (int)$actor['user_id'];
            [$recipient,$bindings] = $this->recipients($authority['role'], $user);
            $replyTo=$input['recipient_id']??null;
            $sender=$replyTo!==null;
            if ($sender && (!$this->author($authority) || !is_int($replyTo) || $replyTo<1))
                throw new DomainException('Private conversation unavailable.',403);
            $where=$sender?'a.author_id=?':$recipient;
            $query=$this->db->prepare("SELECT a.reply_mode,a.reply_by,a.reply_options FROM school_announcements a
                WHERE a.school_id=? AND a.notice_code=? AND ".self::RELEASED." AND $where FOR UPDATE");
            $query->execute([$actor['school_id'],$code,...($sender?[$user]:$bindings)]);
            $notice=$query->fetch(PDO::FETCH_ASSOC);
            if (!$notice && $sender) throw new DomainException('Only the publisher may respond.',403);
            if (!$notice) throw new DomainException('Announcement access denied.',403);
            $mode=$notice['reply_mode'];
            if ($mode==='none' || ($sender && $mode!=='open')) throw new DomainException('Replies are off.',403);
            if ($notice['reply_by'] && $notice['reply_by']<=gmdate('Y-m-d H:i:s')) throw new DomainException('Replies have closed.',409);
            $target=$replyTo??$user;
            $answer=$input['answer']??null;
            if ($mode==='quick' && !in_array($answer,json_decode($notice['reply_options'],true),true))
                throw new DomainException('Choose one of the available answers.',422);
            if ($mode==='open' && (!is_string($answer) || trim($answer)==='' || mb_strlen($answer)>2000))
                throw new DomainException('Write a private reply of up to 2000 characters.',422);
            if ($mode==='confirm' && $answer!==null) throw new DomainException('Only confirmation is allowed.',422);
            $query=$this->db->prepare('SELECT choice FROM school_announcement_acknowledgements WHERE notice_code=? AND user_id=?');
            $query->execute([$code,$target]);
            $prior=$query->fetch(PDO::FETCH_ASSOC);
            if ($sender && !$prior) throw new DomainException('Conversation not found.',404);
            if ($prior && $mode==='quick' && $prior['choice']!==$answer) throw new DomainException('An answer was already recorded.',409);
            if (!$prior) $this->db->prepare('INSERT INTO school_announcement_acknowledgements (notice_code,user_id,acknowledged_at,choice)
                VALUES (?,?,UTC_TIMESTAMP(),?)')->execute([$code,$target,$mode==='quick'?$answer:null]);
            if ($mode==='open') $this->db->prepare('INSERT INTO school_announcement_threads(notice_code,recipient_id,author_id,body,sent_at)
                VALUES (?,?,?,?,UTC_TIMESTAMP())')->execute([$code,$target,$user,trim($answer)]);
            $query = $this->db->prepare('SELECT acknowledged_at FROM school_announcement_acknowledgements WHERE notice_code=? AND user_id=?');
            $query->execute([$code,$target]);
            $recorded = $query->fetchColumn();
            $this->db->commit();
            return ApiResponse::success(['acknowledged_at'=>$recorded], 'Acknowledgement recorded');
        } catch (Throwable $failure) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $failure;
        }
    }

    private function acknowledgements(array $actor, string $code, mixed $page): array
    {
        if (!$this->author($this->authority($actor))) {
            throw new DomainException('School leadership access is required to view the report.', 403);
        }
        if (!is_string($page) || !preg_match('/\A[1-9][0-9]{0,4}\z/', $page)) {
            throw new DomainException('Invalid report page.', 422);
        }
        $query = $this->db->prepare('SELECT a.author_id,a.reply_mode,a.audience,a.grade,a.group_id,a.target_json FROM school_announcements a
            WHERE a.school_id=? AND a.notice_code=? AND '.self::RELEASED);
        $query->execute([$actor['school_id'],$code]);
        $notice=$query->fetch(PDO::FETCH_ASSOC);
        if (!$notice) throw new DomainException('Access denied',403);
        if ($actor['role']==='teacher' && (int)$notice['author_id']!==(int)$actor['user_id']) throw new DomainException('Only your own reports are available.',403);
        $private=$notice['reply_mode']==='open' && (int)$notice['author_id']===(int)$actor['user_id'];
        $offset = ((int)$page - 1) * 25;
        $query = $this->db->prepare("SELECT u.first_name,u.last_name,r.acknowledged_at,r.choice,r.user_id
            FROM school_announcement_acknowledgements r JOIN users u ON u.id=r.user_id
            JOIN school_announcements a ON a.notice_code=r.notice_code AND a.school_id=?
            WHERE r.notice_code=? ORDER BY r.acknowledged_at,r.user_id LIMIT 26 OFFSET $offset");
        $query->execute([$actor['school_id'],$code]);
        $rows = $query->fetchAll(PDO::FETCH_ASSOC);
        $more = count($rows) > 25;
        if ($more) array_pop($rows);
        foreach ($rows as &$row) {
            if ($private) $row['thread']=$this->thread($code,(int)$row['user_id']);
            else unset($row['user_id']);
        }
        unset($row);
        $summary=null;
        if ($notice['reply_mode']==='quick' && (int)$notice['author_id']===(int)$actor['user_id']) {
            $q=$this->db->prepare('SELECT choice,COUNT(*) AS total FROM school_announcement_acknowledgements WHERE notice_code=? GROUP BY choice');
            $q->execute([$code]);
            $counts=$q->fetchAll(PDO::FETCH_KEY_PAIR);
            $waiting=null;
            try {
                $target=$notice['target_json']?json_decode($notice['target_json'],true):$notice;
                [, $active]=(new NoticeAudience($this->db,$actor))->resolve($target);
                $q=$this->db->prepare('SELECT user_id FROM school_announcement_acknowledgements WHERE notice_code=?');
                $q->execute([$code]);
                $active=array_diff($active,$q->fetchAll(PDO::FETCH_COLUMN),[$actor['user_id']]);
                if ($notice['target_json']) {
                    $q=$this->db->prepare('SELECT user_id FROM notice_targets WHERE notice_code=?');
                    $q->execute([$code]);
                    $active=array_intersect($active,$q->fetchAll(PDO::FETCH_COLUMN));
                }
                $waiting=count($active);
            } catch (DomainException $e) {
                // A former audience may no longer be available to the author.
            }
            $summary=['counts'=>(object)$counts,'waiting'=>$waiting,'faces'=>$waiting===null?[]:array_map(fn($id)=>$id%10,array_slice($active,0,8))];
        }
        return ApiResponse::success(['recipients'=>$rows,'has_more'=>$more,'summary'=>$summary]);
    }

    private function audienceLabel(int $school, string $audience, ?string $grade, ?int $group): string
    {
        if ($audience === 'school') return 'Whole school';
        $query = $audience === 'grade'
            ? $this->db->prepare("SELECT grade FROM students WHERE school_id=? AND status='active' AND BINARY grade=? LIMIT 1 FOR UPDATE")
            : $this->db->prepare("SELECT name FROM contact_groups WHERE school_id=? AND id=? FOR UPDATE");
        $query->execute([$school, $audience === 'grade' ? $grade : $group]);
        $label = $query->fetchColumn();
        if (!is_string($label)) throw new DomainException('Audience not found in this school.', 404);
        return $label;
    }
}

