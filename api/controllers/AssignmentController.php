<?php
/**
 * Assignment Controller - PDO version
 * Handles homework and assignments management
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class AssignmentController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('assignments.view');
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $classCode = isset($params['class_code']) ? trim($params['class_code']) : null;
        $subjectCode = isset($params['subject_code']) ? trim($params['subject_code']) : null;
        $status = isset($params['status']) ? trim($params['status']) : '';

        // MANDATORY: Always enforce school_id from authenticated payload
        $schoolId = $payload['school_id'];
        $userRole = $payload['role'];
        $userId = $payload['user_id'];

        $where = "WHERE a.school_id = ?";
        $bindParams = [$schoolId];

        if ($classCode) {
            $where .= " AND c.class_code = ?";
            $bindParams[] = $classCode;
        }

        if ($subjectCode) {
            $where .= " AND s.subject_code = ?";
            $bindParams[] = $subjectCode;
        }

        if ($status) {
            $where .= " AND a.status = ?";
            $bindParams[] = $status;
        }

        // Role-based filtering
        if ($userRole == ROLE_STUDENT) {
            $where .= " AND a.class_id IN (SELECT class_id FROM students WHERE user_id = ?)";
            $bindParams[] = $userId;
        } elseif ($userRole == ROLE_TEACHER) {
            $where .= " AND a.teacher_id = (SELECT id FROM teachers WHERE user_id = ?)";
            $bindParams[] = $userId;
        }

        $countSql = "SELECT COUNT(*) as total FROM assignments a {$where}";
        $countStmt = $this->db->prepare($countSql);
        $countStmt->execute($bindParams);
        $total = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];

        $sql = "SELECT a.*, 
                s.name as subject_name, c.name as class_name,
                CONCAT(t.first_name, ' ', t.last_name) as teacher_name,
                (SELECT COUNT(*) FROM assignment_submissions asub WHERE asub.assignment_id = a.id) as submissions_count
                FROM assignments a
                LEFT JOIN subjects s ON a.subject_id = s.id
                LEFT JOIN classes c ON a.class_id = c.id
                LEFT JOIN teachers t ON a.teacher_id = t.id
                {$where}
                ORDER BY a.due_date DESC
                LIMIT {$limit} OFFSET {$offset}";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $assignments = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::wrap(['assignments' => $assignments,
            'pagination' => [
                'total' => $total,
                'page' => $page,
                'limit' => $limit,
                'pages' => ceil($total / $limit)
            ]
        ], 'Assignments retrieved successfully');
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('assignments.view');
        
        $sql = "SELECT a.*, s.name as subject_name, c.name as class_name,
                CONCAT(t.first_name, ' ', t.last_name) as teacher_name
                FROM assignments a
                LEFT JOIN subjects s ON a.subject_id = s.id
                LEFT JOIN classes c ON a.class_id = c.id
                LEFT JOIN teachers t ON a.teacher_id = t.id
                WHERE a.id = ? AND a.school_id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id, $payload['school_id']]);
        $assignment = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$assignment) {
            return $this->error('Assignment not found', 404);
        }

        // Get submissions
        $sql = "SELECT asub.*, CONCAT(st.first_name, ' ', st.last_name) as student_name
                FROM assignment_submissions asub
                INNER JOIN students st ON asub.student_id = st.id
                WHERE asub.assignment_id = ?
                ORDER BY asub.submitted_at DESC";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id]);
        $assignment['submissions'] = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::wrap($assignment, 'assignments');
    }

    public function store($data) {
        $payload = RBACMiddleware::requirePermission('assignments.create');
        
        $required = ['title', 'subject_id', 'class_id', 'teacher_id', 'due_date'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        // Use school_id from authenticated payload, not from request
        $sql = "INSERT INTO assignments (school_id, subject_id, class_id, teacher_id, title,
                description, due_date, due_time, total_marks, attachment, assignment_code, term, academic_year, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $payload['school_id'],
            $data['subject_id'],
            $data['class_id'],
            $data['teacher_id'],
            $data['title'],
            $data['description'] ?? null,
            $data['due_date'],
            $data['due_time'] ?? null,
            $data['total_marks'] ?? null,
            $data['attachment'] ?? null,
            $this->generateCode(),
            $data['term'] ?? 1,
            $data['academic_year'] ?? date('Y'),
            $data['status'] ?? 'draft'
        ]);

        $insertId = $this->db->lastInsertId();
        if ($insertId) {
            return $this->show($insertId);
        }

        return $this->error('Failed to create assignment', 500);
    }

    public function update($id, $data) {
        RBACMiddleware::requirePermission('assignments.update');
        
        $stmt = $this->db->prepare("SELECT id FROM assignments WHERE id = ?");
        $stmt->execute([$id]);
        if (!$stmt->fetch()) {
            return $this->error('Assignment not found', 404);
        }

        $fields = [];
        $values = [];

        $allowedFields = ['title', 'description', 'due_date', 'due_time', 'total_marks', 'attachment', 'status'];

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

        $sql = "UPDATE assignments SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);

        if ($stmt->execute($values)) {
            return $this->show($id);
        }

        return $this->error('Failed to update assignment', 500);
    }

    public function destroy($id) {
        RBACMiddleware::requirePermission('assignments.delete');
        
        $stmt = $this->db->prepare("DELETE FROM assignments WHERE id = ?");

        if ($stmt->execute([$id])) {
            return $this->success(null, 'Assignment deleted successfully');
        }

        return $this->error('Failed to delete assignment', 500);
    }

    public function submit($assignmentId, $data) {
        RBACMiddleware::requirePermission('assignments.submit');
        
        if (empty($data['student_id'])) {
            return $this->error('student_id is required', 400);
        }

        // Check if assignment exists and is published
        $stmt = $this->db->prepare("SELECT * FROM assignments WHERE id = ? AND status = 'published'");
        $stmt->execute([$assignmentId]);
        $assignment = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$assignment) {
            return $this->error('Assignment not found or not published', 404);
        }

        // Check if already submitted
        $stmt = $this->db->prepare("SELECT id FROM assignment_submissions WHERE assignment_id = ? AND student_id = ?");
        $stmt->execute([$assignmentId, $data['student_id']]);
        if ($stmt->fetch()) {
            return $this->error('Already submitted', 400);
        }

        // Check if late
        $isLate = strtotime($assignment['due_date']) < time();

        $sql = "INSERT INTO assignment_submissions (assignment_id, student_id, submission_text, attachment, status)
                VALUES (?, ?, ?, ?, ?)";
        
        $status = $isLate ? 'late' : 'submitted';
        $stmt = $this->db->prepare($sql);

        if ($stmt->execute([
            $assignmentId,
            $data['student_id'],
            $data['submission_text'] ?? null,
            $data['attachment'] ?? null,
            $status
        ])) {
            return $this->success(null, 'Assignment submitted successfully');
        }

        return $this->error('Failed to submit assignment', 500);
    }

    public function grade($submissionId, $data) {
        RBACMiddleware::requirePermission('assignments.grade');
        
        if (!isset($data['marks_obtained'])) {
            return $this->error('marks_obtained is required', 400);
        }

        $user = AuthMiddleware::authenticate();

        $sql = "UPDATE assignment_submissions SET 
                marks_obtained = ?, feedback = ?, graded_at = NOW(), graded_by = ?, status = 'graded'
                WHERE id = ?";
        
        $stmt = $this->db->prepare($sql);

        if ($stmt->execute([
            $data['marks_obtained'],
            $data['feedback'] ?? null,
            $user['user_id'],
            $submissionId
        ])) {
            return $this->success(null, 'Submission graded successfully');
        }

        return $this->error('Failed to grade submission', 500);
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
