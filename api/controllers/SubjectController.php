<?php
/**
 * Subject Controller
 * Handles academic subjects management
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class SubjectController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
        $this->rbac = new RBACMiddleware();
    }

    public function index($params = []) {
        $this->rbac->requirePermission('subjects.view');
        
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;
        $search = isset($params['search']) ? trim($params['search']) : '';

        $where = "WHERE 1=1";
        $bindParams = [];
        $types = "";

        if ($schoolId) {
            $where .= " AND s.school_id = ?";
            $bindParams[] = $schoolId;
            $types .= "i";
        }

        if ($search) {
            $where .= " AND (s.name LIKE ? OR s.code LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindParams = array_merge($bindParams, [$searchTerm, $searchTerm]);
            $types .= "ss";
        }

        $sql = "SELECT s.*, 
                (SELECT COUNT(*) FROM teacher_subjects ts WHERE ts.subject_id = s.id) as teacher_count,
                (SELECT COUNT(*) FROM exams e WHERE e.subject_id = s.id) as exam_count
                FROM subjects s
                {$where}
                ORDER BY s.name";

        $stmt = $this->db->prepare($sql);
        if (!empty($bindParams)) {
            $stmt->bind_param($types, ...$bindParams);
        }
        $stmt->execute();
        $result = $stmt->get_result();
        
        $subjects = [];
        while ($row = $result->fetch_assoc()) {
            $subjects[] = $row;
        }

        return $this->success($subjects, 'Subjects retrieved successfully');
    }

    public function show($id) {
        $this->rbac->requirePermission('subjects.view');
        
        $sql = "SELECT s.*, sch.name as school_name
                FROM subjects s
                LEFT JOIN schools sch ON s.school_id = sch.id
                WHERE s.id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $subject = $stmt->get_result()->fetch_assoc();

        if (!$subject) {
            return $this->error('Subject not found', 404);
        }

        // Get teachers for this subject
        $sql = "SELECT t.id, t.first_name, t.last_name, t.employee_id
                FROM teachers t
                INNER JOIN teacher_subjects ts ON t.id = ts.teacher_id
                WHERE ts.subject_id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $teachers = [];
        while ($row = $result->fetch_assoc()) {
            $teachers[] = $row;
        }
        $subject['teachers'] = $teachers;

        return $this->success($subject, 'Subject retrieved successfully');
    }

    public function store($data) {
        $this->rbac->requirePermission('subjects.create');
        
        $required = ['name', 'school_id'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        $sql = "INSERT INTO subjects (school_id, name, code, description, credits, is_elective, status)
                VALUES (?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("isssiis",
            $data['school_id'],
            $data['name'],
            $data['code'] ?? null,
            $data['description'] ?? null,
            $data['credits'] ?? 1,
            $data['is_elective'] ?? false,
            $data['status'] ?? 'active'
        );

        if ($stmt->execute()) {
            return $this->show($this->db->insert_id);
        }

        return $this->error('Failed to create subject', 500);
    }

    public function update($id, $data) {
        $this->rbac->requirePermission('subjects.update');
        
        $stmt = $this->db->prepare("SELECT id FROM subjects WHERE id = ?");
        $stmt->bind_param("i", $id);
        $stmt->execute();
        if (!$stmt->get_result()->fetch_assoc()) {
            return $this->error('Subject not found', 404);
        }

        $fields = [];
        $values = [];
        $types = "";

        $allowedFields = ['name', 'code', 'description', 'credits', 'is_elective', 'status'];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
                $types .= in_array($field, ['credits', 'is_elective']) ? "i" : "s";
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $values[] = $id;
        $types .= "i";

        $sql = "UPDATE subjects SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$values);

        if ($stmt->execute()) {
            return $this->show($id);
        }

        return $this->error('Failed to update subject', 500);
    }

    public function destroy($id) {
        $this->rbac->requirePermission('subjects.delete');
        
        $stmt = $this->db->prepare("DELETE FROM subjects WHERE id = ?");
        $stmt->bind_param("i", $id);

        if ($stmt->execute()) {
            return $this->success(null, 'Subject deleted successfully');
        }

        return $this->error('Failed to delete subject', 500);
    }

    public function assignTeacher($subjectId, $teacherId) {
        $this->rbac->requirePermission('subjects.update');
        
        $sql = "INSERT IGNORE INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("ii", $teacherId, $subjectId);

        if ($stmt->execute()) {
            return $this->success(null, 'Teacher assigned successfully');
        }

        return $this->error('Failed to assign teacher', 500);
    }

    public function removeTeacher($subjectId, $teacherId) {
        $this->rbac->requirePermission('subjects.update');
        
        $sql = "DELETE FROM teacher_subjects WHERE teacher_id = ? AND subject_id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("ii", $teacherId, $subjectId);

        if ($stmt->execute()) {
            return $this->success(null, 'Teacher removed successfully');
        }

        return $this->error('Failed to remove teacher', 500);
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
