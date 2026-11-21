<?php
/**
 * Health Records Controller - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';

class HealthController {
    private const RECORD_TYPES=['checkup','vaccination','illness','injury','allergy','medication','other'];
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    private function validate(array $data,bool $create):?array {
        if($create&&empty($data['student_id']))return $this->error('student_id is required',422);
        if(($create&&!isset($data['record_type']))||(array_key_exists('record_type',$data)&&!in_array($data['record_type'],self::RECORD_TYPES,true)))return $this->error('Invalid record type',422);
        if(array_key_exists('record_date',$data)&&trim((string)$data['record_date'])==='')return $this->error('Record date is required',422);
        foreach(['description','diagnosis','treatment','medication','notes']as$field)if(array_key_exists($field,$data)&&$data[$field]!==null&&(!is_string($data[$field])||mb_strlen($data[$field])>10000))return $this->error('Invalid '.$field,422);
        if(array_key_exists('is_confidential',$data)&&!in_array($data['is_confidential'],[0,1,'0','1',true,false],true))return $this->error('Invalid confidentiality setting',422);
        return null;
    }

    private function studentBelongsToSchool($studentId,$schoolId):bool {
        $stmt=$this->db->prepare('SELECT 1 FROM students WHERE id=? AND school_id=?');
        $stmt->execute([$studentId,$schoolId]);
        return(bool)$stmt->fetchColumn();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('health.view');
        
        $studentId = isset($params['student_id']) ? (int)$params['student_id'] : null;
        $type = isset($params['type']) ? trim($params['type']) : '';

        // MANDATORY: Always enforce school_id from authenticated payload
        $schoolId = $payload['school_id'];
        
        $where = "WHERE h.school_id = ?";
        $bindParams = [$schoolId];

        if ($studentId) {
            $where .= " AND h.student_id = ?";
            $bindParams[] = $studentId;
        }

        if ($type) {
            $where .= " AND h.record_type = ?";
            $bindParams[] = $type;
        }

        $sql = "SELECT h.*, CONCAT(s.first_name, ' ', s.last_name) as student_name, s.student_id as student_code
                FROM health_records h
                LEFT JOIN students s ON h.student_id = s.id
                {$where}
                ORDER BY h.record_date DESC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $records = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::wrap($records, 'health_records');
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('health.view');
        $schoolId = $payload['school_id'];
        
        $sql = "SELECT h.*, CONCAT(s.first_name, ' ', s.last_name) as student_name
                FROM health_records h
                LEFT JOIN students s ON h.student_id = s.id
                WHERE h.id = ? AND h.school_id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id, $schoolId]);
        $record = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$record) {
            return $this->error('Record not found', 404);
        }

        return ApiResponse::wrap($record, 'health_records');
    }

    public function store($data) {
        $user=RBACMiddleware::requirePermission('health.create');
        if($error=$this->validate($data,true))return $error;
        if(!$this->studentBelongsToSchool($data['student_id'],$user['school_id']))return $this->error('Student not found',422);

        $this->db->beginTransaction();
        try {
        $sql = "INSERT INTO health_records (school_id, student_id, record_type, record_date, description, diagnosis, treatment, medication, next_followup, notes, is_confidential, recorded_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $user['school_id'],
            $data['student_id'],
            $data['record_type'],
            $data['record_date'] ?? date('Y-m-d'),
            $data['description'] ?? null,
            $data['diagnosis'] ?? null,
            $data['treatment'] ?? null,
            $data['medication'] ?? null,
            $data['next_followup'] ?? null,
            $data['notes'] ?? null,
            (int)($data['is_confidential'] ?? false),
            $user['user_id']
        ]);

        $insertId = $this->db->lastInsertId();
        (new DomainEventService($this->db))->append((int)$user['school_id'],(int)$user['user_id'],'health_record',(string)$insertId,'health_record.created',['health_record_id'=>(string)$insertId],"health-record:{$insertId}:created");
        $stmt=$this->db->prepare('SELECT * FROM health_records WHERE id=? AND school_id=?');$stmt->execute([$insertId,$user['school_id']]);$record=$stmt->fetch(PDO::FETCH_ASSOC);
        $this->db->commit();return ApiResponse::wrap($record,'health_records',201);
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    public function update($id, $data) {
        $user=RBACMiddleware::requirePermission('health.update');
        if($error=$this->validate($data,false))return $error;
        
        $fields = [];
        $values = [];

        $allowedFields = ['record_type', 'record_date', 'description', 'diagnosis', 'treatment', 'medication', 'next_followup', 'notes', 'is_confidential'];

        foreach ($allowedFields as $field) {
            if (array_key_exists($field,$data)) {
                $fields[] = "{$field} = ?";
                $values[] = $field==='next_followup'&&$data[$field]===''?null:$data[$field];
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $this->db->beginTransaction();
        try{$find=$this->db->prepare('SELECT * FROM health_records WHERE id=? AND school_id=? FOR UPDATE');$find->execute([$id,$user['school_id']]);$before=$find->fetch(PDO::FETCH_ASSOC);if(!$before){$this->db->rollBack();return $this->error('Record not found',404);}
        $values[] = $id;$values[]=$user['school_id'];

        $sql = "UPDATE health_records SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ? AND school_id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($values);$changed=array_values(array_intersect($allowedFields,array_keys($data)));
        (new DomainEventService($this->db))->append((int)$user['school_id'],(int)$user['user_id'],'health_record',(string)$id,'health_record.updated',['health_record_id'=>(string)$id,'changed_fields'=>$changed],"health-record:{$id}:updated:".hash('sha256',json_encode([array_intersect_key($data,array_flip($changed)),$before['updated_at']??$before['created_at']],JSON_THROW_ON_ERROR)));
        $find=$this->db->prepare('SELECT * FROM health_records WHERE id=? AND school_id=?');$find->execute([$id,$user['school_id']]);$record=$find->fetch(PDO::FETCH_ASSOC);$this->db->commit();return ApiResponse::wrap($record,'health_records');
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    public function destroy($id) {
        $user=RBACMiddleware::requirePermission('health.delete');$this->db->beginTransaction();
        try{
        $stmt = $this->db->prepare("SELECT id FROM health_records WHERE id = ? AND school_id=? FOR UPDATE");
        $stmt->execute([$id,$user['school_id']]);$record=$stmt->fetch(PDO::FETCH_ASSOC);

        if (!$record) {
            $this->db->rollBack();return $this->error('Health record not found', 404);
        }
        $stmt = $this->db->prepare("DELETE FROM health_records WHERE id = ? AND school_id=?");$stmt->execute([$id,$user['school_id']]);
        $this->logAudit('health_record.deleted', 'health_records', $id, $user['user_id'], 'Sensitive health record deleted');
        (new DomainEventService($this->db))->append((int)$user['school_id'],(int)$user['user_id'],'health_record',(string)$id,'health_record.deleted',['health_record_id'=>(string)$id],"health-record:{$id}:deleted");
        $this->db->commit();return $this->success(null, 'Health record deleted successfully');
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    public function getStudentHistory($studentId) {
        return $this->index(['student_id' => $studentId]);
    }

    private function logAudit($action, $entityType, $entityId, $userId, $notes = null) {
        // Generate unique identifier (13 characters: alphanumeric)
        $logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
        
        $stmt = $this->db->prepare("INSERT INTO audit_logs (log_code, user_id, action, entity_type, entity_id, ip_address, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())");
        $ip = $_SERVER['REMOTE_ADDR'] ?? 'unknown';
        $stmt->execute([$logCode, $userId, $action, $entityType, $entityId, $ip, $notes]);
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
