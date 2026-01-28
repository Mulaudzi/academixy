<?php
/**
 * Grade Controller - PDO version
 * Handles student grades and academic results
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class GradeController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('grades.view');
        
        // CRITICAL: Always enforce school_id for all users
        $userSchoolId = $payload['school_id'];
        $userRole = $payload['role'];
        $userId = $payload['user_id'];
        
        $studentId = isset($params['student_id']) ? (int)$params['student_id'] : null;
        $classId = isset($params['class_id']) ? (int)$params['class_id'] : null;
        $subjectId = isset($params['subject_id']) ? (int)$params['subject_id'] : null;
        $term = isset($params['term']) ? (int)$params['term'] : null;
        $year = isset($params['year']) ? (int)$params['year'] : null;

        $where = "WHERE g.school_id = ?";
        $bindParams = [$userSchoolId];

        // Role-based filtering
        if ($userRole === ROLE_STUDENT) {
            $where .= " AND g.student_id = ?";
            $bindParams[] = $userId;
        } elseif ($userRole === ROLE_PARENT) {
            $where .= " AND g.student_id IN (SELECT student_id FROM student_parents WHERE parent_id IN (SELECT id FROM parents WHERE user_id = ?))";
            $bindParams[] = $userId;
        } elseif ($userRole === ROLE_TEACHER) {
            $where .= " AND g.class_id IN (SELECT class_id FROM teacher_classes WHERE teacher_id IN (SELECT id FROM teachers WHERE user_id = ?))";
            $bindParams[] = $userId;
        }

        if ($studentId) {
            $where .= " AND g.student_id = ?";
            $bindParams[] = $studentId;
        }

        if ($classId) {
            $where .= " AND g.class_id = ?";
            $bindParams[] = $classId;
        }

        if ($subjectId) {
            $where .= " AND g.subject_id = ?";
            $bindParams[] = $subjectId;
        }

        if ($term) {
            $where .= " AND g.term = ?";
            $bindParams[] = $term;
        }

        if ($year) {
            $where .= " AND g.academic_year = ?";
            $bindParams[] = $year;
        }

        $sql = "SELECT g.*, 
                CONCAT(st.first_name, ' ', st.last_name) as student_name,
                st.student_id as student_code,
                s.name as subject_name,
                c.name as class_name,
                e.name as exam_name, e.exam_type
                FROM grades g
                LEFT JOIN students st ON g.student_id = st.id
                LEFT JOIN subjects s ON g.subject_id = s.id
                LEFT JOIN classes c ON g.class_id = c.id
                LEFT JOIN exams e ON g.exam_id = e.id
                {$where}
                ORDER BY st.last_name, st.first_name, s.name";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $grades = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::success($grades, 'Grades retrieved successfully');
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('grades.view');
        
        // CRITICAL: Verify grade belongs to user's school and respects role boundaries
        $userSchoolId = $payload['school_id'];
        $userRole = $payload['role'];
        $userId = $payload['user_id'];
        
        $sql = "SELECT g.*, 
                CONCAT(st.first_name, ' ', st.last_name) as student_name,
                s.name as subject_name, c.name as class_name,
                e.name as exam_name, e.total_marks
                FROM grades g
                LEFT JOIN students st ON g.student_id = st.id
                LEFT JOIN subjects s ON g.subject_id = s.id
                LEFT JOIN classes c ON g.class_id = c.id
                LEFT JOIN exams e ON g.exam_id = e.id
                WHERE g.id = ? AND g.school_id = ?";
        
        $bindParams = [$id, $userSchoolId];
        
        // Apply role-based filtering
        if ($userRole === ROLE_STUDENT) {
            $sql .= " AND g.student_id = ?";
            $bindParams[] = $userId;
        } elseif ($userRole === ROLE_PARENT) {
            $sql .= " AND g.student_id IN (SELECT student_id FROM student_parents WHERE parent_id IN (SELECT id FROM parents WHERE user_id = ?))";
            $bindParams[] = $userId;
        }
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $grade = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$grade) {
            return $this->error('Grade not found or access denied', 404);
        }

        return ApiResponse::wrap($grade, 'grades');
    }

    public function store($data) {
        RBACMiddleware::requirePermission('grades.create');
        
        $required = ['student_id', 'subject_id', 'class_id', 'marks_obtained', 'school_id'];
        foreach ($required as $field) {
            if (!isset($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        $user = AuthMiddleware::authenticate();
        
        // Calculate grade letter and percentage if exam provided
        $percentage = $data['percentage'] ?? 0;
        $gradeLetter = $data['grade_letter'] ?? $this->calculateGrade($percentage);

        $sql = "INSERT INTO grades (school_id, student_id, exam_id, subject_id, class_id,
                marks_obtained, grade_letter, percentage, remarks, term, academic_year, grade_code, graded_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $data['school_id'],
            $data['student_id'],
            $data['exam_id'] ?? null,
            $data['subject_id'],
            $data['class_id'],
            $data['marks_obtained'],
            $gradeLetter,
            $percentage,
            $data['remarks'] ?? null,
            $data['term'] ?? 1,
            $data['academic_year'] ?? date('Y'),
            $this->generateCode(),
            $user['user_id']
        ]);

        $insertId = $this->db->lastInsertId();
        if ($insertId) {
            return $this->show($insertId);
        }

        return $this->error('Failed to create grade', 500);
    }

    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('grades.update');
        
        // CRITICAL: Fetch grade with school ID validation
        $stmt = $this->db->prepare("SELECT * FROM grades WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $grade = $stmt->fetch();
        
        if (!$grade) {
            return $this->error('Grade not found or access denied', 404);
        }

        // CRITICAL: If teacher, verify teacher owns this grade (taught the subject/class)
        if ($payload['role'] === ROLE_TEACHER) {
            $stmt = $this->db->prepare("
                SELECT id FROM teachers
                WHERE user_id = ? 
                AND id IN (SELECT teacher_id FROM teacher_subjects WHERE subject_id = ?)
                AND id IN (SELECT teacher_id FROM teacher_classes WHERE class_id = ?)
            ");
            $stmt->execute([$payload['user_id'], $grade['subject_id'], $grade['class_id']]);
            if (!$stmt->fetch()) {
                return $this->error('Cannot modify grades for subjects/classes you do not teach', 403);
            }
        }

        $fields = ['graded_by = ?', 'updated_at = NOW()'];
        $values = [$payload['user_id']];

        $allowedFields = ['marks_obtained', 'grade_letter', 'percentage', 'remarks'];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }

        $values[] = $id;

        $sql = "UPDATE grades SET " . implode(", ", $fields) . " WHERE id = ?";
        $stmt = $this->db->prepare($sql);

        if ($stmt->execute($values)) {
            return $this->show($id);
        }

        return $this->error('Failed to update grade', 500);
    }

    public function destroy($id) {
        $payload = RBACMiddleware::requirePermission('grades.delete');
        
        // CRITICAL: Verify grade exists and belongs to user's school
        $stmt = $this->db->prepare("SELECT * FROM grades WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $grade = $stmt->fetch();
        
        if (!$grade) {
            return $this->error('Grade not found or access denied', 404);
        }

        // CRITICAL: Only admin/principal can delete grades, or teacher who created it
        if ($payload['role'] === ROLE_TEACHER && $grade['graded_by'] !== $payload['user_id']) {
            return $this->error('Can only delete grades you created', 403);
        }

        // CRITICAL: Use soft delete (status = 'deleted') instead of hard delete
        $stmt = $this->db->prepare("UPDATE grades SET status = 'deleted', updated_at = NOW() WHERE id = ?");

        if ($stmt->execute([$id])) {
            return $this->success(null, 'Grade deleted successfully');
        }

        return $this->error('Failed to delete grade', 500);
    }

    public function getStudentReport($studentId, $params = []) {
        RBACMiddleware::requirePermission('grades.view');
        
        $term = isset($params['term']) ? (int)$params['term'] : null;
        $year = isset($params['year']) ? (int)$params['year'] : date('Y');

        $where = "WHERE g.student_id = ? AND g.academic_year = ?";
        $bindParams = [$studentId, $year];

        if ($term) {
            $where .= " AND g.term = ?";
            $bindParams[] = $term;
        }

        // Get student info
        $stmt = $this->db->prepare("SELECT s.*, c.name as class_name FROM students s LEFT JOIN classes c ON s.class_id = c.id WHERE s.id = ?");
        $stmt->execute([$studentId]);
        $student = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$student) {
            return $this->error('Student not found', 404);
        }

        // Get grades grouped by subject
        $sql = "SELECT g.*, s.name as subject_name, e.name as exam_name, e.exam_type, e.total_marks
                FROM grades g
                LEFT JOIN subjects s ON g.subject_id = s.id
                LEFT JOIN exams e ON g.exam_id = e.id
                {$where}
                ORDER BY s.name, e.date";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $grades = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        $totalPercentage = 0;
        $count = 0;

        foreach ($grades as $row) {
            $totalPercentage += $row['percentage'];
            $count++;
        }

        $averagePercentage = $count > 0 ? $totalPercentage / $count : 0;

        return ApiResponse::wrap(['student' => $student,
            'grades' => $grades,
            'summary' => [
                'total_subjects' => count(array_unique(array_column($grades, 'subject_id'))),
                'average_percentage' => round($averagePercentage, 2),
                'overall_grade' => $this->calculateGrade($averagePercentage)
            ]
        ], 'Student report generated successfully');
    }

    public function getClassReport($classId, $params = []) {
        RBACMiddleware::requirePermission('grades.view');
        
        $term = isset($params['term']) ? (int)$params['term'] : null;
        $year = isset($params['year']) ? (int)$params['year'] : date('Y');
        $subjectId = isset($params['subject_id']) ? (int)$params['subject_id'] : null;

        $where = "WHERE g.class_id = ? AND g.academic_year = ?";
        $bindParams = [$classId, $year];

        if ($term) {
            $where .= " AND g.term = ?";
            $bindParams[] = $term;
        }

        if ($subjectId) {
            $where .= " AND g.subject_id = ?";
            $bindParams[] = $subjectId;
        }

        $sql = "SELECT 
                st.id as student_id, 
                CONCAT(st.first_name, ' ', st.last_name) as student_name,
                AVG(g.percentage) as average_percentage,
                COUNT(g.id) as total_grades,
                MIN(g.percentage) as min_percentage,
                MAX(g.percentage) as max_percentage
                FROM grades g
                INNER JOIN students st ON g.student_id = st.id
                {$where}
                GROUP BY st.id
                ORDER BY average_percentage DESC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $results = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        $rankings = [];
        $rank = 0;
        foreach ($results as $row) {
            $rank++;
            $row['rank'] = $rank;
            $row['average_grade'] = $this->calculateGrade($row['average_percentage']);
            $rankings[] = $row;
        }

        return ApiResponse::wrap($rankings, 'grades');
    }

    private function calculateGrade($percentage) {
        if ($percentage >= 80) return 'A';
        if ($percentage >= 70) return 'B';
        if ($percentage >= 60) return 'C';
        if ($percentage >= 50) return 'D';
        if ($percentage >= 40) return 'E';
        return 'F';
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
