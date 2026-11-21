<?php
/**
 * Exam Controller - PDO version
 * Handles exam scheduling, marks entry, and results
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/ExamGradeWriter.php';

class ExamController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('exams.view');
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $classId = isset($params['class_id']) ? (int)$params['class_id'] : null;
        $subjectId = isset($params['subject_id']) ? (int)$params['subject_id'] : null;
        
        // CRITICAL: Always enforce school_id
        $schoolId = $payload['school_id'];

        $where = "WHERE e.school_id = ?";
        $bindParams = [$schoolId];

        if ($classId) {
            $where .= " AND e.class_id = ?";
            $bindParams[] = $classId;
        }

        if ($subjectId) {
            $where .= " AND e.subject_id = ?";
            $bindParams[] = $subjectId;
        }

        $countSql = "SELECT COUNT(*) as total FROM exams e {$where}";
        $countStmt = $this->db->prepare($countSql);
        $countStmt->execute($bindParams);
        $total = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];

        $sql = "SELECT e.*, 
                s.name as subject_name, c.name as class_name,
                (SELECT COUNT(*) FROM grades g WHERE g.exam_id = e.id) as results_count
                FROM exams e
                LEFT JOIN subjects s ON e.subject_id = s.id
                LEFT JOIN classes c ON e.class_id = c.id
                {$where}
                ORDER BY e.date DESC
                LIMIT {$limit} OFFSET {$offset}";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $exams = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::wrap(['exams' => $exams,
            'pagination' => [
                'total' => $total,
                'page' => $page,
                'limit' => $limit,
                'pages' => ceil($total / $limit)
            ]
        ], 'Exams retrieved successfully');
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('exams.view');
        
        $sql = "SELECT e.*, s.name as subject_name, c.name as class_name
                FROM exams e
                LEFT JOIN subjects s ON e.subject_id = s.id
                LEFT JOIN classes c ON e.class_id = c.id
                WHERE e.id = ? AND e.school_id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id, $payload['school_id']]);
        $exam = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$exam) {
            return $this->error('Exam not found', 404);
        }

        // A family can read only its own child's results, even within the same class.
        $where='g.exam_id = ? AND g.school_id = ? AND st.school_id = ?';
        $values=[$id,$payload['school_id'],$payload['school_id']];
        if($payload['role']==='student'){$where.=' AND st.user_id = ?';$values[]=$payload['user_id'];}
        elseif($payload['role']==='parent'){$where.=' AND st.id IN (SELECT sp.student_id FROM student_parents sp JOIN parents p ON p.id=sp.parent_id WHERE p.user_id=?)';$values[]=$payload['user_id'];}
        $sql = "SELECT g.*, CONCAT(st.first_name, ' ', st.last_name) as student_name, st.student_id as student_code
                FROM grades g INNER JOIN students st ON g.student_id = st.id
                WHERE {$where} ORDER BY st.last_name, st.first_name";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($values);
        $exam['results'] = $stmt->fetchAll(PDO::FETCH_ASSOC);
        $exam['marks_context']=ExamGradeWriter::examContext($exam);

        return ApiResponse::wrap($exam, 'exams');
    }

    public function store($data) {
        RBACMiddleware::requirePermission('exams.create');
        
        $required = ['name', 'exam_type', 'subject_id', 'class_id', 'date', 'total_marks', 'school_id'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        $user = AuthMiddleware::authenticate();

        $sql = "INSERT INTO exams (school_id, name, exam_type, subject_id, class_id, date, 
                start_time, end_time, total_marks, passing_marks, term, academic_year, 
                exam_code, instructions, status, created_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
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
            $this->generateCode(),
            $data['instructions'] ?? null,
            $data['status'] ?? 'scheduled',
            $user['user_id']
        ]);

        $insertId = $this->db->lastInsertId();
        if ($insertId) {
            return $this->show($insertId);
        }

        return $this->error('Failed to create exam', 500);
    }

    public function update($id, $data) {
        $actor=RBACMiddleware::requirePermission('exams.update');
        return (new ExamGradeWriter($this->db,$actor))->transaction(function()use($id,$data,$actor){
        
        $stmt = $this->db->prepare("SELECT * FROM exams WHERE id = ? AND school_id = ? FOR UPDATE");
        $stmt->execute([$id,$actor['school_id']]);
        $current=$stmt->fetch(PDO::FETCH_ASSOC);
        if (!$current) {
            return $this->error('Exam not found', 404);
        }

        $q=$this->db->prepare('SELECT id FROM grades WHERE exam_id=? LIMIT 1');$q->execute([$id]);$recorded=(bool)$q->fetchColumn();
        foreach(['school_id','class_id','subject_id','academic_year','term','total_marks']as$key){
            if(array_key_exists($key,$data)&&(string)$data[$key] !== (string)$current[$key]){
                $same=is_numeric($data[$key])&&is_numeric($current[$key])&&(float)$data[$key]===(float)$current[$key];
                if(!$same&&$recorded)throw new GradeWriteFailure('Recorded results require unchanged exam context',409);
                if(!$same&&!in_array($key,['term','total_marks'],true))throw new GradeWriteFailure('Exam identity fields cannot be changed');
            }
        }
        $fields = [];
        $values = [];

        $allowedFields = [
            'name', 'exam_type', 'date', 'start_time', 'end_time',
            'total_marks', 'passing_marks', 'term', 'instructions', 'status'
        ];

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

        $sql = "UPDATE exams SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);

        if ($stmt->execute($values)) {
            return $this->show($id);
        }

        return $this->error('Failed to update exam', 500);
        });
    }

    public function destroy($id) {
        RBACMiddleware::requirePermission('exams.delete');
        
        $stmt = $this->db->prepare("DELETE FROM exams WHERE id = ?");

        if ($stmt->execute([$id])) {
            return $this->success(null, 'Exam deleted successfully');
        }

        return $this->error('Failed to delete exam', 500);
    }

    public function enterMarks($examId, $data) {
        RBACMiddleware::requirePermission('grades.create');
        return (new ExamGradeWriter($this->db,AuthMiddleware::authenticate()))->batch($examId,$data);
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
