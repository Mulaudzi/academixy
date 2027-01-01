<?php
declare(strict_types=1);

require_once __DIR__.'/../services/ClassLearningAccess.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../config/db.php';

final class SchoolNoticeController
{
    private const GUARDIAN_JOIN = "JOIN student_parents sp ON sp.student_id = s.id
        JOIN parents p ON p.id = sp.parent_id AND p.school_id = s.school_id AND p.user_id = ?
        AND p.status = 'active' AND sp.relation IN ('father','mother','guardian')";

    private const LATEST_CORRECTION = "LEFT JOIN school_class_notice_corrections correction ON correction.id=(
        SELECT MAX(id) FROM school_class_notice_corrections
        WHERE notice_code=r.notice_code AND student_id=r.student_id
    )";

    public function __construct(private PDO $db, private ClassLearningAccess $access) {}

    public static function dispatch(string $action, array $input, string $code = ''): array
    {
        header('Cache-Control: no-store');
        try {
            $db = getDB();
            $controller = new self($db, new ClassLearningAccess($db));
            $actor = $controller->access->actor(allowTestWorkspace: true);
            return match ($action) {
                'list' => $controller->index($actor,$input),
                'publish' => $controller->write(fn() => $controller->publish($actor, $input)),
                'cancel' => $controller->write(fn() => $controller->cancel($actor, $code, $input)),
                'correct' => $controller->write(fn() => $controller->correct($actor, $code, $input)),
                'history' => $controller->history($actor, $code, $input),
                'roster' => $controller->roster($actor, $code),
                'respond' => $controller->write(fn() => $controller->respond($actor, $code, $input)),
            };
        } catch (DomainException $error) {
            return ApiResponse::error($error->getMessage(), $error->getCode());
        }
    }

    private function index(array $actor,array $input): array
    {
        $history=isset($input['history_page']);
        $page=max(1,min(1000000,(int)($input['history_page']??1)));
        $size=$history?25:100;
        $offset=($page-1)*$size;
        $focus=$input['focus']??'';
        if (!is_string($focus)||($focus!==''&&!preg_match('/^[0-9a-f]{32}$/D',$focus))) throw new DomainException('Invalid message reference.',422);
        if ($focus!=='') $offset=0;
        $only=$focus!==''?' AND n.notice_code='.$this->db->quote($focus):'';
        $familySize=$history?25:200;
        $order=$history?'n.published_at':'n.reply_by';
        $school = (int)$actor['school_id'];
        if ($actor['role'] === 'parent') {
            $authority = $this->requireParent($actor);
            $stmt = $this->db->prepare("SELECT DISTINCT n.notice_code, n.title, n.details, n.event_date, n.reply_by, n.published_at,
                c.name AS class_name, s.student_code, CONCAT_WS(' ', s.first_name, s.last_name) AS learner,
                COALESCE(correction.decision,r.decision) AS decision, r.responded_at,
                cancelled.cancelled_at, cancelled.reason AS cancellation_reason
                FROM school_class_notice_recipients r
                JOIN school_class_notices n ON n.notice_code=r.notice_code
                LEFT JOIN school_class_notice_cancellations cancelled ON cancelled.notice_code=n.notice_code
                ".self::LATEST_CORRECTION."
                JOIN classes c ON c.id=n.class_id AND c.school_id=? AND c.status='active'
                JOIN students s ON s.id=r.student_id AND s.school_id=c.school_id AND s.class_id=c.id AND s.status='active'
                ".self::GUARDIAN_JOIN."
                WHERE 1=1 $only ORDER BY $order DESC, n.notice_code, s.student_code LIMIT $familySize OFFSET $offset");
            $stmt->execute([$school, $actor['user_id']]);
            return ApiResponse::success([
                'mode'=>'guardian', 'can_reply'=>$authority['access_level'] !== 'view',
                'today'=>self::today(), 'notices'=>$stmt->fetchAll(PDO::FETCH_ASSOC),
            ]);
        }
        $this->requirePublisher($actor);
        $classes = array_values(array_filter($this->access->classes($actor), static fn(array $row) => $row['can_manage']));
        $notices = [];
        if ($classes) {
            $placeholders = implode(',', array_fill(0, count($classes), '?'));
            $stmt = $this->db->prepare("SELECT n.notice_code,n.title,n.details,n.event_date,n.reply_by,n.published_at,c.name AS class_name,
                cancelled.cancelled_at, cancelled.reason AS cancellation_reason,
                (n.author_id=? OR ?) AS can_cancel
                FROM school_class_notices n JOIN classes c ON c.id=n.class_id AND c.school_id=?
                LEFT JOIN school_class_notice_cancellations cancelled ON cancelled.notice_code=n.notice_code
                WHERE BINARY c.class_code IN ($placeholders)
                $only ORDER BY n.published_at DESC,n.notice_code LIMIT $size OFFSET $offset");
            $stmt->execute([$actor['user_id'], (int)$this->isLeadership($actor), $school, ...array_column($classes, 'class_code')]);
            $notices = $stmt->fetchAll(PDO::FETCH_ASSOC);
        }
        return ApiResponse::success(['mode'=>'staff','today'=>self::today(),'classes'=>$classes,'notices'=>$notices,'can_correct'=>$this->isLeadership($actor)]);
    }

    private function publish(array $actor, array $input): array
    {
        $this->requirePublisher($actor);
        $class = $this->access->classId($actor, $input['class_code'] ?? null);
        $this->requireClass($actor, $class, true);
        $code = $input['notice_code'] ?? null;
        $title = trim(is_string($input['title'] ?? null) ? $input['title'] : '');
        $details = trim(is_string($input['details'] ?? null) ? $input['details'] : '');
        $event = $this->date($input['event_date'] ?? null);
        $deadline = $this->date($input['reply_by'] ?? null);
        if (!is_string($code) || !preg_match('/\A[a-f0-9]{32}\z/', $code)
            || $title === '' || mb_strlen($title) > 120 || $details === '' || mb_strlen($details) > 4000
            || $deadline > $event) {
            throw new DomainException('Enter a title, trip details, and a reply date on or before the trip.', 422);
        }

        $previous = $this->db->prepare('SELECT * FROM school_class_notices WHERE notice_code=? FOR UPDATE');
        $previous->execute([$code]);
        $existing = $previous->fetch(PDO::FETCH_ASSOC);
        if ($existing) {
            if ((int)$existing['class_id'] !== $class || (int)$existing['author_id'] !== (int)$actor['user_id']
                || $existing['title'] !== $title || $existing['details'] !== $details
                || $existing['event_date'] !== $event || $existing['reply_by'] !== $deadline) {
                throw new DomainException('This notice identifier has already been used.', 409);
            }
            return ApiResponse::success(['notice_code'=>$code]);
        }
        if ($deadline < self::today()) throw new DomainException('Choose a reply date today or later.', 422);
        $this->db->prepare('INSERT INTO school_class_notices
            (notice_code,class_id,author_id,title,details,event_date,reply_by) VALUES (?,?,?,?,?,?,?)')
            ->execute([$code, $class, $actor['user_id'], $title, $details, $event, $deadline]);
        $recipients = $this->db->prepare("INSERT INTO school_class_notice_recipients (notice_code,student_id)
            SELECT ?,id FROM students WHERE school_id=? AND class_id=? AND status='active'");
        $recipients->execute([$code, $actor['school_id'], $class]);
        if (!$recipients->rowCount()) throw new DomainException('This class has no active learners.', 422);
        return ApiResponse::success(['notice_code'=>$code], 'Permission slip published', 201);
    }

    private function roster(array $actor, string $code): array
    {
        $this->requirePublisher($actor);
        $notice = $this->findNotice($actor, $code);
        $this->requireClass($actor, (int)$notice['class_id']);
        $stmt = $this->db->prepare("SELECT CONCAT_WS(' ',s.first_name,s.last_name) AS learner,
            s.student_code,COALESCE(correction.decision,r.decision) AS decision,r.responded_at,
            COALESCE(correction.id,0) AS revision,
            (s.class_id=n.class_id AND s.status='active') AS currently_enrolled,
            EXISTS (
                SELECT 1 FROM student_parents sp
                JOIN parents p ON p.id=sp.parent_id AND p.school_id=s.school_id AND p.status='active'
                JOIN users u ON u.id=p.user_id AND u.status='active'
                WHERE sp.student_id=s.id AND sp.relation IN ('father','mother','guardian')
            ) AS has_linked_guardian
            FROM school_class_notice_recipients r
            JOIN school_class_notices n ON n.notice_code=r.notice_code
            ".self::LATEST_CORRECTION."
            JOIN students s ON s.id=r.student_id AND s.school_id=?
            WHERE r.notice_code=? ORDER BY s.last_name,s.first_name,s.id");
        $stmt->execute([$actor['school_id'], $code]);
        return ApiResponse::success($stmt->fetchAll(PDO::FETCH_ASSOC));
    }

    private function respond(array $actor, string $code, array $input): array
    {
        if ($this->requireParent($actor, true)['access_level'] === 'view') {
            throw new DomainException('Your school access is read only.', 403);
        }
        $decision = $input['decision'] ?? null;
        $learner = $input['student_code'] ?? null;
        if (!in_array($decision, ['approved','declined'], true) || !is_string($learner)
            || !preg_match('/\A[A-Za-z0-9]{13}\z/', $learner)) {
            throw new DomainException('Select a learner and response.', 422);
        }
        $notice = $this->findNotice($actor, $code, true);
        $stmt = $this->db->prepare("SELECT r.student_id,r.decision FROM school_class_notice_recipients r
            JOIN students s ON s.id=r.student_id AND s.school_id=? AND s.class_id=? AND s.status='active'
            ".self::GUARDIAN_JOIN."
            WHERE r.notice_code=? AND BINARY s.student_code=? FOR UPDATE");
        $stmt->execute([$actor['school_id'], $notice['class_id'], $actor['user_id'], $code, $learner]);
        $recipient = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$recipient) throw new DomainException('Access denied',403);
        if ($this->cancellation($code)) throw new DomainException('This trip has been cancelled.', 409);
        if ($recipient['decision'] === $decision) {
            $corrected = $this->db->prepare("SELECT 1 FROM school_class_notice_corrections WHERE notice_code=? AND student_id=? LIMIT 1 FOR UPDATE");
            $corrected->execute([$code,$recipient['student_id']]);
            if (!$corrected->fetchColumn()) return ApiResponse::success(['decision'=>$decision]);
        }
        if ($recipient['decision'] !== null) throw new DomainException('This slip has already been answered. Contact the school to request a change.', 409);
        if ($notice['reply_by'] < self::today()) throw new DomainException('The reply period has closed.', 409);

        $this->db->prepare('UPDATE school_class_notice_recipients SET decision=?,responder_id=?,responded_at=UTC_TIMESTAMP()
            WHERE notice_code=? AND student_id=? AND decision IS NULL')
            ->execute([$decision, $actor['user_id'], $code, $recipient['student_id']]);
        return ApiResponse::success(['decision'=>$decision], 'Response recorded');
    }

    private function cancel(array $actor, string $code, array $input): array
    {
        $notice = $this->manageNotice($actor, $code);
        if (!$this->isLeadership($actor) && (int)$notice['author_id'] !== (int)$actor['user_id']) {
            throw new DomainException('Only the publisher or school leadership can cancel this trip.', 403);
        }
        $reason = $this->reason($input);
        $previous = $this->cancellation($code);
        if ($previous && ((int)$previous['actor_id'] !== (int)$actor['user_id'] || $previous['reason'] !== $reason)) {
            throw new DomainException('This trip has already been cancelled.', 409);
        }
        if (!$previous) {
            $this->db->prepare("INSERT INTO school_class_notice_cancellations
                (notice_code,actor_id,reason,cancelled_at) VALUES (?,?,?,UTC_TIMESTAMP())")
                ->execute([$code, $actor['user_id'], $reason]);
        }
        return ApiResponse::success([], 'Trip cancelled');
    }

    private function correct(array $actor, string $code, array $input): array
    {
        if (!$this->isLeadership($actor)) {
            throw new DomainException('Only school leadership can correct responses.', 403);
        }
        $notice = $this->manageNotice($actor, $code);
        if ($this->cancellation($code)) throw new DomainException('This trip has been cancelled.', 409);
        $recipient = $this->recipient($actor, $code, $input, true);
        $decision = $input['decision'] ?? null;
        $revision = $input['revision'] ?? null;
        $reason = $this->reason($input);
        if (!in_array($decision, ['approved','declined'], true) || !is_int($revision) || $revision < 0) {
            throw new DomainException('Select a new decision and refresh the response before correcting it.', 422);
        }
        if ($recipient['decision'] === null || (int)$recipient['class_id'] !== (int)$notice['class_id'] || $recipient['status'] !== 'active') {
            throw new DomainException('Only recorded responses for active learners in this class can be corrected.', 409);
        }
        $latest = $this->db->prepare("SELECT id,decision FROM school_class_notice_corrections
            WHERE notice_code=? AND student_id=? ORDER BY id DESC LIMIT 1 FOR UPDATE");
        $latest->execute([$code, $recipient['student_id']]);
        $current = $latest->fetch(PDO::FETCH_ASSOC);
        if ((int)($current['id'] ?? 0) !== $revision) {
            throw new DomainException('This response changed. Refresh the roster and try again.', 409);
        }
        $previous = $current['decision'] ?? $recipient['decision'];
        if ($previous === $decision) throw new DomainException('Choose a different decision.', 422);
        $query = $this->db->prepare("SELECT CONCAT_WS(' ',first_name,last_name) FROM users WHERE id=?");
        $query->execute([$actor['user_id']]);
        $actorName = trim((string)$query->fetchColumn()) ?: 'School administrator';
        $this->db->prepare("INSERT INTO school_class_notice_corrections
            (notice_code,student_id,actor_id,actor_name,previous_decision,decision,reason,corrected_at)
            VALUES (?,?,?,?,?,?,?,UTC_TIMESTAMP())")
            ->execute([$code, $recipient['student_id'], $actor['user_id'], $actorName, $previous, $decision, $reason]);
        return ApiResponse::success(['revision'=>(int)$this->db->lastInsertId()], 'Correction recorded');
    }

    private function history(array $actor, string $code, array $input): array
    {
        if (!$this->isLeadership($actor)) throw new DomainException('School leadership access required.', 403);
        $notice = $this->findNotice($actor, $code);
        $this->requireClass($actor, (int)$notice['class_id']);
        $recipient = $this->recipient($actor, $code, $input);
        $query = $this->db->prepare("SELECT actor_id,actor_name,previous_decision,decision,reason,corrected_at
            FROM school_class_notice_corrections WHERE notice_code=? AND student_id=? ORDER BY id");
        $query->execute([$code, $recipient['student_id']]);
        return ApiResponse::success([
            'original_decision'=>$recipient['decision'], 'responded_at'=>$recipient['responded_at'],
            'corrections'=>$query->fetchAll(PDO::FETCH_ASSOC),
        ]);
    }

    private function manageNotice(array $actor, string $code): array
    {
        $this->requirePublisher($actor);
        $notice = $this->findNotice($actor, $code);
        $this->requireClass($actor, (int)$notice['class_id'], true);
        return $this->findNotice($actor, $code, true);
    }

    private function cancellation(string $code): array|false
    {
        $query = $this->db->prepare("SELECT actor_id,reason FROM school_class_notice_cancellations WHERE notice_code=? FOR UPDATE");
        $query->execute([$code]);
        return $query->fetch(PDO::FETCH_ASSOC);
    }

    private function recipient(array $actor, string $code, array $input, bool $lock = false): array
    {
        $learner = $input['student_code'] ?? null;
        if (!is_string($learner) || !preg_match('/\A[A-Za-z0-9]{13}\z/', $learner)) {
            throw new DomainException('Choose a learner from the roster.', 422);
        }
        $query = $this->db->prepare("SELECT r.student_id,r.decision,r.responded_at,s.class_id,s.status
            FROM school_class_notice_recipients r JOIN students s ON s.id=r.student_id AND s.school_id=?
            WHERE r.notice_code=? AND BINARY s.student_code=?".($lock ? ' FOR UPDATE' : ''));
        $query->execute([$actor['school_id'], $code, $learner]);
        $recipient = $query->fetch(PDO::FETCH_ASSOC);
        if (!$recipient) throw new DomainException('Access denied',403);
        return $recipient;
    }

    private function reason(array $input): string
    {
        $reason = is_string($input['reason'] ?? null) ? trim($input['reason']) : '';
        if ($reason === '' || mb_strlen($reason) > 500) {
            throw new DomainException('Enter a reason of up to 500 characters.', 422);
        }
        return $reason;
    }

    private function isLeadership(array $actor): bool
    {
        return in_array($actor['role'], ['owner','master','admin'], true);
    }



    private function findNotice(array $actor, string $code, bool $lock = false): array
    {
        $stmt = $this->db->prepare("SELECT n.* FROM school_class_notices n
            JOIN classes c ON c.id=n.class_id AND c.school_id=? AND c.status='active'
            WHERE n.notice_code=?".($lock ? ' FOR UPDATE' : ''));
        $stmt->execute([$actor['school_id'], $code]);
        $notice = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$notice) throw new DomainException('Access denied',403);
        return $notice;
    }

    private function requireClass(array $actor, int $class, bool $lock = false): void
    {
        if ($this->access->access($actor, $class, $lock) !== 'facilitator') {
            throw new DomainException('Access denied',403);
        }
    }

    private function requirePublisher(array $actor): void
    {
        if (!in_array($actor['role'], ['owner','master','admin','teacher'], true)) {
            throw new DomainException('School notice access denied.', 403);
        }
    }

    private function requireParent(array $actor, bool $lock = false): array
    {
        $authority = AuthMiddleware::actorSchoolAuthority($actor, $lock);
        if ($actor['role'] !== 'parent' || ($authority['role'] ?? null) !== 'parent') {
            throw new DomainException('A linked guardian account is required.', 403);
        }
        return $authority;
    }

    private function date(mixed $value): string
    {
        $date = is_string($value) && preg_match('/\A\d{4}-\d{2}-\d{2}\z/', $value)
            ? DateTimeImmutable::createFromFormat('!Y-m-d', $value) : false;
        if (!$date || $date->format('Y-m-d') !== $value || $value < '1000-01-01') {
            throw new DomainException('Enter valid trip and reply dates.', 422);
        }
        return $value;
    }

    private static function today(): string
    {
        return (new DateTimeImmutable('now', new DateTimeZone('Africa/Johannesburg')))->format('Y-m-d');
    }

    private function write(callable $action): array
    {
        $this->db->beginTransaction();
        try {
            $result = $action();
            $this->db->commit();
            return $result;
        } catch (Throwable $failure) {
            $this->db->rollBack();
            throw $failure;
        }
    }
}

