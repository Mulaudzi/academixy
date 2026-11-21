<?php
/**
 * Timetable Controller - PDO Version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';

class TimetableController {
    private $db;
    private $rbac;

    public function __construct() {
        $this->db = getDB();
    }

    public function index($params = []) {
        $payload=RBACMiddleware::requirePermission('timetable.view');
        
        $classId = isset($params['class_id']) ? (int)$params['class_id'] : null;
        $teacherId = isset($params['teacher_id']) ? (int)$params['teacher_id'] : null;
        $day = isset($params['day']) ? trim($params['day']) : '';

        $where = "WHERE t.school_id = ?";
        $bindParams = [$payload['school_id']];

        if($payload['role']==='teacher'){$where.=' AND t.teacher_id IN (SELECT id FROM teachers WHERE user_id=?)';$bindParams[]=$payload['user_id'];}
        elseif($payload['role']==='student'){$where.=' AND t.class_id IN (SELECT class_id FROM students WHERE user_id=?)';$bindParams[]=$payload['user_id'];}
        elseif($payload['role']==='parent'){$where.=' AND t.class_id IN (SELECT s.class_id FROM students s JOIN student_parents sp ON sp.student_id=s.id JOIN parents p ON p.id=sp.parent_id WHERE p.user_id=?)';$bindParams[]=$payload['user_id'];}
        if ($classId) {
            $where .= " AND t.class_id = ?";
            $bindParams[] = $classId;
        }

        if ($teacherId) {
            $where .= " AND t.teacher_id = ?";
            $bindParams[] = $teacherId;
        }

        if ($day) {
            $where .= " AND t.day_of_week = ?";
            $bindParams[] = $day;
        }

        $sql = "SELECT t.*, s.name as subject_name, c.name as class_name,
                CONCAT(te.first_name, ' ', te.last_name) as teacher_name
                FROM timetables t
                LEFT JOIN subjects s ON t.subject_id = s.id
                LEFT JOIN classes c ON t.class_id = c.id
                LEFT JOIN teachers te ON t.teacher_id = te.id
                {$where}
                ORDER BY FIELD(t.day_of_week, 'monday','tuesday','wednesday','thursday','friday'), t.start_time";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $timetables = $stmt->fetchAll(\PDO::FETCH_ASSOC);

        return ApiResponse::wrap($timetables, 'timetables');
    }

    public function store($data) {
        $actor=RBACMiddleware::requirePermission('timetable.create');
        
        $required = ['class_id', 'subject_id', 'teacher_id', 'day_of_week', 'start_time', 'end_time'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        $data['school_id']=(int)$actor['school_id'];$this->lockSchool((int)$actor['school_id']);
        if(!$this->validReferences($data,(int)$actor['school_id']))return $this->error('Class, subject or teacher is not available in this school',422);
        if (!$this->validTimeRange($data)) return $this->error('Invalid timetable day or time range',400);
        // Check for conflicts
        $conflict = $this->checkConflict($data);
        if ($conflict) {
            return $this->error($conflict, 400);
        }

        $sql = "INSERT INTO timetables (school_id, class_id, subject_id, teacher_id, day_of_week, start_time, end_time, room, term, academic_year, timetable_code)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $actor['school_id'],
            $data['class_id'],
            $data['subject_id'],
            $data['teacher_id'],
            $data['day_of_week'],
            $data['start_time'],
            $data['end_time'],
            $data['room'] ?? null,
            $data['term'] ?? 1,
            $data['academic_year'] ?? date('Y'),
            $this->generateCode()
        ]);

        $id=(int)$this->db->lastInsertId();$this->event($actor,$id,'timetable.created');
        return ApiResponse::wrap(['id'=>$id], 'Timetable entry created');
    }

    public function show($id) {
        $user=RBACMiddleware::requirePermission('timetable.view');$where='id=? AND school_id=?';$values=[$id,$user['school_id']];
        if($user['role']===ROLE_TEACHER){$where.=' AND teacher_id IN (SELECT id FROM teachers WHERE user_id=?)';$values[]=$user['user_id'];}
        elseif($user['role']===ROLE_STUDENT){$where.=' AND class_id IN (SELECT class_id FROM students WHERE user_id=?)';$values[]=$user['user_id'];}
        elseif($user['role']===ROLE_PARENT){$where.=' AND class_id IN (SELECT s.class_id FROM students s JOIN student_parents sp ON sp.student_id=s.id JOIN parents p ON p.id=sp.parent_id WHERE p.user_id=?)';$values[]=$user['user_id'];}
        $q=$this->db->prepare("SELECT * FROM timetables WHERE {$where}");$q->execute($values);$row=$q->fetch();return $row?ApiResponse::success($row):ApiResponse::error('Entry not found',404);
    }
    public function update($id, $data) {
        $user=RBACMiddleware::requirePermission('timetable.update');
        $this->lockSchool((int)$user['school_id']);
        $q=$this->db->prepare('SELECT * FROM timetables WHERE id=? AND school_id=? FOR UPDATE');$q->execute([$id,$user['school_id']]);$existing=$q->fetch();if(!$existing)return ApiResponse::error('Entry not found',404);
        $merged=array_merge($existing,$data,['school_id'=>$user['school_id']]);
        if(!$this->validReferences($merged,(int)$user['school_id']))return $this->error('Class, subject or teacher is not available in this school',422);
        if (!$this->validTimeRange($merged)) return $this->error('Invalid timetable day or time range',400);
        $conflict=$this->checkConflict($merged,$id);if($conflict)return ApiResponse::error($conflict,409);
        
        $fields = [];
        $values = [];

        $allowedFields = ['class_id', 'day_of_week', 'start_time', 'end_time', 'room', 'subject_id', 'teacher_id'];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $values[] = $id;$values[]=$user['school_id'];

        $sql = "UPDATE timetables SET " . implode(", ", $fields) . " WHERE id = ? AND school_id=?";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($values);$this->event($user,(int)$id,'timetable.updated');

        return $this->success(null, 'Timetable entry updated');
    }

    public function destroy($id) {
        $user=RBACMiddleware::requirePermission('timetable.delete');
        $this->lockSchool((int)$user['school_id']);
        
        $stmt=$this->db->prepare('SELECT id FROM timetables WHERE id=? AND school_id=? FOR UPDATE');$stmt->execute([$id,$user['school_id']]);if(!$stmt->fetchColumn())return $this->error('Entry not found',404);
        $this->event($user,(int)$id,'timetable.deleted');
        $stmt = $this->db->prepare("DELETE FROM timetables WHERE id = ? AND school_id=?");
        $stmt->execute([$id,$user['school_id']]);

        return $this->success(null, 'Timetable entry deleted');
    }

    public function getClassSchedule($classId) {
        return $this->index(['class_id' => $classId]);
    }

    public function getTeacherSchedule($teacherId) {
        return $this->index(['teacher_id' => $teacherId]);
    }

    private function lockSchool(int $school): void {
        if (!$this->db->inTransaction()) throw new RuntimeException('Timetable writes require a transaction');
        $q=$this->db->prepare('SELECT id FROM schools WHERE id=? FOR UPDATE');$q->execute([$school]);if(!$q->fetchColumn())throw new DomainException('School is not available');
    }
    private function validReferences(array $data,int $school):bool {$q=$this->db->prepare('SELECT 1 FROM classes c JOIN subjects s ON s.school_id=c.school_id JOIN teachers t ON t.school_id=c.school_id WHERE c.id=? AND s.id=? AND t.id=? AND c.school_id=?');$q->execute([$data['class_id'],$data['subject_id'],$data['teacher_id'],$school]);return(bool)$q->fetchColumn();}
    private function event(array $actor,int $id,string $type):void {(new DomainEventService($this->db))->append((int)$actor['school_id'],(int)$actor['user_id'],'timetable',(string)$id,$type,['timetable_id'=>(string)$id],"timetable:{$id}:{$type}:".bin2hex(random_bytes(8)));}
    private function validTimeRange(array $data): bool {
        if (!in_array($data['day_of_week']??'', ['monday','tuesday','wednesday','thursday','friday','saturday','sunday'],true)) return false;
        foreach (['start_time','end_time'] as $field) if (!is_string($data[$field]??null) || !preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/',$data[$field])) return false;
        return strtotime($data['end_time'])>strtotime($data['start_time']);
    }
    private function checkConflict($data,$exclude=0) {
        foreach(['teacher_id','class_id','room'] as$field){
            if(empty($data[$field]))continue;
            $q=$this->db->prepare("SELECT id FROM timetables WHERE school_id=? AND `{$field}`=? AND day_of_week=? AND id<>? AND start_time<? AND end_time>? LIMIT 1 FOR UPDATE");
            $q->execute([$data['school_id'],$data[$field],$data['day_of_week'],$exclude,$data['end_time'],$data['start_time']]);
            if($q->fetch())return 'Conflicting timetable entry for '.$field;
        }
        return null;
    }
    private function generateCode() { return substr(bin2hex(random_bytes(7)),0,13); }

    private function success($data, $message = 'Success') {
        http_response_code(200);
        return ['success' => true, 'message' => $message, 'data' => $data];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'message' => $message, 'data' => null];
    }
}
