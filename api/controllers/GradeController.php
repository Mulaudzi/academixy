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
require_once __DIR__ . '/../services/ExamGradeWriter.php';
require_once __DIR__ . '/../services/CampusReadScope.php';
require_once __DIR__ . '/../services/DomainEventService.php';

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
        if (CampusReadScope::isFamily($payload)) {
            $where .= ' AND g.pending_review IS NULL';
            [$scope, $scopeBindings] = CampusReadScope::learner($payload, 'scope_student.id=g.student_id', true);
            $where .= " AND $scope";
            array_push($bindParams, ...$scopeBindings);
        } elseif ($userRole === ROLE_TEACHER) {
            [$scope, $scopeBindings] = CampusReadScope::teacherMarks($payload);
            $where .= " AND $scope";
            array_push($bindParams, ...$scopeBindings);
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
                LEFT JOIN students st ON g.student_id = st.id AND st.school_id=g.school_id
                LEFT JOIN subjects s ON g.subject_id = s.id AND s.school_id=g.school_id
                LEFT JOIN classes c ON g.class_id = c.id AND c.school_id=g.school_id
                LEFT JOIN exams e ON g.exam_id = e.id AND e.school_id=g.school_id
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
                LEFT JOIN students st ON g.student_id = st.id AND st.school_id=g.school_id
                LEFT JOIN subjects s ON g.subject_id = s.id AND s.school_id=g.school_id
                LEFT JOIN classes c ON g.class_id = c.id AND c.school_id=g.school_id
                LEFT JOIN exams e ON g.exam_id = e.id AND e.school_id=g.school_id
                WHERE g.id = ? AND g.school_id = ?";
        
        $bindParams = [$id, $userSchoolId];
        
        // Apply role-based filtering
        if (CampusReadScope::isFamily($payload)) {
            $sql .= ' AND g.pending_review IS NULL';
            [$scope, $scopeBindings] = CampusReadScope::learner($payload, 'scope_student.id=g.student_id', true);
            $sql .= " AND $scope";
            array_push($bindParams, ...$scopeBindings);
        }
        
        if ($userRole === ROLE_TEACHER) {
            [$scope, $scopeBindings] = CampusReadScope::teacherMarks($payload);
            $sql .= " AND $scope";
            array_push($bindParams, ...$scopeBindings);
        }
        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $grade = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$grade) {
            return $this->error('Access denied',403);
        }

        return ApiResponse::wrap($grade, 'grades');
    }

    public function store($data) {
        $actor=RBACMiddleware::requirePermission('grades.create');
        $writer=new ExamGradeWriter($this->db,$actor);
        return $writer->transaction(function()use($writer,$actor,$data){
            foreach(['student_id','subject_id','class_id','marks_obtained']as$key)if(!isset($data[$key]))throw new GradeWriteFailure("Field '{$key}' is required",400);
            ExamGradeWriter::remarks($data);
            if(isset($data['exam_id'])&&$data['exam_id']!==''){
                $exam=$writer->exam($data['exam_id']);$writer->context($data,$exam,true);
                ExamGradeWriter::score($data['marks_obtained'],$exam['total_marks']);
                if($writer->existing($exam,(int)$data['student_id']))throw new GradeWriteFailure('A grade already exists for this exam and student; update it instead',409);
                $id=$writer->persist($exam,$data,null);
            }else{
                $writer->context($data,null,true);
                [$score]=ExamGradeWriter::score($data['marks_obtained'],9999.99);
                $pct=$data['percentage']??0;
                if(!is_scalar($pct)||is_bool($pct)||!is_numeric($pct)||(float)$pct<0||(float)$pct>100||(float)$pct!=round((float)$pct,2))throw new GradeWriteFailure('Percentage must be between zero and 100 with at most two decimal places');
                $q=$this->db->prepare('INSERT INTO grades(school_id,student_id,subject_id,class_id,marks_obtained,percentage,grade_letter,remarks,term,academic_year,graded_by,grade_code,pending_review) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,MD5(UUID()))');
                $q->execute([$actor['school_id'],$data['student_id'],$data['subject_id'],$data['class_id'],$score,$pct,ExamGradeWriter::letter((float)$pct),$data['remarks']??null,$data['term']??1,$data['academic_year']??date('Y'),$actor['user_id'],$this->generateCode()]);$id=$this->db->lastInsertId();
                $this->event($actor,(int)$id,$data,'grade.created',"grade:{$id}:created");
            }
            return $this->show($id);
        });
    }

    public function update($id,$data) {
        $actor=RBACMiddleware::requirePermission('grades.update');$writer=new ExamGradeWriter($this->db,$actor);
        return $writer->transaction(function()use($writer,$actor,$id,$data){
            $q=$this->db->prepare('SELECT * FROM grades WHERE id=? AND school_id=?');$q->execute([$id,$actor['school_id']]);$row=$q->fetch(PDO::FETCH_ASSOC);
            if(!$row)throw new GradeWriteFailure('Access denied',403);
            if (isset($data['release'])) {
                if ($actor['role']!=='teacher') throw new GradeWriteFailure('A teacher must release this mark.',403);
                $writer->context($row,$row['exam_id']?$writer->exam($row['exam_id']):null,true);
                if (!is_string($data['release']) || !$row['pending_review'] || !hash_equals($row['pending_review'],$data['release']))
                    throw new GradeWriteFailure('Mark changed. Review the latest mark.',409);
                $publish=$this->db->prepare('UPDATE grades SET pending_review=NULL WHERE id=? AND school_id=? AND pending_review=?');
                $publish->execute([$id,$actor['school_id'],$data['release']]);
                if (!$publish->rowCount()) throw new GradeWriteFailure('Mark changed. Review the latest mark.',409);
                $this->event($actor,(int)$id,$row,'grade.released','grade:'.$id.':release:'.$data['release']);
                return ApiResponse::success(['released'=>true],'Mark released');
            }
            foreach(['school_id','student_id','subject_id','class_id','exam_id','term','academic_year']as$key)if(isset($data[$key])&&(string)$data[$key]!== (string)($row[$key]??''))throw new GradeWriteFailure('Grade identity fields cannot be changed');
            ExamGradeWriter::remarks($data);
            if(array_key_exists('marks_obtained',$data))ExamGradeWriter::score($data['marks_obtained'],9999.99);
            if($row['exam_id']!==null){
                $exam=$writer->exam($row['exam_id']);$writer->context($row,$exam,true);$current=$writer->existing($exam,(int)$row['student_id']);
                if(!$current||(int)$current['id']!==(int)$row['id'])throw new GradeWriteFailure('Grade changed while editing; reload',409);
                ExamGradeWriter::expect($data,$current);
                $mark=['student_id'=>$current['student_id'],'marks_obtained'=>$data['marks_obtained']??$current['marks_obtained']];if(array_key_exists('remarks',$data))$mark['remarks']=$data['remarks'];
                $writer->persist($exam,$mark,$current);
            }else{
                $writer->context($row,null,true);
                $q=$this->db->prepare('SELECT * FROM grades WHERE id=? AND school_id=? FOR UPDATE');$q->execute([$id,$actor['school_id']]);$current=$q->fetch(PDO::FETCH_ASSOC);if(!$current)throw new GradeWriteFailure('Grade not found',404);
                ExamGradeWriter::expect($data,$current);
                [$score]=ExamGradeWriter::score($data['marks_obtained']??$current['marks_obtained'],9999.99);$pct=$data['percentage']??$current['percentage']??0;
                if(!is_scalar($pct)||is_bool($pct)||!is_numeric($pct)||(float)$pct<0||(float)$pct>100||(float)$pct!=round((float)$pct,2))throw new GradeWriteFailure('Percentage must be between zero and 100 with at most two decimal places');
                $this->db->prepare('UPDATE grades SET pending_review=MD5(UUID()),marks_obtained=?,percentage=?,grade_letter=?,remarks=?,graded_by=?,updated_at=NOW() WHERE id=? AND school_id=?')->execute([$score,$pct,ExamGradeWriter::letter((float)$pct),array_key_exists('remarks',$data)?$data['remarks']:$current['remarks'],$actor['user_id'],$id,$actor['school_id']]);
                $this->event($actor,(int)$id,$current,'grade.updated',"grade:{$id}:updated:".bin2hex(random_bytes(8)));
            }
            return $this->show($id);
        });
    }

    public function destroy($id) {
        $actor=RBACMiddleware::requirePermission('grades.delete');$writer=new ExamGradeWriter($this->db,$actor);
        return $writer->transaction(function()use($id,$actor){
            $stmt=$this->db->prepare('SELECT * FROM grades WHERE id=? AND school_id=? FOR UPDATE');
            $stmt->execute([$id,$actor['school_id']]);$grade=$stmt->fetch(PDO::FETCH_ASSOC);
            if(!$grade)return $this->error('Access denied',403);
            if(($grade['status']??null)!=='deleted'){
                $this->db->prepare("UPDATE grades SET status='deleted',updated_at=NOW() WHERE id=? AND school_id=?")->execute([$id,$actor['school_id']]);
                $this->event($actor,(int)$id,$grade,'grade.archived',"grade:{$id}:archived");
            }
            return $this->success(null,'Grade archived successfully');
        });
    }

    private function event(array $actor,int $id,array $record,string $type,string $key):void {
        (new DomainEventService($this->db))->append(
            (int)$actor['school_id'],(int)$actor['user_id'],'grade',(string)$id,$type,
            ['grade_id'=>(string)$id,'exam_id'=>isset($record['exam_id'])?(string)$record['exam_id']:null,'student_id'=>(string)$record['student_id'],'class_id'=>(string)$record['class_id'],'subject_id'=>(string)$record['subject_id']],$key
        );
    }

    public function getStudentReport($studentId, $params = []) {
        $actor=RBACMiddleware::requirePermission('grades.view');
        
        $term = isset($params['term']) ? (int)$params['term'] : null;
        $year = isset($params['year']) ? (int)$params['year'] : date('Y');

        $where = "WHERE g.school_id = ? AND g.student_id = ? AND g.academic_year = ?";
        $bindParams = [$actor['school_id'],$studentId, $year];

        if ($term) {
            $where .= " AND g.term = ?";
            $bindParams[] = $term;
        }

        $studentFilter = 's.id=? AND s.school_id=?';
        $studentBindings = [$studentId,$actor['school_id']];
        if (CampusReadScope::isFamily($actor)) {
            [$scope, $scopeBindings] = CampusReadScope::learner($actor, 'scope_student.id=s.id', true);
            $studentFilter .= " AND $scope";
            array_push($studentBindings, ...$scopeBindings);
        }
        $stmt = $this->db->prepare("SELECT s.id,s.student_id,s.first_name,s.last_name,s.grade,c.name AS class_name
            FROM students s LEFT JOIN classes c ON c.id=s.class_id AND c.school_id=s.school_id WHERE $studentFilter");
        $stmt->execute($studentBindings);
        $student = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$student) {
            return $this->error('Student not found', 404);
        }

        if ($actor['role'] === ROLE_TEACHER) {
            [$scope, $scopeBindings] = CampusReadScope::teacherMarks($actor);
            $where .= " AND $scope";
            array_push($bindParams, ...$scopeBindings);
        }

        // Get grades grouped by subject
        $sql = "SELECT g.*, s.name as subject_name, e.name as exam_name, e.exam_type, e.total_marks
                FROM (SELECT * FROM grades WHERE pending_review IS NULL) g
                LEFT JOIN subjects s ON g.subject_id = s.id AND s.school_id=g.school_id
                LEFT JOIN exams e ON g.exam_id = e.id AND e.school_id=g.school_id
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
        $actor=RBACMiddleware::requirePermission('grades.view');
        
        $term = isset($params['term']) ? (int)$params['term'] : null;
        $year = isset($params['year']) ? (int)$params['year'] : date('Y');
        $subjectId = isset($params['subject_id']) ? (int)$params['subject_id'] : null;

        if(in_array($actor['role'],['student','parent'],true))return $this->error('Class rankings are restricted to assigned staff',403);
        $where = "WHERE g.school_id = ? AND g.class_id = ? AND g.academic_year = ?";
        $bindParams = [$actor['school_id'],$classId, $year];
        if ($actor['role'] === ROLE_TEACHER) {
            [$scope, $scopeBindings] = CampusReadScope::teacherMarks($actor);
            $where .= " AND $scope";
            array_push($bindParams, ...$scopeBindings);
        }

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
                FROM (SELECT * FROM grades WHERE pending_review IS NULL) g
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
