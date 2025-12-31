<?php
/**
 * Assignment Controller
 * Handles homework and assignments management
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class AssignmentController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
        $this->rbac = new RBACMiddleware();
    }

    public function index($params = []) {
        $this->rbac->requirePermission('assignments.view');
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;
        $classId = isset($params['class_id']) ? (int)$params['class_id'] : null;
        $subjectId = isset($params['subject_id']) ? (int)$params['subject_id'] : null;
        $status = isset($params['status']) ? trim($params['status']) : '';

        $where = "WHERE 1=1";
        $bindParams = [];
        $types = "";

        if ($schoolId) {
            $where .= " AND a.school_id = ?";
            $bindParams[] = $schoolId;
            $types .= "i";
        }

        if ($classId) {
            $where .= " AND a.class_id = ?";
            $bindParams[] = $classId;
            $types .= "i";
        }

        if ($subjectId) {
            $where .= " AND a.subject_id = ?";
            $bindParams[] = $subjectId;
            $types .= "i";
        }

        if ($status) {
            $where .= " AND a.status = ?";
            $bindParams[] = $status;
            $types .= "s";
        }

        $countSql = "SELECT COUNT(*) as total FROM assignments a {$where}";
        $countStmt = $this->db->prepare($countSql);
        if (!empty($bindParams)) {
            $countStmt->bind_param($types, ...$bindParams);
        }
        $countStmt->execute();
        $total = $countStmt->get_result()->fetch_assoc()['total'];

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
                LIMIT ? OFFSET ?";

        $bindParams[] = $limit;
        $bindParams[] = $offset;
        $types .= "ii";

        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$bindParams);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $assignments = [];
        while ($row = $result->fetch_assoc()) {
            $assignments[] = $row;
        }

        return $this->success([
            'assignments' => $assignments,
            'pagination' => [
                'total' => $total,
                'page' => $page,
                'limit' => $limit,
                'pages' => ceil($total / $limit)
            ]
        ], 'Assignments retrieved successfully');
    }

    public function show($id) {
        $this->rbac->requirePermission('assignments.view');
        
        $sql = "SELECT a.*, s.name as subject_name, c.name as class_name,
                CONCAT(t.first_name, ' ', t.last_name) as teacher_name
                FROM assignments a
                LEFT JOIN subjects s ON a.subject_id = s.id
                LEFT JOIN classes c ON a.class_id = c.id
                LEFT JOIN teachers t ON a.teacher_id = t.id
                WHERE a.id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $assignment = $stmt->get_result()->fetch_assoc();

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
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $submissions = [];
        while ($row = $result->fetch_assoc()) {
            $submissions[] = $row;
        }
        $assignment['submissions'] = $submissions;

        return $this->success($assignment, 'Assignment retrieved successfully');
    }

    public function store($data) {
        $this->rbac->requirePermission('assignments.create');
        
        $required = ['title', 'subject_id', 'class_id', 'teacher_id', 'due_date', 'school_id'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        $sql = "INSERT INTO assignments (school_id, subject_id, class_id, teacher_id, title,
                description, due_date, due_time, total_marks, attachment, term, academic_year, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("iiiissssdsiss",
            $data['school_id'],
            $data['subject_id'],
            $data['class_id'],
            $data['teacher_id'],
            $data['title'],
            $data['description'] ?? null,
            $data['due_date'],
            $data['due_time'] ?? null,
            $data['total_marks'] ?? null,
            $data['attachment'] ?? null,
            $data['term'] ?? 1,
            $data['academic_year'] ?? date('Y'),
            $data['status'] ?? 'draft'
        );

        if ($stmt->execute()) {
            return $this->show($this->db->insert_id);
        }

        return $this->error('Failed to create assignment', 500);
    }

    public function update($id, $data) {
        $this->rbac->requirePermission('assignments.update');
        
        $stmt = $this->db->prepare("SELECT id FROM assignments WHERE id = ?");
        $stmt->bind_param("i", $id);
        $stmt->execute();
        if (!$stmt->get_result()->fetch_assoc()) {
            return $this->error('Assignment not found', 404);
        }

        $fields = [];
        $values = [];
        $types = "";

        $allowedFields = ['title', 'description', 'due_date', 'due_time', 'total_marks', 'attachment', 'status'];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
                $types .= $field === 'total_marks' ? "d" : "s";
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $values[] = $id;
        $types .= "i";

        $sql = "UPDATE assignments SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$values);

        if ($stmt->execute()) {
            return $this->show($id);
        }

        return $this->error('Failed to update assignment', 500);
    }

    public function destroy($id) {
        $this->rbac->requirePermission('assignments.delete');
        
        $stmt = $this->db->prepare("DELETE FROM assignments WHERE id = ?");
        $stmt->bind_param("i", $id);

        if ($stmt->execute()) {
            return $this->success(null, 'Assignment deleted successfully');
        }

        return $this->error('Failed to delete assignment', 500);
    }

    public function submit($assignmentId, $data) {
        $this->rbac->requirePermission('assignments.submit');
        
        if (empty($data['student_id'])) {
            return $this->error('student_id is required', 400);
        }

        // Check if assignment exists and is published
        $stmt = $this->db->prepare("SELECT * FROM assignments WHERE id = ? AND status = 'published'");
        $stmt->bind_param("i", $assignmentId);
        $stmt->execute();
        $assignment = $stmt->get_result()->fetch_assoc();

        if (!$assignment) {
            return $this->error('Assignment not found or not published', 404);
        }

        // Check if already submitted
        $stmt = $this->db->prepare("SELECT id FROM assignment_submissions WHERE assignment_id = ? AND student_id = ?");
        $stmt->bind_param("ii", $assignmentId, $data['student_id']);
        $stmt->execute();
        if ($stmt->get_result()->fetch_assoc()) {
            return $this->error('Already submitted', 400);
        }

        // Check if late
        $isLate = strtotime($assignment['due_date']) < time();

        $sql = "INSERT INTO assignment_submissions (assignment_id, student_id, submission_text, attachment, status)
                VALUES (?, ?, ?, ?, ?)";
        
        $status = $isLate ? 'late' : 'submitted';
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("iisss",
            $assignmentId,
            $data['student_id'],
            $data['submission_text'] ?? null,
            $data['attachment'] ?? null,
            $status
        );

        if ($stmt->execute()) {
            return $this->success(null, 'Assignment submitted successfully');
        }

        return $this->error('Failed to submit assignment', 500);
    }

    public function grade($submissionId, $data) {
        $this->rbac->requirePermission('assignments.grade');
        
        if (!isset($data['marks_obtained'])) {
            return $this->error('marks_obtained is required', 400);
        }

        $user = $this->auth->authenticate();

        $sql = "UPDATE assignment_submissions SET 
                marks_obtained = ?, feedback = ?, graded_at = NOW(), graded_by = ?, status = 'graded'
                WHERE id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("dsii",
            $data['marks_obtained'],
            $data['feedback'] ?? null,
            $user['user_id'],
            $submissionId
        );

        if ($stmt->execute()) {
            return $this->success(null, 'Submission graded successfully');
        }

        return $this->error('Failed to grade submission', 500);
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
