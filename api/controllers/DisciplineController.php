<?php
/**
 * Discipline Controller - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class DisciplineController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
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
        RBACMiddleware::requirePermission('discipline.create');
        
        $user = AuthMiddleware::authenticate();

        $sql = "INSERT INTO discipline_records (school_id, student_id, incident_date, incident_type, category, description, action_taken, detention_date, detention_duration, suspension_start, suspension_end, discipline_code, reported_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $data['school_id'],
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
            $user['user_id']
        ]);

        $id = $this->db->lastInsertId();
        if ($id) {
            $this->logAudit('discipline.created', 'discipline_records', $id, $user['user_id']);
            return $this->show($id);
        }

        return $this->error('Failed to create discipline record', 500);
    }

    public function update($id, $data) {
        RBACMiddleware::requirePermission('discipline.update');
        
        $fields = [];
        $values = [];
        
        $allowedFields = ['incident_type', 'category', 'description', 'action_taken', 'status'];
        
        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }
        
        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }
        
        $values[] = $id;
        
        $sql = "UPDATE discipline_records SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        
        if ($stmt->execute($values)) {
            return $this->show($id);
        }
        
        return $this->error('Failed to update discipline record', 500);
    }

    public function resolve($id, $data) {
        RBACMiddleware::requirePermission('discipline.resolve');
        
        $user = AuthMiddleware::authenticate();

        $sql = "UPDATE discipline_records SET status = 'resolved', resolution_notes = ?, resolved_by = ?, updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);

        if ($stmt->execute([$data['resolution_notes'], $user['user_id'], $id])) {
            $this->logAudit('discipline.resolved', 'discipline_records', $id, $user['user_id']);
            return $this->show($id);
        }

        return $this->error('Failed to resolve record', 500);
    }

    public function destroy($id) {
        RBACMiddleware::requirePermission('discipline.delete');
        
        // Verify record exists
        $stmt = $this->db->prepare("SELECT * FROM discipline_records WHERE id = ?");
        $stmt->execute([$id]);
        $record = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$record) {
            return $this->error('Discipline record not found', 404);
        }

        $user = AuthMiddleware::authenticate();

        // Delete the record
        $stmt = $this->db->prepare("DELETE FROM discipline_records WHERE id = ?");

        if ($stmt->execute([$id])) {
            $this->logAudit('discipline.deleted', 'discipline_records', $id, $user['user_id']);
            return $this->success(null, 'Discipline record deleted successfully');
        }

        return $this->error('Failed to delete discipline record', 500);
    }

    public function notifyParent($id) {
        RBACMiddleware::requirePermission('discipline.notify');
        
        $stmt = $this->db->prepare("UPDATE discipline_records SET parent_notified = TRUE, updated_at = NOW() WHERE id = ?");

        if ($stmt->execute([$id])) {
            return $this->success(null, 'Parent notification marked');
        }

        return $this->error('Failed to update record', 500);
    }

    private function generateCode() {
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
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
