<?php
/**
 * Discipline Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class DisciplineController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
        $this->rbac = new RBACMiddleware();
    }

    public function index($params = []) {
        $this->rbac->requirePermission('discipline.view');
        
        $studentId = isset($params['student_id']) ? (int)$params['student_id'] : null;
        $status = isset($params['status']) ? trim($params['status']) : '';
        $incidentType = isset($params['incident_type']) ? trim($params['incident_type']) : '';

        $where = "WHERE 1=1";
        $bindParams = [];
        $types = "";

        if ($studentId) {
            $where .= " AND d.student_id = ?";
            $bindParams[] = $studentId;
            $types .= "i";
        }

        if ($status) {
            $where .= " AND d.status = ?";
            $bindParams[] = $status;
            $types .= "s";
        }

        if ($incidentType) {
            $where .= " AND d.incident_type = ?";
            $bindParams[] = $incidentType;
            $types .= "s";
        }

        $sql = "SELECT d.*, CONCAT(s.first_name, ' ', s.last_name) as student_name, s.student_id as student_code, c.name as class_name
                FROM discipline_records d
                LEFT JOIN students s ON d.student_id = s.id
                LEFT JOIN classes c ON s.class_id = c.id
                {$where}
                ORDER BY d.incident_date DESC";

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
        $this->rbac->requirePermission('discipline.view');
        
        $sql = "SELECT d.*, CONCAT(s.first_name, ' ', s.last_name) as student_name,
                CONCAT(u1.first_name, ' ', u1.last_name) as reported_by_name,
                CONCAT(u2.first_name, ' ', u2.last_name) as resolved_by_name
                FROM discipline_records d
                LEFT JOIN students s ON d.student_id = s.id
                LEFT JOIN users u1 ON d.reported_by = u1.id
                LEFT JOIN users u2 ON d.resolved_by = u2.id
                WHERE d.id = ?";
        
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
        $this->rbac->requirePermission('discipline.create');
        
        $user = $this->auth->authenticate();

        $sql = "INSERT INTO discipline_records (school_id, student_id, incident_date, incident_type, category, description, action_taken, detention_date, detention_duration, suspension_start, suspension_end, reported_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("iissssssisii",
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
            $user['user_id']
        );

        if ($stmt->execute()) {
            $id = $this->db->insert_id;
            $this->logAudit('discipline.created', 'discipline_records', $id, $user['user_id']);
            return $this->show($id);
        }

        return $this->error('Failed to create discipline record', 500);
    }

    public function resolve($id, $data) {
        $this->rbac->requirePermission('discipline.resolve');
        
        $user = $this->auth->authenticate();

        $sql = "UPDATE discipline_records SET status = 'resolved', resolution_notes = ?, resolved_by = ?, updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("sii", $data['resolution_notes'], $user['user_id'], $id);

        if ($stmt->execute()) {
            $this->logAudit('discipline.resolved', 'discipline_records', $id, $user['user_id']);
            return $this->show($id);
        }

        return $this->error('Failed to resolve record', 500);
    }

    public function destroy($id) {
        $this->rbac->requirePermission('discipline.delete');
        
        // Verify record exists
        $stmt = $this->db->prepare("SELECT * FROM discipline_records WHERE id = ?");
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $record = $stmt->get_result()->fetch_assoc();

        if (!$record) {
            return $this->error('Discipline record not found', 404);
        }

        $user = $this->auth->authenticate();

        // Delete the record
        $stmt = $this->db->prepare("DELETE FROM discipline_records WHERE id = ?");
        $stmt->bind_param("i", $id);

        if ($stmt->execute()) {
            $this->logAudit('discipline.deleted', 'discipline_records', $id, $user['user_id']);
            return $this->success(null, 'Discipline record deleted successfully');
        }

        return $this->error('Failed to delete discipline record', 500);
    }

    public function notifyParent($id) {
        $this->rbac->requirePermission('discipline.notify');
        
        $stmt = $this->db->prepare("UPDATE discipline_records SET parent_notified = TRUE, updated_at = NOW() WHERE id = ?");
        $stmt->bind_param("i", $id);

        if ($stmt->execute()) {
            return $this->success(null, 'Parent notification marked');
        }

        return $this->error('Failed to update record', 500);
    }

    private function logAudit($action, $entityType, $entityId, $userId) {
        $stmt = $this->db->prepare("INSERT INTO audit_logs (user_id, action, entity_type, entity_id, ip_address) VALUES (?, ?, ?, ?, ?)");
        $ip = $_SERVER['REMOTE_ADDR'] ?? null;
        $stmt->bind_param("issis", $userId, $action, $entityType, $entityId, $ip);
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
