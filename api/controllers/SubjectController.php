<?php
/**
 * Subject Controller
 * Handles academic subjects management - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class SubjectController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('subjects.view');
        
        $search = isset($params['search']) ? trim($params['search']) : '';

        // MANDATORY: Use school_id from authenticated payload
        $where = "WHERE s.school_id = ?";
        $bindParams = [$payload['school_id']];

        if ($search) {
            $where .= " AND (s.name LIKE ? OR s.code LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindParams[] = $searchTerm;
            $bindParams[] = $searchTerm;
        }

        $sql = "SELECT s.* FROM subjects s {$where} ORDER BY s.name";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $subjects = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::wrap($subjects, 'subjects');
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('subjects.view');
        
        $sql = "SELECT s.*, sch.name as school_name
                FROM subjects s
                LEFT JOIN schools sch ON s.school_id = sch.id
                WHERE s.id = ? AND s.school_id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id, $payload['school_id']]);
        $subject = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$subject) {
            return $this->error('Subject not found', 404);
        }

        // Get teachers for this subject
        $sql = "SELECT t.id, t.first_name, t.last_name, t.employee_id
                FROM teachers t
                INNER JOIN teacher_subjects ts ON t.id = ts.teacher_id
                WHERE ts.subject_id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id]);
        $subject['teachers'] = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::wrap($subject, 'subjects');
    }

    public function store($data) {
        $payload = RBACMiddleware::requirePermission('subjects.create');
        
        $required = ['name'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        $sql = "INSERT INTO subjects (school_id, name, code, subject_code, description, credits, is_elective, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $payload['school_id'],
            $data['name'],
            $data['code'] ?? null,
            $this->generateCode(),
            $data['description'] ?? null,
            $data['credits'] ?? 1,
            (int)($data['is_elective'] ?? false),
            $data['status'] ?? 'active'
        ]);

        $insertId = $this->db->lastInsertId();
        if ($insertId) {
            return $this->show($insertId);
        }

        return $this->error('Failed to create subject', 500);
    }

    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('subjects.update');
        
        $stmt = $this->db->prepare("SELECT id FROM subjects WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        if (!$stmt->fetch()) {
            return $this->error('Subject not found', 404);
        }

        $fields = [];
        $values = [];

        $allowedFields = ['name', 'code', 'description', 'credits', 'is_elective', 'status'];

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

        $sql = "UPDATE subjects SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        
        if ($stmt->execute($values)) {
            return $this->show($id);
        }

        return $this->error('Failed to update subject', 500);
    }

    public function destroy($id) {
        RBACMiddleware::requirePermission('subjects.delete');
        
        $stmt = $this->db->prepare("DELETE FROM subjects WHERE id = ?");
        
        if ($stmt->execute([$id])) {
            return $this->success(null, 'Subject deleted successfully');
        }

        return $this->error('Failed to delete subject', 500);
    }

    public function assignTeacher($subjectId, $teacherId) {
        RBACMiddleware::requirePermission('subjects.update');
        
        $sql = "INSERT IGNORE INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)";
        $stmt = $this->db->prepare($sql);

        if ($stmt->execute([$teacherId, $subjectId])) {
            return $this->success(null, 'Teacher assigned successfully');
        }

        return $this->error('Failed to assign teacher', 500);
    }

    public function removeTeacher($subjectId, $teacherId) {
        RBACMiddleware::requirePermission('subjects.update');
        
        $sql = "DELETE FROM teacher_subjects WHERE teacher_id = ? AND subject_id = ?";
        $stmt = $this->db->prepare($sql);

        if ($stmt->execute([$teacherId, $subjectId])) {
            return $this->success(null, 'Teacher removed successfully');
        }

        return $this->error('Failed to remove teacher', 500);
    }

    private function generateCode() {
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
    }

    private function success($data, $message = 'Success', $code = 200) {
        http_response_code($code);
        return ['success' => true, 'message' => $message, 'data' => $data];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'message' => $message, 'data' => null];
    }
}
