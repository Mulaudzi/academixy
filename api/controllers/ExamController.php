<?php
/**
 * Exam Controller
 * Handles exam scheduling, marks entry, and results
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class ExamController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
        $this->rbac = new RBACMiddleware();
    }

    public function index($params = []) {
        $this->rbac->requirePermission('exams.view');
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;
        $classId = isset($params['class_id']) ? (int)$params['class_id'] : null;
        $subjectId = isset($params['subject_id']) ? (int)$params['subject_id'] : null;

        $where = "WHERE 1=1";
        $bindParams = [];
        $types = "";

        if ($schoolId) {
            $where .= " AND e.school_id = ?";
            $bindParams[] = $schoolId;
            $types .= "i";
        }

        if ($classId) {
            $where .= " AND e.class_id = ?";
            $bindParams[] = $classId;
            $types .= "i";
        }

        if ($subjectId) {
            $where .= " AND e.subject_id = ?";
            $bindParams[] = $subjectId;
            $types .= "i";
        }

        $countSql = "SELECT COUNT(*) as total FROM exams e {$where}";
        $countStmt = $this->db->prepare($countSql);
        if (!empty($bindParams)) {
            $countStmt->bind_param($types, ...$bindParams);
        }
        $countStmt->execute();
        $total = $countStmt->get_result()->fetch_assoc()['total'];

        $sql = "SELECT e.*, 
                s.name as subject_name, c.name as class_name,
                (SELECT COUNT(*) FROM grades g WHERE g.exam_id = e.id) as results_count
                FROM exams e
                LEFT JOIN subjects s ON e.subject_id = s.id
                LEFT JOIN classes c ON e.class_id = c.id
                {$where}
                ORDER BY e.date DESC
                LIMIT ? OFFSET ?";

        $bindParams[] = $limit;
        $bindParams[] = $offset;
        $types .= "ii";

        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$bindParams);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $exams = [];
        while ($row = $result->fetch_assoc()) {
            $exams[] = $row;
        }

        return $this->success([
            'exams' => $exams,
            'pagination' => [
                'total' => $total,
                'page' => $page,
                'limit' => $limit,
                'pages' => ceil($total / $limit)
            ]
        ], 'Exams retrieved successfully');
    }

    public function show($id) {
        $this->rbac->requirePermission('exams.view');
        
        $sql = "SELECT e.*, s.name as subject_name, c.name as class_name
                FROM exams e
                LEFT JOIN subjects s ON e.subject_id = s.id
                LEFT JOIN classes c ON e.class_id = c.id
                WHERE e.id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $exam = $stmt->get_result()->fetch_assoc();

        if (!$exam) {
            return $this->error('Exam not found', 404);
        }

        // Get results
        $sql = "SELECT g.*, CONCAT(st.first_name, ' ', st.last_name) as student_name, st.student_id as student_code
                FROM grades g
                INNER JOIN students st ON g.student_id = st.id
                WHERE g.exam_id = ?
                ORDER BY st.last_name, st.first_name";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $results = [];
        while ($row = $result->fetch_assoc()) {
            $results[] = $row;
        }
        $exam['results'] = $results;

        return $this->success($exam, 'Exam retrieved successfully');
    }

    public function store($data) {
        $this->rbac->requirePermission('exams.create');
        
        $required = ['name', 'exam_type', 'subject_id', 'class_id', 'date', 'total_marks', 'school_id'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        $user = $this->auth->authenticate();

        $sql = "INSERT INTO exams (school_id, name, exam_type, subject_id, class_id, date, 
                start_time, end_time, total_marks, passing_marks, term, academic_year, 
                instructions, status, created_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("issiisssddiissi",
            $data['school_id'],
            $data['name'],
            $data['exam_type'],
            $data['subject_id'],
            $data['class_id'],
            $data['date'],
            $data['start_time'] ?? null,
            $data['end_time'] ?? null,
            $data['total_marks'],
            $data['passing_marks'] ?? null,
            $data['term'] ?? 1,
            $data['academic_year'] ?? date('Y'),
            $data['instructions'] ?? null,
            $data['status'] ?? 'scheduled',
            $user['user_id']
        );

        if ($stmt->execute()) {
            return $this->show($this->db->insert_id);
        }

        return $this->error('Failed to create exam', 500);
    }

    public function update($id, $data) {
        $this->rbac->requirePermission('exams.update');
        
        $stmt = $this->db->prepare("SELECT id FROM exams WHERE id = ?");
        $stmt->bind_param("i", $id);
        $stmt->execute();
        if (!$stmt->get_result()->fetch_assoc()) {
            return $this->error('Exam not found', 404);
        }

        $fields = [];
        $values = [];
        $types = "";

        $allowedFields = [
            'name', 'exam_type', 'date', 'start_time', 'end_time',
            'total_marks', 'passing_marks', 'term', 'instructions', 'status'
        ];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
                $types .= in_array($field, ['total_marks', 'passing_marks']) ? "d" : (in_array($field, ['term']) ? "i" : "s");
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $values[] = $id;
        $types .= "i";

        $sql = "UPDATE exams SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$values);

        if ($stmt->execute()) {
            return $this->show($id);
        }

        return $this->error('Failed to update exam', 500);
    }

    public function destroy($id) {
        $this->rbac->requirePermission('exams.delete');
        
        $stmt = $this->db->prepare("DELETE FROM exams WHERE id = ?");
        $stmt->bind_param("i", $id);

        if ($stmt->execute()) {
            return $this->success(null, 'Exam deleted successfully');
        }

        return $this->error('Failed to delete exam', 500);
    }

    public function enterMarks($examId, $data) {
        $this->rbac->requirePermission('grades.create');
        
        if (empty($data['marks']) || !is_array($data['marks'])) {
            return $this->error('Marks data is required', 400);
        }

        // Get exam details
        $stmt = $this->db->prepare("SELECT * FROM exams WHERE id = ?");
        $stmt->bind_param("i", $examId);
        $stmt->execute();
        $exam = $stmt->get_result()->fetch_assoc();

        if (!$exam) {
            return $this->error('Exam not found', 404);
        }

        $user = $this->auth->authenticate();
        $insertedCount = 0;

        foreach ($data['marks'] as $mark) {
            if (empty($mark['student_id'])) continue;

            $marksObtained = $mark['marks_obtained'] ?? 0;
            $percentage = ($marksObtained / $exam['total_marks']) * 100;
            $gradeLetter = $this->calculateGrade($percentage);

            $sql = "INSERT INTO grades (school_id, student_id, exam_id, subject_id, class_id, 
                    marks_obtained, grade_letter, percentage, remarks, term, academic_year, graded_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    ON DUPLICATE KEY UPDATE
                    marks_obtained = VALUES(marks_obtained),
                    grade_letter = VALUES(grade_letter),
                    percentage = VALUES(percentage),
                    remarks = VALUES(remarks),
                    graded_by = VALUES(graded_by),
                    updated_at = NOW()";
            
            $stmt = $this->db->prepare($sql);
            $stmt->bind_param("iiiiidsdsiii",
                $exam['school_id'],
                $mark['student_id'],
                $examId,
                $exam['subject_id'],
                $exam['class_id'],
                $marksObtained,
                $gradeLetter,
                $percentage,
                $mark['remarks'] ?? null,
                $exam['term'],
                $exam['academic_year'],
                $user['user_id']
            );
            
            if ($stmt->execute()) {
                $insertedCount++;
            }
        }

        return $this->success(['count' => $insertedCount], "Marks entered for {$insertedCount} students");
    }

    private function calculateGrade($percentage) {
        if ($percentage >= 80) return 'A';
        if ($percentage >= 70) return 'B';
        if ($percentage >= 60) return 'C';
        if ($percentage >= 50) return 'D';
        if ($percentage >= 40) return 'E';
        return 'F';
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
