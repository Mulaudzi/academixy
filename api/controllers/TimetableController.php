<?php
/**
 * Timetable Controller - PDO Version
 */

require_once __DIR__.'/../services/AcademicCalendar.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';
require_once __DIR__ . '/../services/CampusReadScope.php';

class TimetableController {
    private $db;
    private $rbac;

    public function __construct() {
        $this->db = getDB();
    }

    public function index($params = []) {
        $payload=RBACMiddleware::requirePermission('timetable.view');
        
        if (!empty($params['planning'])) {
            RBACMiddleware::requirePermission('timetable.create');
            if (!in_array($payload['role'],['admin','owner'],true)) return ApiResponse::error('Administrator access required.',403);
            $q=$this->db->prepare("SELECT c.id class_id,c.name class_name,s.id subject_id,s.name subject_name
                FROM academic_course_subjects m JOIN classes c ON c.id=m.class_id
                JOIN subjects s ON s.id=m.subject_id AND s.school_id=c.school_id
                WHERE c.school_id=? AND c.status='active' ORDER BY c.name,s.name");
            $q->execute([$payload['school_id']]);
            return ApiResponse::wrap($q->fetchAll(PDO::FETCH_ASSOC));
        }
        $classId = isset($params['class_id']) ? (int)$params['class_id'] : null;
        $teacherId = isset($params['teacher_id']) ? (int)$params['teacher_id'] : null;
        $day = isset($params['day']) ? trim($params['day']) : '';

        $where = "WHERE t.school_id = ?";
        $bindParams = [$payload['school_id']];

        [$scope, $scopeBindings] = $this->readScope($payload);
        $where .= " AND $scope";
        array_push($bindParams, ...$scopeBindings);
        if (!empty($params['subject_id'])) {
            $where .= " AND t.subject_id = ?";
            $bindParams[] = (int)$params['subject_id'];
        }

        foreach (['class_code'=>'c.class_code','subject_code'=>'s.subject_code'] as $key=>$column) {
            if (!empty($params[$key])) {
                $where.=" AND $column=?";
                $bindParams[]=$params[$key];
            }
        }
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

        $sql = "SELECT t.*, c.class_code,s.subject_code, s.name as subject_name, c.name as class_name,
                CONCAT(te.first_name, ' ', te.last_name) as teacher_name
                FROM timetables t
                LEFT JOIN subjects s ON t.subject_id = s.id AND s.school_id=t.school_id
                LEFT JOIN classes c ON t.class_id = c.id AND c.school_id=t.school_id
                LEFT JOIN teachers te ON t.teacher_id = te.id AND te.school_id=t.school_id
                {$where}
                ORDER BY FIELD(t.day_of_week, 'monday','tuesday','wednesday','thursday','friday'), t.start_time";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $timetables = $stmt->fetchAll(\PDO::FETCH_ASSOC);

        return ApiResponse::wrap($timetables, 'timetables');
    }

    public function store($data) {
        return $this->createTime(RBACMiddleware::requirePermission('timetable.create'),$data);
    }

    public function teach(string $course,array $input) {
        require_once __DIR__.'/../services/AcademicWorkspaceAccess.php';
        $access=new AcademicWorkspaceAccess($this->db);
        $actor=$access->actor();
        if ($actor['role']!=='teacher' || $actor['school_access_level']==='view')
            return ApiResponse::error('Assigned teacher access required.',403);
        $access->requirePermission($actor,'timetable.view');
        $access->requirePermission($actor,'assignments.create');
        $this->lockSchool((int)$actor['school_id']);
        $group=$access->group($actor,$course);
        $subject=$access->subject($actor,$group['id'],$input['subject_code']??null);
        if (!$subject || !$access->canManage($actor,$group,$subject)) return ApiResponse::error('Choose an assigned module.',403);
        $q=$this->db->prepare("SELECT id FROM teachers WHERE school_id=? AND user_id=? AND status='active'");
        $q->execute([$actor['school_id'],$actor['user_id']]);
        $teacher=$q->fetchColumn();
        if (!$teacher) return ApiResponse::error('Teacher unavailable.',403);
        return $this->createTime($actor,array_merge($input,['teacher_id'=>$teacher,'class_id'=>$group['id'],'subject_id'=>$subject]));
    }

    private function createTime(array $actor,array $data) {
        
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
        if ($conflict && !$this->override($actor,$data)) {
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
        if ($conflict) $this->logOverride($actor,$id,$data,$conflict);
        return ApiResponse::wrap(['id'=>$id], 'Timetable entry created');
    }

    public function show($id) {
        $actor = RBACMiddleware::requirePermission('timetable.view');
        [$scope, $scopeBindings] = $this->readScope($actor);
        $query = $this->db->prepare("SELECT t.* FROM timetables t WHERE t.id=? AND t.school_id=? AND $scope");
        $query->execute([$id,$actor['school_id'],...$scopeBindings]);
        $row = $query->fetch(PDO::FETCH_ASSOC);
        return $row ? ApiResponse::success($row) : ApiResponse::error('Entry not found',404);
    }

    private function readScope(array $actor): array {
        if (CampusReadScope::isFamily($actor)) {
            [$scope,$args]=CampusReadScope::learner($actor, 'scope_student.class_id=t.class_id');
            return ['('.$scope.')'.AcademicCalendar::filter('t'),$args];
        }
        if ($actor['role']===ROLE_TEACHER) {
            return ["EXISTS (SELECT 1 FROM teachers assigned WHERE assigned.id=t.teacher_id AND assigned.school_id=t.school_id
                AND assigned.user_id=? AND assigned.status='active')", [$actor['user_id']]];
        }
        return ['1=1', []];
    }

    public function update($id, $data) {
        $user=RBACMiddleware::requirePermission('timetable.update');
        $this->lockSchool((int)$user['school_id']);
        $q=$this->db->prepare('SELECT * FROM timetables WHERE id=? AND school_id=? FOR UPDATE');$q->execute([$id,$user['school_id']]);$existing=$q->fetch();if(!$existing)return ApiResponse::error('Entry not found',404);
        $merged=array_merge($existing,$data,['school_id'=>$user['school_id']]);
        if(!$this->validReferences($merged,(int)$user['school_id']))return $this->error('Class, subject or teacher is not available in this school',422);
        if (!$this->validTimeRange($merged)) return $this->error('Invalid timetable day or time range',400);
        $conflict=$this->checkConflict($merged,$id);if($conflict && !$this->override($user,$data))return ApiResponse::error($conflict,409);
        
        $fields = [];
        $values = [];

        $allowedFields = ['class_id', 'day_of_week', 'start_time', 'end_time', 'room', 'subject_id', 'teacher_id','term','academic_year'];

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
        if ($conflict) $this->logOverride($user,(int)$id,$data,$conflict);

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
        $year=filter_var($data['academic_year']??date('Y'),FILTER_VALIDATE_INT);
        $term=filter_var($data['term']??1,FILTER_VALIDATE_INT);
        $q=$this->db->prepare("SELECT school_type FROM schools WHERE id=?");
        $q->execute([$data['school_id']]);
        $max=in_array($q->fetchColumn(),['university','college'],true)?2:4;
        return $year>=2000 && $year<=2100 && $term>=1 && $term<=$max
            && is_string($data['room']??'') && mb_strlen($data['room']??'')<=50
            && strtotime($data['end_time'])>strtotime($data['start_time']);
    }
    private function override(array $actor,array $data): bool {
        $reason=$data['override_reason']??null;
        return in_array($actor['role'],['admin','owner'],true) && is_string($reason) && trim($reason)!=='' && mb_strlen($reason)<=500;
    }
    private function logOverride(array $actor,int $id,array $data,string $conflict): void {
        $this->db->prepare('INSERT INTO timetable_overrides (school_id,timetable_id,actor_id,conflict,reason,created_at) VALUES(?,?,?,?,?,UTC_TIMESTAMP())')
            ->execute([$actor['school_id'],$id,$actor['user_id'],$conflict,trim($data['override_reason'])]);
    }
    private function checkConflict($data,$exclude=0) {
        foreach(['teacher_id','class_id','room'] as$field){
            if(!isset($data[$field]))continue;
            if ($field==='room' && in_array(strtolower(trim($data[$field])),['','online'],true)) continue;
            $q=$this->db->prepare("SELECT id FROM timetables WHERE school_id=? AND TRIM(`{$field}`)=TRIM(?) AND COALESCE(academic_year,YEAR(CURDATE()))=? AND COALESCE(term,1)=? AND day_of_week=? AND id<>? AND start_time<? AND end_time>? LIMIT 1 FOR UPDATE");
            $q->execute([$data['school_id'],$data[$field],$data['academic_year']??date('Y'),$data['term']??1,$data['day_of_week'],$exclude,$data['end_time'],$data['start_time']]);
            if($q->fetch())return ['teacher_id'=>'This teacher already has a class at that time.',
                'class_id'=>'These learners already have a class at that time.',
                'room'=>'This room is already booked at that time.'][$field];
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
