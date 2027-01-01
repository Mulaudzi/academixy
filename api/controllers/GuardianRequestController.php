<?php
declare(strict_types=1);

require_once __DIR__.'/../services/ClassLearningAccess.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../services/ContactSyncService.php';
require_once __DIR__.'/../config/db.php';

final class GuardianRequestController
{
    private const GUARDIAN_RELATIONS = "('father','mother','guardian')";

    private const TYPES = [
        'absence' => 'Absence note',
        'contact' => 'Contact update',
        'planned_leave' => 'Planned leave',
        'attendance_correction' => 'Attendance correction',
        'appointment' => 'Meeting with the school',
        'transport' => 'School transport',
        'school_documents' => 'School document request',
        'other' => 'Other',
    ];

    public function __construct(private PDO $db) {}

    public static function dispatch(string $action, array $input, ?string $code = null): array
    {
        header('Cache-Control: no-store');
        try {
            $db = getDB();
            $actor = (new ClassLearningAccess($db))->actor($action === 'list', allowTestWorkspace: true);
            $controller = new self($db);
            return match ($action) {
                'list' => $controller->index($actor,$input),
                'submit' => $controller->submit($actor, $input),
                'review' => $controller->review($actor, $code, $input),
            };
        } catch (DomainException $error) {
            return ApiResponse::error($error->getMessage(), $error->getCode());
        }
    }

    private function access(array $actor, bool $write = false): string
    {
        $role = $actor['role'];
        $current = AuthMiddleware::actorSchoolAuthority($actor, $write);
        if (!$current || $current['role'] !== $role || ($write && $current['access_level'] === 'view')) {
            throw new DomainException('School access denied.', 403);
        }
        if ($role === 'parent') return 'guardian';
        if (in_array($role, ['owner','master','admin'], true) && $current['access_level'] !== 'view') return 'review';
        throw new DomainException('Guardian or school leadership access is required.', 403);
    }

    /** Resolve the signed-in guardian against live, same-school links, without matching any email. */
    private function children(array $actor, ?string $code = null): array
    {
        $args = [$actor['school_id'], $actor['user_id']];
        $target = '';
        if ($code !== null) {
            $args[] = $code;
            $target = ' AND BINARY s.student_code=?';
        }
        $query = $this->db->prepare("SELECT DISTINCT s.id,s.student_code,
                CONCAT_WS(' ',s.first_name,s.last_name) AS learner,p.id AS parent_id,p.email,p.phone
            FROM parents p JOIN student_parents sp ON sp.parent_id=p.id
            JOIN students s ON s.id=sp.student_id AND s.school_id=p.school_id
            WHERE p.school_id=? AND p.user_id=? AND p.status='active' AND s.status='active'
                AND s.student_code IS NOT NULL AND sp.relation IN ".self::GUARDIAN_RELATIONS.$target
            .' ORDER BY learner,p.id'.($code === null ? '' : ' FOR UPDATE'));
        $query->execute($args);
        return $query->fetchAll(PDO::FETCH_ASSOC);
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
        $mode = $this->access($actor);
        $guardian = $mode === 'guardian';
        $filter = $guardian ? " AND r.requested_by=? AND p.user_id=r.requested_by
            AND p.status='active' AND s.status='active' AND EXISTS (
                SELECT 1 FROM student_parents sp WHERE sp.parent_id=p.id AND sp.student_id=s.id
                    AND sp.relation IN ".self::GUARDIAN_RELATIONS.")" : '';
        if ($focus!=='') $filter.=' AND r.request_code='.$this->db->quote($focus);
        $order=$history?'':"(r.status='pending') DESC,";
        $query = $this->db->prepare("SELECT r.request_code,r.kind,r.absence_date,r.note,r.proposed_email,
                r.proposed_phone,r.status,r.created_at,r.reviewed_at,r.review_note,
                CONCAT_WS(' ',s.first_name,s.last_name) AS learner,
                CONCAT_WS(' ',p.first_name,p.last_name) AS guardian_name
            FROM guardian_requests r
            JOIN students s ON s.id=r.student_id AND s.school_id=r.school_id
            JOIN parents p ON p.id=r.parent_id AND p.school_id=r.school_id
            WHERE r.school_id=? $filter
            ORDER BY {$order}r.created_at DESC,r.request_code DESC LIMIT $size OFFSET $offset");
        $query->execute($guardian ? [$actor['school_id'],$actor['user_id']] : [$actor['school_id']]);
        $children = $guardian ? array_map(
            static fn(array $row): array => ['student_code'=>$row['student_code'],'learner'=>$row['learner']],
            $this->children($actor)
        ) : [];
        return ApiResponse::success([
            'mode'=>$mode,
            'request_types'=>self::TYPES,
            'can_submit'=>$guardian && ($actor['school_access_level'] ?? 'full') !== 'view',
            'children'=>$children,
            'requests'=>$query->fetchAll(PDO::FETCH_ASSOC),
        ]);
    }

    private function text(mixed $value, int $limit): string
    {
        if (!is_string($value) || mb_strlen(trim($value)) > $limit) {
            throw new DomainException('Enter valid request details.', 422);
        }
        return trim($value);
    }

    private function submit(array $actor, array $input): array
    {
        $this->db->beginTransaction();
        try {
            if ($this->access($actor, true) !== 'guardian') throw new DomainException('Only a guardian can submit a request.', 403);
            $code = $input['request_code'] ?? null;
            $child = $input['student_code'] ?? null;
            $kind = $input['kind'] ?? null;
            if (!is_string($code) || !preg_match('/\A[a-f0-9]{32}\z/', $code)
                || !is_string($child) || !preg_match('/\A[A-Za-z0-9]{13}\z/', $child)
                || !is_string($kind) || !isset(self::TYPES[$kind])) {
                throw new DomainException('Choose a linked learner and request type.', 422);
            }
            $matches = $this->children($actor, $child);
            if (count($matches) !== 1) throw new DomainException('Access denied',403);
            $linked = $matches[0];
            $absenceDate = $note = $email = $phone = null;
            if ($kind === 'absence') {
                $absenceDate = $this->text($input['absence_date'] ?? null, 10);
                $date = DateTimeImmutable::createFromFormat('!Y-m-d', $absenceDate);
                $note = $this->text($input['note'] ?? null, 1000);
                if (!$date || $date->format('Y-m-d') !== $absenceDate || (int)$date->format('Y') < 1000 || $note === '') {
                    throw new DomainException('Enter a valid absence date and note.', 422);
                }
            } elseif ($kind === 'contact') {
                $email = strtolower($this->text($input['email'] ?? '', 255)) ?: null;
                $phone = $this->text($input['phone'] ?? '', 20) ?: null;
                if (($email === null && $phone === null) || ($email !== null && !filter_var($email, FILTER_VALIDATE_EMAIL))
                    || ($phone !== null && (!preg_match('/\A\+?[0-9][0-9 ().-]{6,19}\z/', $phone)
                        || strlen(preg_replace('/\D/', '', $phone)) < 7))) {
                    throw new DomainException('Enter a valid contact email or phone number.', 422);
                }
            } else {
                $note = $this->text($input['note'] ?? null, 1000);
                if ($note === '') throw new DomainException('Describe what you need from the school.', 422);
            }
            $query = $this->db->prepare('SELECT * FROM guardian_requests WHERE request_code=? FOR UPDATE');
            $query->execute([$code]);
            $previous = $query->fetch(PDO::FETCH_ASSOC);
            $scope = [$actor['school_id'],$actor['user_id'],$linked['id'],$linked['parent_id']];
            if ($previous) {
                $storedScope = array_map('intval', [$previous['school_id'],$previous['requested_by'],$previous['student_id'],$previous['parent_id']]);
                if ($storedScope !== array_map('intval', $scope)
                    || [$previous['kind'],$previous['absence_date'],$previous['note'],$previous['proposed_email'],$previous['proposed_phone']]
                       !== [$kind,$absenceDate,$note,$email,$phone]) {
                    throw new DomainException('This request identifier is already in use.', 409);
                }
            } else {
                $query = $this->db->prepare('INSERT INTO guardian_requests
                    (request_code,school_id,requested_by,student_id,parent_id,kind,absence_date,note,
                     proposed_email,proposed_phone,previous_email,previous_phone) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
                $query->execute([$code,...$scope,$kind,$absenceDate,$note,$email,$phone,
                    $email === null ? null : $linked['email'], $phone === null ? null : $linked['phone']]);
            }
            $this->db->commit();
            return ApiResponse::success(['request_code'=>$code], 'Request submitted', $previous ? 200 : 201);
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $error;
        }
    }

    private function review(array $actor, string $code, array $input): array
    {
        $this->db->beginTransaction();
        try {
            if ($this->access($actor, true) !== 'review') throw new DomainException('School leadership review is required.', 403);
            $decision = $input['decision'] ?? null;
            $note = $this->text($input['review_note'] ?? '', 500) ?: null;
            if (!in_array($decision, ['approved','declined'], true) || ($decision === 'declined' && $note === null)) {
                throw new DomainException('Choose a decision and give a reason when declining.', 422);
            }
            $query = $this->db->prepare('SELECT * FROM guardian_requests WHERE school_id=? AND request_code=? FOR UPDATE');
            $query->execute([$actor['school_id'],$code]);
            $request = $query->fetch(PDO::FETCH_ASSOC);
            if (!$request) throw new DomainException('Access denied',403);
            if ($request['status'] !== 'pending') {
                if ($request['status'] !== $decision || $request['review_note'] !== $note
                    || (int)$request['reviewed_by'] !== (int)$actor['user_id']) {
                    throw new DomainException('This request has already been reviewed.', 409);
                }
            } else {
                if ($decision === 'approved') $this->approve($actor, $request);
                $query = $this->db->prepare('UPDATE guardian_requests SET status=?,reviewed_by=?,reviewed_at=NOW(),review_note=?
                    WHERE request_code=? AND school_id=?');
                $query->execute([$decision,$actor['user_id'],$note,$code,$actor['school_id']]);
            }
            $this->db->commit();
            return ApiResponse::success(['status'=>$decision], 'Review saved');
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $error;
        }
    }

    private function approve(array $actor, array $request): void
    {
        $authority = AuthMiddleware::schoolAuthority((int)$request['requested_by'], (int)$actor['school_id'], true);
        if (!$authority || $authority['role'] !== 'parent' || $authority['access_level'] === 'view') {
            throw new DomainException('The requester no longer has guardian access. Decline this request.', 409);
        }
        $query = $this->db->prepare("SELECT p.id,p.email,p.phone FROM parents p
            JOIN users u ON u.id=p.user_id AND u.status='active'
            JOIN student_parents sp ON sp.parent_id=p.id
            JOIN students s ON s.id=sp.student_id AND s.school_id=p.school_id AND s.status='active'
            WHERE p.school_id=? AND p.id=? AND p.user_id=? AND p.status='active' AND s.id=?
                AND sp.relation IN ".self::GUARDIAN_RELATIONS." FOR UPDATE");
        $query->execute([$actor['school_id'],$request['parent_id'],$request['requested_by'],$request['student_id']]);
        $parent = $query->fetch(PDO::FETCH_ASSOC);
        if (!$parent) throw new DomainException('The guardian link changed. Decline this request and ask for a new one.', 409);
        if ($request['kind'] !== 'contact') return;

        $values = [];
        foreach (['email','phone'] as $field) {
            if ($request['proposed_'.$field] === null) continue;
            if ($parent[$field] !== $request['previous_'.$field] && $parent[$field] !== $request['proposed_'.$field]) {
                throw new DomainException('The contact details changed after this request was filed. Decline it and ask for a new one.', 409);
            }
            $values[$field] = $request['proposed_'.$field];
        }
        // School contact information belongs to the guardian record, independently of the sign-in identity.
        $fields = implode(',', array_map(static fn(string $field): string => "$field=?", array_keys($values)));
        $query = $this->db->prepare("UPDATE parents SET $fields,updated_at=NOW() WHERE id=? AND school_id=?");
        $query->execute([...array_values($values),$parent['id'],$actor['school_id']]);
        try {
            (new ContactSyncService($this->db))->syncSourceRecord(
                (int)$actor['school_id'], (int)$actor['user_id'], 'parent', (int)$parent['id']
            );
        } catch (InvalidArgumentException|DomainException $error) {
            throw new DomainException('The school contact record needs correction before this request can be approved.', 409, $error);
        }
    }
}
