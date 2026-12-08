<?php
require_once __DIR__.'/../services/SchoolGovernance.php';
/**
 * Attendance Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';

class AttendanceController {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('attendance.view');

        $page = max(1, intval($params['page'] ?? 1));
        $limit = min(MAX_PAGE_SIZE, max(1, intval($params['limit'] ?? DEFAULT_PAGE_SIZE)));
        $offset = ($page - 1) * $limit;
        $date = $params['date'] ?? date('Y-m-d');
        $classId = $params['class_id'] ?? '';
        $studentId = $params['student_id'] ?? '';
        $status = $params['status'] ?? '';
        $schoolId = $payload['school_id'];

        $where = ["a.school_id = ?"];
        $bindings = [$schoolId];

        if (!empty($date)) {
            $where[] = "a.date = ?";
            $bindings[] = $date;
        }

        if (!empty($classId)) {
            $where[] = "s.class_id = ?";
            $bindings[] = $classId;
        }

        if (!empty($studentId)) {
            $where[] = "a.student_id = ?";
            $bindings[] = $studentId;
        }

        if (!empty($status)) {
            $where[] = "a.status = ?";
            $bindings[] = $status;
        }

        // Teacher can only see their classes
        if ($payload['role'] === ROLE_TEACHER) {
            $where[] = "s.class_id IN (SELECT class_id FROM teacher_classes WHERE teacher_id IN (SELECT id FROM teachers WHERE user_id = ?))";
            $bindings[] = $payload['user_id'];
        }

        // Parent can only see their children
        if ($payload['role'] === ROLE_PARENT) {
            $where[] = "s.id IN (SELECT student_id FROM student_parents WHERE parent_id IN (SELECT id FROM parents WHERE user_id = ?))";
            $bindings[] = $payload['user_id'];
        }

        $whereClause = implode(' AND ', $where);

        // Get total count
        $countStmt = $this->db->prepare("
            SELECT COUNT(*) as total 
            FROM attendance a
            JOIN students s ON a.student_id = s.id
            WHERE {$whereClause}
        ");
        $countStmt->execute($bindings);
        $total = $countStmt->fetch()['total'];

        // Get attendance records
        $stmt = $this->db->prepare("
            SELECT a.*, 
                   s.first_name, s.last_name, s.student_id as student_code,
                   c.name as class_name, c.grade,
                   CONCAT(t.first_name, ' ', t.last_name) as marked_by_name
            FROM attendance a
            JOIN students s ON a.student_id = s.id
            LEFT JOIN classes c ON s.class_id = c.id
            LEFT JOIN users u ON a.marked_by = u.id
            LEFT JOIN teachers t ON t.user_id = u.id
            WHERE {$whereClause}
            ORDER BY a.date DESC, s.last_name, s.first_name
            LIMIT {$limit} OFFSET {$offset}
        ");
        $stmt->execute($bindings);
        $attendance = $stmt->fetchAll();

        return ApiResponse::success($attendance, 'Attendance records retrieved successfully', [
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'pages' => ceil($total / $limit)
        ]);
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('attendance.view');
        $where='a.id = ? AND a.school_id = ?';$values=[$id,$payload['school_id']];
        if($payload['role']===ROLE_STUDENT){$where.=' AND s.user_id = ?';$values[]=$payload['user_id'];}
        elseif($payload['role']===ROLE_PARENT){$where.=' AND s.id IN (SELECT sp.student_id FROM student_parents sp JOIN parents p ON p.id=sp.parent_id WHERE p.user_id=?)';$values[]=$payload['user_id'];}
        elseif($payload['role']===ROLE_TEACHER){$where.=' AND s.class_id IN (SELECT tc.class_id FROM teacher_classes tc JOIN teachers t ON t.id=tc.teacher_id WHERE t.user_id=?)';$values[]=$payload['user_id'];}

        $stmt = $this->db->prepare("
            SELECT a.*, 
                   s.first_name, s.last_name, s.student_id as student_code,
                   c.name as class_name
            FROM attendance a
            JOIN students s ON a.student_id = s.id
            LEFT JOIN classes c ON s.class_id = c.id
            WHERE {$where}
        ");
        $stmt->execute($values);
        $record = $stmt->fetch();

        if (!$record) {
            return $this->error('Attendance record not found', 404);
        }

        return ApiResponse::wrap($record, 'attendance');
    }

    public function store($data) {
        $payload = RBACMiddleware::requirePermission('attendance.create');

        $required = ['student_id', 'date', 'status'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("$field is required", 400);
            }
        }

        // Validate status
        $validStatuses = ['present', 'absent', 'late', 'excused'];
        if (!in_array($data['status'], $validStatuses)) {
            return $this->error('Invalid status', 400);
        }
        $parsed=DateTimeImmutable::createFromFormat('!Y-m-d',(string)$data['date']);
        if(!$parsed||$parsed->format('Y-m-d')!==(string)$data['date'])return $this->error('Invalid attendance date',422);

        if (!$this->db->inTransaction()) throw new RuntimeException('Attendance insert requires a transaction');
        $student=$this->studentForWrite((int)$data['student_id'],$payload);
        if(!$student)return $this->error('Student not found or class access denied',404);
        // Check if record already exists
        $stmt = $this->db->prepare("
            SELECT id FROM attendance 
            WHERE student_id = ? AND date = ? AND school_id = ? FOR UPDATE
        ");
        $stmt->execute([$data['student_id'], $data['date'], $payload['school_id']]);
        if ($stmt->fetch()) {
            return $this->error('Attendance already marked for this student on this date', 409);
        }

        $stmt = $this->db->prepare("
            INSERT INTO attendance (
                student_id, school_id, class_id, date, status, period,
                remarks, attendance_code, marked_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
        ");
        $stmt->execute([
            $data['student_id'],
            $payload['school_id'],
            $student['class_id'],
            $data['date'],
            $data['status'],
            $data['period'] ?? 'full_day',
            $data['remarks'] ?? null,
            $this->generateCode(),
            $payload['user_id']
        ]);

        $id = $this->db->lastInsertId();
        $this->event($payload,(int)$id,'attendance.created');

        // Send notification for absence
        if ($data['status'] === 'absent') {
            $this->sendAbsenceNotification($data['student_id'], $data['date']);
        }

        return ApiResponse::wrap(['id' => $id], 'Attendance marked successfully', 201);
    }

    public function bulkStore($data) {
        $payload = RBACMiddleware::requirePermission('attendance.create');

        $records=$data['attendance']??null;
        if(!is_array($records)||!$records||count($records)>1000)return $this->error('Attendance must contain between one and 1000 records',400);
        $date=(string)($data['date']??date('Y-m-d'));$parsed=DateTimeImmutable::createFromFormat('!Y-m-d',$date);
        if(!$parsed||$parsed->format('Y-m-d')!==$date)return $this->error('Invalid attendance date',422);
        $classId=isset($data['class_id'])&&$data['class_id']!==''?(int)$data['class_id']:null;
        $validStatuses=['present','absent','late','excused'];$prepared=[];$seen=[];
        foreach($records as$record){
            if(!is_array($record)||empty($record['student_id'])||!ctype_digit((string)$record['student_id'])||!in_array($record['status']??null,$validStatuses,true))return $this->error('Every attendance row requires a valid student and status',422);
            $studentId=(int)$record['student_id'];if(isset($seen[$studentId]))return $this->error('A student may appear only once in a bulk attendance request',422);$seen[$studentId]=true;
            if(isset($record['remarks'])&&$record['remarks']!==null&&(!is_string($record['remarks'])||strlen($record['remarks'])>65535))return $this->error('Attendance remarks must be text of at most 65535 bytes',422);
            $prepared[]=['student_id'=>$studentId,'status'=>$record['status'],'remarks'=>$record['remarks']??null];
        }
        usort($prepared,fn($a,$b)=>$a['student_id']<=>$b['student_id']);
        $owns=!$this->db->inTransaction();
        try{
            if($owns)$this->db->beginTransaction();
            foreach($prepared as&$record){$student=$this->studentForWrite($record['student_id'],$payload,$classId);if(!$student)throw new DomainException('A student is outside the selected school or class');$record['class_id']=(int)$student['class_id'];}unset($record);
            foreach($prepared as$record){
                $stmt=$this->db->prepare('SELECT id FROM attendance WHERE student_id=? AND date=? AND school_id=? FOR UPDATE');$stmt->execute([$record['student_id'],$date,$payload['school_id']]);$id=$stmt->fetchColumn();
                if($id){
                    $this->db->prepare('UPDATE attendance SET status=?,remarks=?,marked_by=?,updated_at=NOW() WHERE id=? AND school_id=?')->execute([$record['status'],$record['remarks'],$payload['user_id'],$id,$payload['school_id']]);
                    $this->event($payload,(int)$id,'attendance.updated');
                }else{
                    $this->db->prepare("INSERT INTO attendance(student_id,school_id,class_id,date,status,period,remarks,marked_by,created_at) VALUES(?,?,?,?,?,'full_day',?,?,NOW())")->execute([$record['student_id'],$payload['school_id'],$record['class_id'],$date,$record['status'],$record['remarks'],$payload['user_id']]);
                    $id=$this->db->lastInsertId();$this->event($payload,(int)$id,'attendance.created');
                }
                if($record['status']==='absent')$this->sendAbsenceNotification($record['student_id'],$date);
            }
            $marked=count($prepared);$this->logAudit($payload['user_id'],'attendance_bulk',"Marked attendance for {$marked} students on {$date}");
            if($owns)$this->db->commit();
            return ApiResponse::wrap(['marked'=>$marked,'errors'=>[]],"Attendance marked for {$marked} students");
        }catch(Throwable $error){
            if($owns&&$this->db->inTransaction())$this->db->rollBack();
            if($error instanceof DomainException)return $this->error($error->getMessage(),422);
            throw $error;
        }finally{if($owns&&$this->db->inTransaction())$this->db->rollBack();}
    }

    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('attendance.update');
        if (isset($data['status']) && !in_array($data['status'],['present','absent','late','excused'],true)) return $this->error('Invalid status',400);

        $stmt = $this->db->prepare("SELECT a.* FROM attendance a JOIN students s ON s.id=a.student_id WHERE a.id=? AND a.school_id=? AND (?<>'teacher' OR s.class_id IN (SELECT tc.class_id FROM teacher_classes tc JOIN teachers t ON t.id=tc.teacher_id WHERE t.user_id=?)) FOR UPDATE");
        $stmt->execute([$id,$payload['school_id'],$payload['role'],$payload['user_id']]);
        $record = $stmt->fetch();

        if (!$record) {
            return $this->error('Attendance record not found', 404);
        }

        $fields = [];
        $values = [];
        $updatable = ['status', 'remarks'];

        foreach ($updatable as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }

        if (empty($fields)) {
            return $this->error('No fields to update', 400);
        }

        $fields[] = "updated_at = NOW()";
        $values[] = $id;

        $values[]=$payload['school_id'];
        $stmt = $this->db->prepare("UPDATE attendance SET " . implode(', ', $fields) . " WHERE id = ? AND school_id=?");
        $stmt->execute($values);$this->event($payload,(int)$id,'attendance.updated');

        return $this->success(null, 'Attendance updated successfully');
    }

    public function destroy($id) {
        $payload = RBACMiddleware::requireSchoolPermission('attendance.delete',true);
        $this->db->beginTransaction();
        try {
            return $this->deleteWithApproval($id,$payload);
        } catch (DomainException $error) {
            $this->db->rollBack();
            return $this->error($error->getMessage(),$error->getCode());
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $error;
        }
    }

    private function deleteWithApproval($id,array $payload): array {

        $stmt = $this->db->prepare("SELECT * FROM attendance WHERE id = ? AND school_id = ? FOR UPDATE");
        $stmt->execute([$id, $payload['school_id']]);
        $record = $stmt->fetch();

        if (!$record) {
            $this->db->rollBack();
            return $this->error('Attendance record not found', 404);
        }
        if (!(new SchoolGovernance($this->db))->authorize($payload,'attendance.delete',(int)$id,$record)) {
            $this->db->commit();
            return $this->error('Approval requested. Check Settings → Approvals and retry after approval.',409);
        }
        $this->event($payload,(int)$id,'attendance.deleted');
        $stmt = $this->db->prepare("DELETE FROM attendance WHERE id = ? AND school_id=?");
        $stmt->execute([$id,$payload['school_id']]);

        $this->db->commit();
        return $this->success(null, 'Attendance record deleted');
    }

    public function getClassAttendance($classId, $params = []) {
        $payload = RBACMiddleware::requirePermission('attendance.view');
        $date = $params['date'] ?? date('Y-m-d');

        // Get all students in class
        $where="s.class_id=? AND s.school_id=? AND s.status='active'";$values=[$classId,$payload['school_id']];
        if($payload['role']===ROLE_TEACHER){$where.=' AND s.class_id IN (SELECT tc.class_id FROM teacher_classes tc JOIN teachers t ON t.id=tc.teacher_id WHERE t.user_id=?)';$values[]=$payload['user_id'];}
        elseif($payload['role']===ROLE_PARENT){$where.=' AND s.id IN (SELECT sp.student_id FROM student_parents sp JOIN parents p ON p.id=sp.parent_id WHERE p.user_id=?)';$values[]=$payload['user_id'];}
        elseif($payload['role']===ROLE_STUDENT){$where.=' AND s.user_id=?';$values[]=$payload['user_id'];}
        $stmt = $this->db->prepare("
            SELECT s.id, s.student_id, s.first_name, s.last_name,
                   a.id as attendance_id, a.status, a.remarks
            FROM students s
            LEFT JOIN attendance a ON s.id=a.student_id AND a.date=? AND a.school_id=s.school_id
            WHERE {$where}
            ORDER BY s.last_name, s.first_name
        ");
        array_unshift($values,$date);$stmt->execute($values);
        $students = $stmt->fetchAll();

        // Get summary
        $summary = [
            'total' => count($students),
            'present' => 0,
            'absent' => 0,
            'late' => 0,
            'excused' => 0,
            'unmarked' => 0
        ];

        foreach ($students as $student) {
            if ($student['status']) {
                $summary[$student['status']]++;
            } else {
                $summary['unmarked']++;
            }
        }

        return ApiResponse::wrap(['date' => $date,
            'class_id' => $classId,
            'students' => $students,
            'summary' => $summary
        ]);
    }

    public function getStudentAttendance($studentId, $params = []) {
        $payload = RBACMiddleware::requirePermission('attendance.view');

        $startDate = $params['start_date'] ?? date('Y-m-01');
        $endDate = $params['end_date'] ?? date('Y-m-t');

        $where='a.student_id=? AND a.school_id=? AND a.date BETWEEN ? AND ?';$values=[$studentId,$payload['school_id'],$startDate,$endDate];
        if($payload['role']===ROLE_STUDENT){$where.=' AND s.user_id=?';$values[]=$payload['user_id'];}
        elseif($payload['role']===ROLE_PARENT){$where.=' AND s.id IN (SELECT sp.student_id FROM student_parents sp JOIN parents p ON p.id=sp.parent_id WHERE p.user_id=?)';$values[]=$payload['user_id'];}
        elseif($payload['role']===ROLE_TEACHER){$where.=' AND s.class_id IN (SELECT tc.class_id FROM teacher_classes tc JOIN teachers t ON t.id=tc.teacher_id WHERE t.user_id=?)';$values[]=$payload['user_id'];}
        $stmt = $this->db->prepare("
            SELECT a.* FROM attendance a JOIN students s ON s.id=a.student_id
            WHERE {$where}
            ORDER BY date DESC
        ");
        $stmt->execute($values);
        $records = $stmt->fetchAll();

        // Calculate stats
        $stats = [
            'total_days' => count($records),
            'present' => 0,
            'absent' => 0,
            'late' => 0,
            'excused' => 0,
            'attendance_rate' => 0
        ];

        foreach ($records as $record) {
            $stats[$record['status']]++;
        }

        if ($stats['total_days'] > 0) {
            $stats['attendance_rate'] = round(
                (($stats['present'] + $stats['late']) / $stats['total_days']) * 100,
                1
            );
        }

        return ApiResponse::wrap(['records' => $records,
            'stats' => $stats,
            'period' => ['start' => $startDate, 'end' => $endDate]
        ]);
    }

    public function getReport($params = []) {
        $payload = RBACMiddleware::requirePermission('attendance.view');

        $startDate = $params['start_date'] ?? date('Y-m-01');
        $endDate = $params['end_date'] ?? date('Y-m-t');
        $classId = $params['class_id'] ?? '';

        $where = ["a.school_id = ?", "a.date BETWEEN ? AND ?"];
        $bindings = [$payload['school_id'], $startDate, $endDate];

        if (!empty($classId)) {
            $where[] = "s.class_id = ?";
            $bindings[] = $classId;
        }

        $whereClause = implode(' AND ', $where);

        $stmt = $this->db->prepare("
            SELECT 
                c.name as class_name,
                c.grade,
                COUNT(DISTINCT s.id) as total_students,
                COUNT(DISTINCT a.date) as total_days,
                SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) as present_count,
                SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) as absent_count,
                SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) as late_count,
                ROUND(SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) as attendance_rate
            FROM attendance a
            JOIN students s ON a.student_id = s.id
            JOIN classes c ON s.class_id = c.id
            WHERE {$whereClause}
            GROUP BY c.id
            ORDER BY c.grade, c.name
        ");
        $stmt->execute($bindings);
        $report = $stmt->fetchAll();

        return ApiResponse::wrap(['report' => $report,
            'period' => ['start' => $startDate, 'end' => $endDate]
        ]);
    }

    private function studentForWrite(int $studentId,array $actor,?int $classId=null):?array {
        $stmt=$this->db->prepare("SELECT s.id,s.class_id FROM students s WHERE s.id=? AND s.school_id=? AND s.status='active' AND (?<>'teacher' OR EXISTS(SELECT 1 FROM teacher_classes tc JOIN teachers t ON t.id=tc.teacher_id WHERE tc.class_id=s.class_id AND t.user_id=?)) FOR UPDATE");
        $stmt->execute([$studentId,$actor['school_id'],$actor['role'],$actor['user_id']]);$student=$stmt->fetch(PDO::FETCH_ASSOC);
        if(!$student||($classId!==null&&(int)$student['class_id']!==$classId))return null;
        return $student;
    }

    private function event(array $actor,int $id,string $type):void {
        $suffix=$type==='attendance.created'||$type==='attendance.deleted'?$type:($type.':'.bin2hex(random_bytes(8)));
        (new DomainEventService($this->db))->append(
            (int)$actor['school_id'],(int)$actor['user_id'],'attendance',(string)$id,$type,
            ['attendance_id'=>(string)$id],"attendance:{$id}:{$suffix}"
        );
    }

    private function sendAbsenceNotification($studentId, $date) {
        // Get parent contact info
        $stmt = $this->db->prepare("
            SELECT u.id AS user_id,u.email, u.phone, p.first_name as parent_name,
                   s.first_name as student_name, s.last_name as student_last,s.school_id
            FROM student_parents sp
            JOIN parents p ON sp.parent_id = p.id
            JOIN users u ON p.user_id = u.id
            JOIN students s ON sp.student_id = s.id
            WHERE sp.student_id = ?
        ");
        $stmt->execute([$studentId]);
        $parents = $stmt->fetchAll();

        foreach ($parents as $parent) {
            // Queue notification (would integrate with SMS/Email controllers)
            $this->db->prepare("
                INSERT INTO notifications (
                    school_id,user_id, type, title, message, created_at
                ) VALUES (?, ?, 'absence', ?, ?, NOW())
            ")->execute([
                $parent['school_id'],
                $parent['user_id'] ?? null,
                'Absence Notification',
                "{$parent['student_name']} {$parent['student_last']} was marked absent on {$date}"
            ]);
        }
    }

    private function generateCode() {
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
    }

    private function logAudit($userId, $action, $details) {
        // Generate unique identifier (13 characters: alphanumeric)
        $logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
        
        $stmt = $this->db->prepare("
            INSERT INTO audit_logs (log_code, user_id, action, details, ip_address, created_at)
            VALUES (?, ?, ?, ?, ?, NOW())
        ");
        $stmt->execute([$logCode, $userId, $action, $details, $_SERVER['REMOTE_ADDR'] ?? 'unknown']);
    }

    private function success($data, $message = 'Success', $code = 200) {
        http_response_code($code);
        return ['success' => true, 'data' => $data, 'message' => $message];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'data' => null, 'message' => $message];
    }
}
