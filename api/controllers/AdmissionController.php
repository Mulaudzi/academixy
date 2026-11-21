<?php
/**
 * Admission Controller - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';
require_once __DIR__ . '/../services/ContactSyncService.php';

class AdmissionController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    public function index($params = []) {
        $actor=RBACMiddleware::requirePermission('admissions.view');
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $status = isset($params['status']) ? trim($params['status']) : '';
        $where = "WHERE school_id = ?";
        $bindParams = [$actor['school_id']];

        if ($status) {
            $where .= " AND status = ?";
            $bindParams[] = $status;
        }

        $countSql = "SELECT COUNT(*) as total FROM admissions {$where}";
        $countStmt = $this->db->prepare($countSql);
        $countStmt->execute($bindParams);
        $total = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];

        $sql = "SELECT * FROM admissions {$where} ORDER BY created_at DESC LIMIT {$limit} OFFSET {$offset}";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $results = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        $admissions = [];
        foreach ($results as $row) {
            $row['documents'] = json_decode($row['documents'], true);
            $admissions[] = $row;
        }

        return ApiResponse::wrap(['admissions' => $admissions,
            'pagination' => ['total' => $total, 'page' => $page, 'limit' => $limit, 'pages' => ceil($total / $limit)]
        ]);
    }

    public function show($id) {
        $actor=RBACMiddleware::requirePermission('admissions.view');
        $sql = "SELECT a.*, CONCAT(u.first_name, ' ', u.last_name) as decision_by_name
                FROM admissions a
                LEFT JOIN users u ON a.decision_by = u.id
                WHERE a.id = ? AND a.school_id=?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id,$actor['school_id']]);
        $admission = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$admission) {
            return $this->error('Application not found', 404);
        }

        $admission['documents'] = json_decode($admission['documents'], true);
        return ApiResponse::wrap($admission, 'admissions');
    }

    public function store($data) {
        $actor=RBACMiddleware::requirePermission('admissions.create');
        foreach(['first_name','last_name','grade_applying','parent_name','parent_phone']as$field)if(!is_string($data[$field]??null)||trim($data[$field])==='')return $this->error("Field '{$field}' is required",422);
        $dateOfBirth = $data['date_of_birth'] ?? null;
        if ($dateOfBirth === '') $dateOfBirth = null;
        if ($dateOfBirth !== null && !$this->validDateOfBirth($dateOfBirth)) return $this->error('Date of birth must be a valid date and cannot be in the future', 422);
        $applicationNumber = 'APP' . date('Y') . str_pad(rand(1, 99999), 5, '0', STR_PAD_LEFT);
        $admissionCode = $this->generateCode();

        $this->db->beginTransaction();
        try{
        $sql = "INSERT INTO admissions (school_id, application_number, first_name, last_name, date_of_birth, gender, grade_applying, academic_year, parent_name, parent_email, parent_phone, address, previous_school, documents, admission_code, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')";
        
        $stmt = $this->db->prepare($sql);
        $documents = json_encode($data['documents'] ?? []);
        $stmt->execute([
            $actor['school_id'],
            $applicationNumber,
            $data['first_name'],
            $data['last_name'],
            $dateOfBirth,
            $data['gender'] ?? null,
            $data['grade_applying'],
            $data['academic_year'] ?? date('Y'),
            $data['parent_name'],
            $data['parent_email'] ?? null,
            $data['parent_phone'],
            $data['address'] ?? null,
            $data['previous_school'] ?? null,
            $documents,
            $admissionCode
        ]);

        $insertId = $this->db->lastInsertId();
        if(!$insertId)return $this->error('Failed to submit application',500);
        (new DomainEventService($this->db))->append(
            (int)$actor['school_id'],(int)$actor['user_id'],'admission',(string)$insertId,'admission.created',
            ['admission_id'=>(string)$insertId,'status'=>'pending'],"admission:{$insertId}:created"
        );
        $this->db->commit();return $this->show($insertId);
        }finally{if($this->db->inTransaction())$this->db->rollBack();}
    }

    public function updateStatus($id, $data) {
        $actor=RBACMiddleware::requirePermission('admissions.update');
        $statuses=['pending','under_review','interview_scheduled','accepted','rejected','waitlisted'];
        if (!isset($data['status']) || !in_array($data['status'],$statuses,true)) return $this->error('Invalid status',400);
        $schoolId=(int)$actor['school_id'];
        $ownsTransaction=!$this->db->inTransaction();
        try {
            if($ownsTransaction)$this->db->beginTransaction();
            $this->lockEnrollmentSchool($schoolId);
            // Serialize review with enrollment; a completed enrollment is terminal.
            $stmt=$this->db->prepare('SELECT status FROM admissions WHERE id=? AND school_id=? FOR UPDATE');
            $stmt->execute([$id,$schoolId]);$application=$stmt->fetch(PDO::FETCH_ASSOC);
            if(!$application)return $this->error('Application not found or does not belong to your school',403);
            if($application['status']==='enrolled')return $this->error('An enrolled application cannot be reopened',409);
            $note=date('Y-m-d H:i')." - Status changed to: ".$data['status'].(!empty($data['notes'])?" - ".$data['notes']:'');
            $stmt=$this->db->prepare("UPDATE admissions SET status=?,decision_date=CURDATE(),decision_by=?,notes=CONCAT(IFNULL(notes,''),'\\n',?),updated_at=NOW() WHERE id=? AND school_id=?");
            if(!$stmt->execute([$data['status'],$actor['user_id'],$note,$id,$schoolId]))return $this->error('Failed to update status',500);
            $this->logAudit('admission.status_changed','admissions',$id,$actor['user_id'],$schoolId);
            (new DomainEventService($this->db))->append(
                $schoolId,(int)$actor['user_id'],'admission',(string)$id,'admission.status_changed',
                ['admission_id'=>(string)$id,'previous_status'=>(string)$application['status'],'status'=>(string)$data['status']],
                "admission:{$id}:status:".bin2hex(random_bytes(8))
            );
            if($ownsTransaction)$this->db->commit();
            return $this->show($id);
        } finally {
            if($ownsTransaction&&$this->db->inTransaction())$this->db->rollBack();
        }
    }

    public function destroy($id, $schoolId = null) {
        $actor=RBACMiddleware::requirePermission('admissions.delete');$schoolId=(int)$actor['school_id'];
        $this->db->beginTransaction();
        try{
            $stmt=$this->db->prepare('SELECT id,status FROM admissions WHERE id=? AND school_id=? FOR UPDATE');$stmt->execute([$id,$schoolId]);$admission=$stmt->fetch(PDO::FETCH_ASSOC);
            if(!$admission)return $this->error('Application not found',404);
            if($admission['status']==='enrolled')return $this->error('An enrolled application cannot be deleted',409);
            (new DomainEventService($this->db))->append($schoolId,(int)$actor['user_id'],'admission',(string)$id,'admission.deleted',['admission_id'=>(string)$id],"admission:{$id}:deleted");
            $this->db->prepare('DELETE FROM admissions WHERE id=? AND school_id=?')->execute([$id,$schoolId]);
            $this->db->commit();return $this->success(null,'Admission deleted successfully');
        }finally{if($this->db->inTransaction())$this->db->rollBack();}
    }

    public function scheduleInterview($id, $data) {
        $actor=RBACMiddleware::requirePermission('admissions.update');$schoolId=(int)$actor['school_id'];
        $date=DateTimeImmutable::createFromFormat('!Y-m-d',(string)($data['interview_date']??''));if(!$date||$date->format('Y-m-d')!==($data['interview_date']??''))return $this->error('Invalid interview date',422);

        $sql = "UPDATE admissions SET interview_date = ?, status = 'interview_scheduled', updated_at = NOW() WHERE id = ? AND school_id = ?";
        $this->db->beginTransaction();
        try{$lock=$this->db->prepare('SELECT id FROM admissions WHERE id=? AND school_id=? FOR UPDATE');$lock->execute([$id,$schoolId]);if(!$lock->fetchColumn())return $this->error('Application not found',404);
        $stmt = $this->db->prepare($sql);
        if($stmt->execute([$data['interview_date'],$id,$schoolId])&&$stmt->rowCount()){
            (new DomainEventService($this->db))->append($schoolId,(int)$actor['user_id'],'admission',(string)$id,'admission.interview_scheduled',['admission_id'=>(string)$id,'interview_date'=>$data['interview_date']],"admission:{$id}:interview:".bin2hex(random_bytes(8)));
            $this->db->commit();return $this->show($id);
        }
        return $this->error('Failed to schedule interview', 500);
        }finally{if($this->db->inTransaction())$this->db->rollBack();}
    }

    public function enroll($id, $schoolId = null) {
        $actor=RBACMiddleware::requirePermission('admissions.enroll');$schoolId=(int)$actor['school_id'];
        $stmt=$this->db->prepare("SELECT * FROM admissions WHERE id=? AND status='accepted' AND school_id=?");$stmt->execute([$id,$schoolId]);
        
        $admission = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$admission) {
            return $this->error('Application not found or not accepted', 404);
        }

        // VALIDATION: Check enrollment prerequisites
        $validation = $this->validateEnrollmentPrerequisites($admission);
        if (!$validation['valid']) {
            return $this->error('Enrollment prerequisite failed: ' . $validation['reason'], 400);
        }

        $this->db->beginTransaction();

        try {
            $this->lockEnrollmentSchool((int)$admission['school_id']);
            $lock=$this->db->prepare("SELECT * FROM admissions WHERE id=? AND school_id=? AND status='accepted' FOR UPDATE");$lock->execute([$id,$admission['school_id']]);$admission=$lock->fetch();
            if(!$admission)throw new DomainException('Application is no longer available for enrollment');
            $validation=$this->validateEnrollmentPrerequisites($admission);if(!$validation['valid'])throw new DomainException($validation['reason']);
            // Create student with standardized 13-character code
            $studentCode = $this->generateCode();
            
            $sql = "INSERT INTO students (student_id, student_code, school_id, first_name, last_name, date_of_birth, gender, grade, address, previous_school, admission_date, status)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), 'active')";
            
            $stmt = $this->db->prepare($sql);
            $stmt->execute([
                'STU'.date('Y').strtoupper(substr(bin2hex(random_bytes(5)),0,10)),
                $studentCode,
                $admission['school_id'],
                $admission['first_name'],
                $admission['last_name'],
                $admission['date_of_birth'],
                $admission['gender'],
                $admission['grade_applying'],
                $admission['address'],
                $admission['previous_school']
            ]);
            $newStudentId = (int)$this->db->lastInsertId();
            (new ContactSyncService($this->db))->sync(
                (int)$admission['school_id'],
                (int)$actor['user_id'],
                'student',
                $newStudentId,
                null,
                ['first_name'=>$admission['first_name'],'last_name'=>$admission['last_name']]
            );

            // Update admission status
            $stmt = $this->db->prepare("UPDATE admissions SET status = 'enrolled', updated_at = NOW() WHERE id = ?");
            $stmt->execute([$id]);

            $this->logAudit('admission.enrolled', 'admissions', $id, $actor['user_id'], (int)$admission['school_id']);
            (new DomainEventService($this->db))->append(
                (int)$admission['school_id'],(int)$actor['user_id'],'student',(string)$newStudentId,'student.created',
                ['student_id'=>(string)$newStudentId,'source'=>'admission','admission_id'=>(string)$id],"student:{$newStudentId}:created"
            );
            (new DomainEventService($this->db))->append(
                (int)$admission['school_id'],(int)$actor['user_id'],'admission',(string)$id,'admission.enrolled',
                ['admission_id'=>(string)$id,'student_id'=>(string)$newStudentId,'student_code'=>$studentCode],
                "admission:{$id}:enrolled"
            );
            $this->db->commit();

            return ApiResponse::wrap(['student_id' => $newStudentId], 'Student enrolled successfully');

        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            error_log('Enrollment failed: '.$e->getMessage());
            if ($e instanceof PDOException && in_array((int)($e->errorInfo[1] ?? 0), [1205,1213], true)) return $this->error('Enrollment is busy or changed; reload before retrying', 409);
            return $this->error($e instanceof DomainException?$e->getMessage():'Enrollment failed', $e instanceof DomainException?422:500);
        }
    }

    public function getStats($schoolId) {
        $actor=RBACMiddleware::requirePermission('admissions.view');$schoolId=(int)$actor['school_id'];
        $sql = "SELECT 
                COUNT(*) as total,
                COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
                COUNT(CASE WHEN status = 'under_review' THEN 1 END) as under_review,
                COUNT(CASE WHEN status = 'interview_scheduled' THEN 1 END) as interviews,
                COUNT(CASE WHEN status = 'accepted' THEN 1 END) as accepted,
                COUNT(CASE WHEN status = 'rejected' THEN 1 END) as rejected,
                COUNT(CASE WHEN status = 'enrolled' THEN 1 END) as enrolled
                FROM admissions WHERE school_id = ? AND academic_year = ?";
        
        $stmt = $this->db->prepare($sql);
        $year = date('Y');
        $stmt->execute([$schoolId, $year]);
        $stats = $stmt->fetch(PDO::FETCH_ASSOC);

        return ApiResponse::wrap($stats, 'admissions');
    }

    private function validateEnrollmentPrerequisites($admission) {
        // Check if student already exists (duplicate prevention)
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM students WHERE first_name = ? AND last_name = ? AND date_of_birth = ? AND school_id = ?");
        $stmt->execute([$admission['first_name'], $admission['last_name'], $admission['date_of_birth'], $admission['school_id']]);
        if ($stmt->fetch()['count'] > 0) {
            return ['valid' => false, 'reason' => 'Student already enrolled'];
        }

        // Check grade availability and capacity
        $stmt = $this->db->prepare("
            SELECT COUNT(*) as enrolled_count, 
                   (SELECT SUM(capacity) FROM classes WHERE REPLACE(grade,'Grade ','') = REPLACE(?,'Grade ','') AND school_id = ? AND status='active') as capacity
            FROM students 
            WHERE grade = ? AND school_id = ?
        ");
        $stmt->execute([$admission['grade_applying'], $admission['school_id'], $admission['grade_applying'], $admission['school_id']]);
        $gradeInfo = $stmt->fetch();

        if ($gradeInfo['capacity'] && $gradeInfo['enrolled_count'] >= $gradeInfo['capacity']) {
            return ['valid' => false, 'reason' => 'Grade capacity reached'];
        }

        // Check age appropriateness for grade
        if(empty($admission['date_of_birth']))return ['valid'=>false,'reason'=>'Date of birth is required'];
        if(!$this->validDateOfBirth($admission['date_of_birth']))return ['valid'=>false,'reason'=>'Date of birth is invalid or in the future'];
        $dateOfBirth = new DateTime($admission['date_of_birth']);
        $today = new DateTime();
        $age = $today->diff($dateOfBirth)->y;

        $gradeAges = ['K' => 5, 'Grade 1' => 6, 'Grade 2' => 7, 'Grade 3' => 8, 'Grade 4' => 9, 'Grade 5' => 10, 'Grade 6' => 11, 'Grade 7' => 12];
        $expectedAge = $gradeAges[$admission['grade_applying']] ?? null;

        if ($expectedAge && abs($age - $expectedAge) > 2) {
            return ['valid' => false, 'reason' => 'Student age does not match grade requirements'];
        }

        // If all checks pass
        return ['valid' => true];
    }

    private function lockEnrollmentSchool($schoolId) {
        // Existing exact duplicate/capacity rules must serialize across different
        // applications. Review uses this same school-before-admission lock order.
        $stmt = $this->db->prepare('SELECT id FROM schools WHERE id=? FOR UPDATE');
        $stmt->execute([$schoolId]);
        if (!$stmt->fetchColumn()) throw new DomainException('School is no longer available');
    }

    private function validDateOfBirth($value) {
        if (!is_string($value) || preg_match('/\A([0-9]{4})-([0-9]{2})-([0-9]{2})\z/', $value, $parts) !== 1) return false;
        return checkdate((int)$parts[2], (int)$parts[3], (int)$parts[1]) && $value <= date('Y-m-d');
    }

    private function logAudit($action, $entityType, $entityId, $userId, $schoolId) {
        // Generate unique identifier (13 characters: alphanumeric)
        $logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
        
        $stmt = $this->db->prepare("INSERT INTO audit_logs (school_id, log_code, user_id, action, entity_type, entity_id, ip_address) VALUES (?, ?, ?, ?, ?, ?, ?)");
        $ip = $_SERVER['REMOTE_ADDR'] ?? null;
        $stmt->execute([$schoolId, $logCode, $userId, $action, $entityType, $entityId, $ip]);
    }

    private function generateCode() {
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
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
