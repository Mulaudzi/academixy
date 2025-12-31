<?php
/**
 * Health Records Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class HealthController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
        $this->rbac = new RBACMiddleware();
    }

    public function index($params = []) {
        $this->rbac->requirePermission('health.view');
        
        $studentId = isset($params['student_id']) ? (int)$params['student_id'] : null;
        $type = isset($params['type']) ? trim($params['type']) : '';

        $where = "WHERE 1=1";
        $bindParams = [];
        $types = "";

        if ($studentId) {
            $where .= " AND h.student_id = ?";
            $bindParams[] = $studentId;
            $types .= "i";
        }

        if ($type) {
            $where .= " AND h.record_type = ?";
            $bindParams[] = $type;
            $types .= "s";
        }

        $sql = "SELECT h.*, CONCAT(s.first_name, ' ', s.last_name) as student_name, s.student_id as student_code
                FROM health_records h
                LEFT JOIN students s ON h.student_id = s.id
                {$where}
                ORDER BY h.record_date DESC";

        $stmt = $this->db->prepare($sql);
        if (!empty($bindParams)) {
            $stmt->bind_param($types, ...$bindParams);
        }
        $stmt->execute();
        $result = $stmt->get_result();
        
        $records = [];
        while ($row = $result->fetch_assoc()) {
            $records[] = $row;
        }

        return $this->success($records);
    }

    public function show($id) {
        $this->rbac->requirePermission('health.view');
        
        $sql = "SELECT h.*, CONCAT(s.first_name, ' ', s.last_name) as student_name
                FROM health_records h
                LEFT JOIN students s ON h.student_id = s.id
                WHERE h.id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $record = $stmt->get_result()->fetch_assoc();

        if (!$record) {
            return $this->error('Record not found', 404);
        }

        return $this->success($record);
    }

    public function store($data) {
        $this->rbac->requirePermission('health.create');
        
        $user = $this->auth->authenticate();

        $sql = "INSERT INTO health_records (school_id, student_id, record_type, record_date, description, diagnosis, treatment, medication, next_followup, notes, is_confidential, recorded_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("iissssssssii",
            $data['school_id'],
            $data['student_id'],
            $data['record_type'],
            $data['record_date'] ?? date('Y-m-d'),
            $data['description'] ?? null,
            $data['diagnosis'] ?? null,
            $data['treatment'] ?? null,
            $data['medication'] ?? null,
            $data['next_followup'] ?? null,
            $data['notes'] ?? null,
            $data['is_confidential'] ?? false,
            $user['user_id']
        );

        if ($stmt->execute()) {
            return $this->show($this->db->insert_id);
        }

        return $this->error('Failed to create health record', 500);
    }

    public function update($id, $data) {
        $this->rbac->requirePermission('health.update');
        
        $fields = [];
        $values = [];
        $types = "";

        $allowedFields = ['record_type', 'record_date', 'description', 'diagnosis', 'treatment', 'medication', 'next_followup', 'notes', 'is_confidential'];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
                $types .= $field === 'is_confidential' ? "i" : "s";
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $values[] = $id;
        $types .= "i";

        $sql = "UPDATE health_records SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$values);

        if ($stmt->execute()) {
            return $this->show($id);
        }

        return $this->error('Failed to update health record', 500);
    }

    public function destroy($id) {
        $this->rbac->requirePermission('health.delete');
        
        // Verify record exists
        $stmt = $this->db->prepare("SELECT h.*, s.school_id FROM health_records h LEFT JOIN students s ON h.student_id = s.id WHERE h.id = ?");
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $record = $stmt->get_result()->fetch_assoc();

        if (!$record) {
            return $this->error('Health record not found', 404);
        }

        $user = $this->auth->authenticate();

        // Delete the record
        $stmt = $this->db->prepare("DELETE FROM health_records WHERE id = ?");
        $stmt->bind_param("i", $id);

        if ($stmt->execute()) {
            // Log audit with sensitive flag
            $this->logAudit('health_record.deleted', 'health_records', $id, $user['user_id'], 'Sensitive health record deleted');
            return $this->success(null, 'Health record deleted successfully');
        }

        return $this->error('Failed to delete health record', 500);
    }

    public function getStudentHistory($studentId) {
        return $this->index(['student_id' => $studentId]);
    }

    private function logAudit($action, $entityType, $entityId, $userId, $notes = null) {
        $stmt = $this->db->prepare("INSERT INTO audit_logs (user_id, action, entity_type, entity_id, ip_address, details, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())");
        $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
        $stmt->bind_param("ississ", $userId, $action, $entityType, $entityId, $ip, $notes);
        $stmt->execute();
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
