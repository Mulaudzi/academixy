<?php
/**
 * Discipline Controller - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';

require_once __DIR__.'/../services/CampusReadScope.php';
class DisciplineController {
    private const INCIDENT_TYPES = ['minor', 'moderate', 'major', 'severe', 'positive'];
    private const STATUSES = ['open', 'resolved', 'escalated'];
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    private function validate(array $data, bool $create): ?array {
        foreach ($create ? ['student_id', 'incident_type', 'description'] : [] as $field) {
            if (!isset($data[$field]) || trim((string)$data[$field]) === '') return $this->error("{$field} is required", 422);
        }
        if (array_key_exists('incident_type', $data) && !in_array($data['incident_type'], self::INCIDENT_TYPES, true)) return $this->error('Invalid incident type', 422);
        if (array_key_exists('status', $data) && !in_array($data['status'], self::STATUSES, true)) return $this->error('Invalid status', 422);
        foreach (['category' => 100, 'description' => 10000, 'action_taken' => 10000, 'resolution_notes' => 10000] as $field => $limit) {
            if (array_key_exists($field, $data) && $data[$field] !== null && (!is_string($data[$field]) || mb_strlen($data[$field]) > $limit)) return $this->error("Invalid {$field}", 422);
        }
        return null;
    }

    private function studentBelongsToSchool($studentId, $schoolId): bool {
        $stmt = $this->db->prepare('SELECT 1 FROM students WHERE id=? AND school_id=?');
        $stmt->execute([$studentId, $schoolId]);
        return (bool)$stmt->fetchColumn();
    }

    private function lockedRecord($id, $schoolId): ?array {
        $stmt = $this->db->prepare('SELECT * FROM discipline_records WHERE id=? AND school_id=? FOR UPDATE');
        $stmt->execute([$id, $schoolId]);
        return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
    }

    private function event($user, $id, string $name, array $payload, string $key): void {
        (new DomainEventService($this->db))->append((int)$user['school_id'], (int)$user['user_id'], 'discipline_record', (string)$id, $name, $payload, $key);
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('discipline.view');
        
        $studentId = isset($params['student_id']) ? (int)$params['student_id'] : null;
        $status = isset($params['status']) ? trim($params['status']) : '';
        $incidentType = isset($params['incident_type']) ? trim($params['incident_type']) : '';

        // MANDATORY: Always enforce school_id from authenticated payload
        $schoolId = $payload['school_id'];
        
        $where = "WHERE d.school_id = ?";
        $bindParams = [$schoolId];
        if (CampusReadScope::isFamily($payload)) {
            [$scope,$bindings]=CampusReadScope::learner($payload,'scope_student.id=d.student_id',true);
            $where.=" AND $scope";
            array_push($bindParams,...$bindings);
        } elseif ($payload['role']==='teacher') {
            $where.=" AND EXISTS (SELECT 1 FROM teachers t WHERE t.user_id=? AND t.school_id=d.school_id
                AND t.status='active' AND c.status='active' AND c.school_id=d.school_id
                AND (c.class_teacher_id=t.id OR EXISTS (SELECT 1 FROM teacher_classes tc WHERE tc.teacher_id=t.id AND tc.class_id=c.id)))";
            $bindParams[]=$payload['user_id'];
        }

        if ($studentId) {
            $where .= " AND d.student_id = ?";
            $bindParams[] = $studentId;
        }

        if ($status) {
            $where .= " AND d.status = ?";
            $bindParams[] = $status;
        }

        if ($incidentType) {
            $where .= " AND d.incident_type = ?";
            $bindParams[] = $incidentType;
        }

        $sql = "SELECT d.*, CONCAT(s.first_name, ' ', s.last_name) as student_name, s.student_id as student_code, c.name as class_name
                FROM discipline_records d
                LEFT JOIN students s ON d.student_id = s.id
                LEFT JOIN classes c ON s.class_id = c.id
                {$where}
                ORDER BY d.incident_date DESC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $records = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::wrap($records, 'discipline');
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('discipline.view');
        $schoolId = $payload['school_id'];
        
        $sql = "SELECT d.*, CONCAT(s.first_name, ' ', s.last_name) as student_name,
                CONCAT(u1.first_name, ' ', u1.last_name) as reported_by_name,
                CONCAT(u2.first_name, ' ', u2.last_name) as resolved_by_name
                FROM discipline_records d
                LEFT JOIN students s ON d.student_id = s.id
                LEFT JOIN users u1 ON d.reported_by = u1.id
                LEFT JOIN users u2 ON d.resolved_by = u2.id
                WHERE d.id = ? AND d.school_id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id, $schoolId]);
        $record = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$record) {
            return $this->error('Record not found', 404);
        }

        return ApiResponse::wrap($record, 'discipline');
    }

    public function store($data) {
        $user = RBACMiddleware::requirePermission('discipline.create');
        if ($error = $this->validate($data, true)) return $error;
        if (!$this->studentBelongsToSchool($data['student_id'], $user['school_id'])) return $this->error('Student not found', 422);

        $this->db->beginTransaction();
        try {
        $positive=$data['incident_type']==='positive';
        if ($positive && (!empty($data['detention_date']) || !empty($data['detention_duration']) || !empty($data['suspension_start']) || !empty($data['suspension_end']))) {
            $this->db->rollBack();
            return $this->error('Positive notes cannot carry sanctions',422);
        }
        $sql = "INSERT INTO discipline_records (school_id, student_id, incident_date, incident_type, category, description, action_taken, detention_date, detention_duration, suspension_start, suspension_end, discipline_code, reported_by, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $user['school_id'],
            $data['student_id'],
            $data['incident_date'] ?? date('Y-m-d'),
            $data['incident_type'],
            $data['category'] ?? null,
            $data['description'],
            $data['action_taken'] ?? null,
            $data['detention_date'] ?? null,
            $data['detention_duration'] ?? null,
            $data['suspension_start'] ?? null,
            $data['suspension_end'] ?? null,
            $this->generateCode(),
            $user['user_id'], $positive?'resolved':'open'
        ]);

        $id = $this->db->lastInsertId();
        $this->logAudit('discipline.created', 'discipline_records', $id, $user['user_id']);
        $this->event($user, $id, 'discipline.created', ['discipline_record_id' => (string)$id, 'student_id' => (string)$data['student_id']], "discipline:{$id}:created");
        $this->db->commit();
        return $this->show($id);
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    public function update($id, $data) {
        $user = RBACMiddleware::requirePermission('discipline.update');
        if ($error = $this->validate($data, false)) return $error;
        
        $fields = [];
        $values = [];
        
        $allowedFields = ['incident_type', 'category', 'description', 'action_taken', 'status'];
        
        foreach ($allowedFields as $field) {
            if (array_key_exists($field, $data)) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }
        
        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }
        
        $this->db->beginTransaction();
        try {
            $before = $this->lockedRecord($id, $user['school_id']);
            if (!$before) { $this->db->rollBack(); return $this->error('Record not found', 404); }
            if ((($data['incident_type']??$before['incident_type'])==='positive') !== ($before['incident_type']==='positive')
                || ($before['incident_type']==='positive' && ($data['status']??'resolved')!=='resolved')) {
                $this->db->rollBack();
                return $this->error('Keep positive notes separate from incidents.',422);
            }
            $values[] = $id;
            $values[] = $user['school_id'];
            $sql = "UPDATE discipline_records SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ? AND school_id = ?";
            $this->db->prepare($sql)->execute($values);
            $changed = array_values(array_intersect($allowedFields, array_keys($data)));
            $key = "discipline:{$id}:updated:" . hash('sha256', json_encode([array_intersect_key($data, array_flip($changed)), $before['updated_at'] ?? $before['created_at']], JSON_THROW_ON_ERROR));
            $this->event($user, $id, 'discipline.updated', ['discipline_record_id' => (string)$id, 'changed_fields' => $changed], $key);
            $this->db->commit();
            return $this->show($id);
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    public function resolve($id, $data) {
        $user = RBACMiddleware::requirePermission('discipline.resolve');
        if (!isset($data['resolution_notes']) || trim((string)$data['resolution_notes']) === '') return $this->error('resolution_notes is required', 422);
        if ($error = $this->validate(['resolution_notes' => $data['resolution_notes']], false)) return $error;
        $this->db->beginTransaction();
        try {
            $record = $this->lockedRecord($id, $user['school_id']);
            if (!$record) { $this->db->rollBack(); return $this->error('Record not found', 404); }
            $sql = "UPDATE discipline_records SET status = 'resolved', resolution_notes = ?, resolved_by = ?, updated_at = NOW() WHERE id = ? AND school_id = ?";
            $this->db->prepare($sql)->execute([$data['resolution_notes'], $user['user_id'], $id, $user['school_id']]);
            $this->logAudit('discipline.resolved', 'discipline_records', $id, $user['user_id']);
            $this->event($user, $id, 'discipline.resolved', ['discipline_record_id' => (string)$id], "discipline:{$id}:resolved");
            $this->db->commit();
            return $this->show($id);
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    public function destroy($id) {
        $user = RBACMiddleware::requirePermission('discipline.delete');
        $this->db->beginTransaction();
        try {
            $record = $this->lockedRecord($id, $user['school_id']);
            if (!$record) { $this->db->rollBack(); return $this->error('Discipline record not found', 404); }
            $this->db->prepare('DELETE FROM discipline_records WHERE id=? AND school_id=?')->execute([$id, $user['school_id']]);
            $this->logAudit('discipline.deleted', 'discipline_records', $id, $user['user_id']);
            $this->event($user, $id, 'discipline.deleted', ['discipline_record_id' => (string)$id], "discipline:{$id}:deleted");
            $this->db->commit();
            return $this->success(null, 'Discipline record deleted successfully');
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    public function notifyParent($id) {
        $user = RBACMiddleware::requirePermission('discipline.notify');
        $this->db->beginTransaction();
        try {
            $record = $this->lockedRecord($id, $user['school_id']);
            if (!$record) { $this->db->rollBack(); return $this->error('Record not found', 404); }
            $this->db->prepare('UPDATE discipline_records SET parent_notified=TRUE, updated_at=NOW() WHERE id=? AND school_id=?')->execute([$id, $user['school_id']]);
            $this->logAudit('discipline.parent_notified', 'discipline_records', $id, $user['user_id']);
            $this->event($user, $id, 'discipline.parent_notified', ['discipline_record_id' => (string)$id], "discipline:{$id}:parent-notified");
            $this->db->commit();
            return $this->success(null, 'Parent notification marked');
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    private function generateCode() {
        return substr(bin2hex(random_bytes(7)), 0, 13);
    }

    private function logAudit($action, $entityType, $entityId, $userId) {
        // Generate unique identifier (13 characters: alphanumeric)
        $logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
        
        $stmt = $this->db->prepare("INSERT INTO audit_logs (log_code, user_id, action, entity_type, entity_id, ip_address) VALUES (?, ?, ?, ?, ?, ?)");
        $ip = $_SERVER['REMOTE_ADDR'] ?? null;
        $stmt->execute([$logCode, $userId, $action, $entityType, $entityId, $ip]);
    }

    private function success($data, $message = 'Success') {
        http_response_code(200);
        return ['success' => true, 'message' => $message, 'data' => $data];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'message' => $message, 'data' => null];
    }
}
