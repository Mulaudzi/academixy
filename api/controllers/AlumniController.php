<?php
/**
 * Alumni Controller - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';

class AlumniController {
    private $db;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
    }

    private function validate(array $data, bool $create): ?array {
        foreach ($create ? ['first_name', 'last_name', 'graduation_year'] : [] as $field) {
            if (!isset($data[$field]) || trim((string)$data[$field]) === '') return $this->error("{$field} is required", 422);
        }
        if (array_key_exists('graduation_year', $data)) {
            $year = filter_var($data['graduation_year'], FILTER_VALIDATE_INT);
            if ($year === false || $year < 1900 || $year > (int)date('Y') + 10) return $this->error('Invalid graduation year', 422);
        }
        if (!empty($data['email']) && !filter_var($data['email'], FILTER_VALIDATE_EMAIL)) return $this->error('Invalid email', 422);
        if (!empty($data['linkedin_url']) && !filter_var($data['linkedin_url'], FILTER_VALIDATE_URL)) return $this->error('Invalid LinkedIn URL', 422);
        foreach (['first_name'=>100,'last_name'=>100,'email'=>255,'phone'=>50,'class_name'=>100,'current_occupation'=>255,'current_employer'=>255,'higher_education'=>255,'linkedin_url'=>255,'city'=>100,'country'=>100,'achievements'=>10000,'address'=>10000] as $field=>$limit) {
            if (array_key_exists($field,$data) && $data[$field] !== null && (!is_string($data[$field]) || mb_strlen($data[$field]) > $limit)) return $this->error("Invalid {$field}",422);
        }
        foreach (['is_verified','newsletter_subscribed'] as $field) if (array_key_exists($field,$data) && !in_array($data[$field],[0,1,'0','1',true,false],true)) return $this->error("Invalid {$field}",422);
        return null;
    }

    private function studentBelongsToSchool($studentId, $schoolId): bool {
        if ($studentId === null || $studentId === '') return true;
        $stmt=$this->db->prepare('SELECT 1 FROM students WHERE id=? AND school_id=?');
        $stmt->execute([$studentId,$schoolId]);
        return(bool)$stmt->fetchColumn();
    }

    private function lockedRecord($id,$schoolId):?array {
        $stmt=$this->db->prepare('SELECT * FROM alumni WHERE id=? AND school_id=? FOR UPDATE');
        $stmt->execute([$id,$schoolId]);
        return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
    }

    private function event(array $actor,$id,string $name,array $payload,string $key):void {
        (new DomainEventService($this->db))->append((int)$actor['school_id'],(int)$actor['user_id'],'alumni',(string)$id,$name,$payload,$key);
    }

    public function index($params = []) {
        $actor=RBACMiddleware::requirePermission('alumni.view');
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $page=max(1,$page);
        $limit = isset($params['limit']) ? min(max((int)$params['limit'],1), 100) : 20;
        $offset = ($page - 1) * $limit;
        $search = isset($params['search']) ? trim($params['search']) : '';
        $graduationYear = isset($params['graduation_year']) ? (int)$params['graduation_year'] : null;

        $where = "WHERE school_id=?";
        $bindParams = [$actor['school_id']];

        if ($search) {
            $where .= " AND (first_name LIKE ? OR last_name LIKE ? OR email LIKE ? OR current_employer LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindParams[] = $searchTerm;
            $bindParams[] = $searchTerm;
            $bindParams[] = $searchTerm;
            $bindParams[] = $searchTerm;
        }

        if ($graduationYear) {
            $where .= " AND graduation_year = ?";
            $bindParams[] = $graduationYear;
        }

        $countSql = "SELECT COUNT(*) as total FROM alumni {$where}";
        $countStmt = $this->db->prepare($countSql);
        $countStmt->execute($bindParams);
        $total = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];

        $sql = "SELECT * FROM alumni {$where} ORDER BY graduation_year DESC, last_name LIMIT {$limit} OFFSET {$offset}";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $alumni = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::wrap(['alumni' => $alumni,
            'pagination' => ['total' => $total, 'page' => $page, 'limit' => $limit, 'pages' => ceil($total / $limit)]
        ]);
    }

    public function show($id) {
        $actor=RBACMiddleware::requirePermission('alumni.view');
        $sql = "SELECT * FROM alumni WHERE id = ? AND school_id=?";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id,$actor['school_id']]);
        $alumni = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$alumni) {
            return $this->error('Alumni not found', 404);
        }

        return ApiResponse::wrap($alumni, 'alumni');
    }

    public function store($data) {
        $actor=RBACMiddleware::requirePermission('alumni.create');
        if($error=$this->validate($data,true))return $error;
        if(!$this->studentBelongsToSchool($data['student_id']??null,$actor['school_id']))return $this->error('Student not found',422);
        
        $this->db->beginTransaction();
        try {
        $sql = "INSERT INTO alumni (school_id, student_id, first_name, last_name, email, phone, graduation_year, class_name, alumni_code, current_occupation, current_employer, higher_education, achievements, linkedin_url, address, city, country)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $actor['school_id'],
            $data['student_id'] ?? null,
            $data['first_name'],
            $data['last_name'],
            $data['email'] ?? null,
            $data['phone'] ?? null,
            $data['graduation_year'],
            $data['class_name'] ?? null,
            $this->generateCode(),
            $data['current_occupation'] ?? null,
            $data['current_employer'] ?? null,
            $data['higher_education'] ?? null,
            $data['achievements'] ?? null,
            $data['linkedin_url'] ?? null,
            $data['address'] ?? null,
            $data['city'] ?? null,
            $data['country'] ?? null
        ]);

        $insertId = $this->db->lastInsertId();
        $this->event($actor,$insertId,'alumni.created',['alumni_id'=>(string)$insertId,'student_id'=>isset($data['student_id'])?(string)$data['student_id']:null],"alumni:{$insertId}:created");
        $this->db->commit();
        return $this->show($insertId);
        } catch(Throwable $e) {
            if($this->db->inTransaction())$this->db->rollBack();
            throw $e;
        }
    }

    public function update($id, $data) {
        $actor=RBACMiddleware::requirePermission('alumni.update');
        if($error=$this->validate($data,false))return $error;
        
        $fields = [];
        $values = [];

        $allowedFields = ['graduation_year', 'first_name', 'last_name', 'email', 'phone', 'current_occupation', 'current_employer', 'higher_education', 'achievements', 'linkedin_url', 'address', 'city', 'country', 'is_verified', 'newsletter_subscribed'];

        foreach ($allowedFields as $field) {
            if (array_key_exists($field,$data)) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $this->db->beginTransaction();
        try {
            $before=$this->lockedRecord($id,$actor['school_id']);
            if(!$before){$this->db->rollBack();return $this->error('Alumni not found',404);}
            $values[] = $id;$values[]=$actor['school_id'];
            $sql = "UPDATE alumni SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ? AND school_id=?";
            $this->db->prepare($sql)->execute($values);
            $changed=array_values(array_intersect($allowedFields,array_keys($data)));
            $key="alumni:{$id}:updated:".hash('sha256',json_encode([array_intersect_key($data,array_flip($changed)),$before['updated_at']??$before['created_at']],JSON_THROW_ON_ERROR));
            $this->event($actor,$id,'alumni.updated',['alumni_id'=>(string)$id,'changed_fields'=>$changed],$key);
            $this->db->commit();
            return $this->show($id);
        } catch(Throwable $e) {
            if($this->db->inTransaction())$this->db->rollBack();
            throw $e;
        }
    }

    public function destroy($id) {
        $actor=RBACMiddleware::requirePermission('alumni.delete');
        $this->db->beginTransaction();
        try {
            if(!$this->lockedRecord($id,$actor['school_id'])){$this->db->rollBack();return $this->error('Alumni not found',404);}
            $this->db->prepare("DELETE FROM alumni WHERE id = ? AND school_id=?")->execute([$id,$actor['school_id']]);
            $this->event($actor,$id,'alumni.deleted',['alumni_id'=>(string)$id],"alumni:{$id}:deleted");
            $this->db->commit();
            return $this->success(null, 'Alumni record deleted successfully');
        } catch(Throwable $e) {
            if($this->db->inTransaction())$this->db->rollBack();
            throw $e;
        }
    }

    public function getStats($schoolId=null) {
        $actor=RBACMiddleware::requirePermission('alumni.view');
        $schoolId=$actor['school_id'];
        $sql = "SELECT 
                COUNT(*) as total_alumni,
                COUNT(CASE WHEN is_verified = 1 THEN 1 END) as verified_count,
                COUNT(CASE WHEN newsletter_subscribed = 1 THEN 1 END) as newsletter_count,
                MIN(graduation_year) as earliest_year,
                MAX(graduation_year) as latest_year
                FROM alumni WHERE school_id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId]);
        $stats = $stmt->fetch(PDO::FETCH_ASSOC);

        // Get by year
        $sql = "SELECT graduation_year, COUNT(*) as count FROM alumni WHERE school_id = ? GROUP BY graduation_year ORDER BY graduation_year DESC LIMIT 10";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId]);
        $stats['by_year'] = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::wrap($stats, 'alumni');
    }

    private function generateCode() {
        return substr(bin2hex(random_bytes(7)),0,13);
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
