<?php
declare(strict_types=1);

require_once __DIR__.'/../services/ClassLearningAccess.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../services/LearningPdf.php';
require_once __DIR__.'/../config/db.php';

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
                'list' => $controller->index($actor),
                'publish' => $controller->publish($actor, $input),
                'attachment' => $controller->download($actor, $code),
                'acknowledge' => $controller->acknowledge($actor, $code),
                'acknowledgements' => $controller->acknowledgements($actor, $code, $input['page'] ?? '1'),
            };
        } catch (DomainException $error) {
            return ApiResponse::error($error->getMessage(), $error->getCode());
        }
    }

    private function canPublish(array $authority): bool
    {
        return in_array($authority['role'], ['owner','master','admin'], true)
            && $authority['access_level'] !== 'view';
    }

    private function authority(array $actor, bool $lock = false): array
    {
        $current = AuthMiddleware::schoolAuthority((int)$actor['user_id'], (int)$actor['school_id'], $lock);
        if (!$current || $current['role'] !== $actor['role']) {
            throw new DomainException('School access denied.', 403);
        }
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
        return [$visibility.')', $params];
    }

    private const RELEASED = '(a.scheduled_at IS NULL OR a.scheduled_at<=UTC_TIMESTAMP())';

    private function index(array $actor): array
    {
        $authority = $this->authority($actor);
        $school = (int)$actor['school_id'];
        $user = (int)$actor['user_id'];
        $testView = isset($actor['school_role_test']) && !SchoolRoleTest::workspaceMode($actor);
        $publisher = !$testView && $this->canPublish($authority);
        [$recipient, $bindings] = $this->recipients($authority['role'], $user);
        $eligible = self::RELEASED." AND $recipient";
        $visibility = $publisher ? '' : " AND $eligible";
        $canInteract = $publisher ? "($eligible)" : '1';
        $count = $publisher
            ? ', (SELECT COUNT(*) FROM school_announcement_acknowledgements r WHERE r.notice_code=a.notice_code) AS acknowledgement_count'
            : '';
        $query = $this->db->prepare("SELECT a.notice_code,a.title,a.details,a.audience,a.audience_label,a.published_at,a.scheduled_at,
                ".self::RELEASED." AS released, $canInteract AS can_interact, f.file_name, ack.acknowledged_at $count
            FROM school_announcements a
            LEFT JOIN school_announcement_files f ON f.notice_code=a.notice_code
            LEFT JOIN school_announcement_acknowledgements ack ON ack.notice_code=a.notice_code AND ack.user_id=?
            WHERE a.school_id=? $visibility
            ORDER BY COALESCE(a.scheduled_at,a.published_at) DESC,a.notice_code DESC LIMIT 100");
        $query->execute($publisher ? [...$bindings,$user,$school] : [$user,$school,...$bindings]);
        $notices = $query->fetchAll(PDO::FETCH_ASSOC);
        foreach ($notices as &$notice) {
            $notice['released'] = (bool)$notice['released'];
            $notice['can_interact'] = !$testView && (bool)$notice['can_interact'];
            if (isset($notice['acknowledgement_count'])) $notice['acknowledgement_count'] = (int)$notice['acknowledgement_count'];
        }
        unset($notice);
        $result = ['can_publish'=>$publisher,'notices'=>$notices];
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
            if (!$this->canPublish($this->authority($actor, true))) {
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
            $bytes = LearningPdf::upload('document', 2);
            $hash = $bytes === null ? null : hash('sha256', $bytes);
            $previous = $this->db->prepare('SELECT a.*, f.file_sha256 FROM school_announcements a
                LEFT JOIN school_announcement_files f ON f.notice_code=a.notice_code WHERE a.notice_code=? FOR UPDATE');
            $previous->execute([$code]);
            $existing = $previous->fetch(PDO::FETCH_ASSOC);
            if ($existing) {
                if ((int)$existing['school_id'] !== $school || (int)$existing['author_id'] !== (int)$actor['user_id']
                    || $existing['title'] !== $title || $existing['details'] !== $details || $existing['audience'] !== $audience
                    || $existing['scheduled_at'] !== $scheduled || $existing['file_sha256'] !== $hash
                    || $existing['grade'] !== $grade || ($existing['group_id'] === null ? null : (int)$existing['group_id']) !== $group) {
                    throw new DomainException('This notice identifier has already been used.', 409);
                }
                $status = 200;
            } else {
                if ($scheduled !== null && $scheduled <= gmdate('Y-m-d H:i:s')) {
                    throw new DomainException('Schedule the announcement for a future time.', 422);
                }
                $label = $this->audienceLabel($school, $audience, $grade, $group);
                $this->db->prepare("INSERT INTO school_announcements
                    (notice_code,school_id,author_id,audience,grade,group_id,audience_label,title,details,scheduled_at,published_at)
                    VALUES (?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP())")
                    ->execute([$code,$school,$actor['user_id'],$audience,$grade,$group,$label,$title,$details,$scheduled]);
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
        $query = $this->db->prepare("SELECT f.file_name,f.file_data FROM school_announcements a
            JOIN school_announcement_files f ON f.notice_code=a.notice_code
            WHERE a.school_id=? AND a.notice_code=? AND ".self::RELEASED." AND $recipient");
        $query->execute([$actor['school_id'],$code,...$bindings]);
        $file = $query->fetch(PDO::FETCH_ASSOC);
        if (!$file) throw new DomainException('Attachment not found.', 404);
        LearningPdf::download($file['file_data'], $file['file_name']);
    }

    private function acknowledge(array $actor, string $code): array
    {
        $this->db->beginTransaction();
        try {
            $authority = $this->authority($actor, true);
            $user = (int)$actor['user_id'];
            [$recipient,$bindings] = $this->recipients($authority['role'], $user);
            $query = $this->db->prepare("SELECT a.notice_code FROM school_announcements a
                WHERE a.school_id=? AND a.notice_code=? AND ".self::RELEASED." AND $recipient FOR UPDATE");
            $query->execute([$actor['school_id'],$code,...$bindings]);
            if (!$query->fetchColumn()) throw new DomainException('Announcement not found.', 404);
            $this->db->prepare('INSERT INTO school_announcement_acknowledgements (notice_code,user_id,acknowledged_at)
                VALUES (?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE acknowledged_at=acknowledged_at')->execute([$code,$user]);
            $query = $this->db->prepare('SELECT acknowledged_at FROM school_announcement_acknowledgements WHERE notice_code=? AND user_id=?');
            $query->execute([$code,$user]);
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
        if (!$this->canPublish($this->authority($actor))) {
            throw new DomainException('School leadership access is required to view the report.', 403);
        }
        if (!is_string($page) || !preg_match('/\A[1-9][0-9]{0,4}\z/', $page)) {
            throw new DomainException('Invalid report page.', 422);
        }
        $query = $this->db->prepare('SELECT a.notice_code FROM school_announcements a
            WHERE a.school_id=? AND a.notice_code=? AND '.self::RELEASED);
        $query->execute([$actor['school_id'],$code]);
        if (!$query->fetchColumn()) throw new DomainException('Announcement not found.', 404);
        $offset = ((int)$page - 1) * 25;
        $query = $this->db->prepare("SELECT u.first_name,u.last_name,r.acknowledged_at
            FROM school_announcement_acknowledgements r JOIN users u ON u.id=r.user_id
            JOIN school_announcements a ON a.notice_code=r.notice_code AND a.school_id=?
            WHERE r.notice_code=? ORDER BY r.acknowledged_at,r.user_id LIMIT 26 OFFSET $offset");
        $query->execute([$actor['school_id'],$code]);
        $rows = $query->fetchAll(PDO::FETCH_ASSOC);
        $more = count($rows) > 25;
        if ($more) array_pop($rows);
        return ApiResponse::success(['recipients'=>$rows,'has_more'=>$more]);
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

