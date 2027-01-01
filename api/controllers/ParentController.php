<?php
/**
 * Parent Controller
 * Handles all parent-related operations including linking to students
 */

require_once __DIR__.'/../services/SchoolMembership.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/IdentifierService.php';require_once __DIR__ . '/../middleware/RBACMiddleware.php';

require_once __DIR__.'/../services/CoreAccount.php';
require_once __DIR__.'/../services/ContactSyncService.php';
require_once __DIR__.'/../services/DomainEventService.php';

class ParentController {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    /**
     * Get all parents with pagination and filtering
     */
    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('parents.view');
        
        $page = max(1, isset($params['page']) ? (int)$params['page'] : 1);
        $limit = max(1, isset($params['limit']) ? min((int)$params['limit'], 100) : 20);
        $offset = ($page - 1) * $limit;
        $search = isset($params['search']) ? trim($params['search']) : '';
        $schoolId = $payload['school_id'];

        $where = ["p.school_id = ?"];
        if($payload['role']==='parent')$where[]="p.user_id = ".(int)$payload['user_id'];
        $bindParams = [$schoolId];

        if ($search) {
            $where[] = "(p.first_name LIKE ? OR p.last_name LIKE ? OR p.email LIKE ? OR p.phone LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindParams = array_merge($bindParams, [$searchTerm, $searchTerm, $searchTerm, $searchTerm]);
        }

        $whereClause = implode(' AND ', $where);

        // Get total count
        $countStmt = $this->db->prepare("SELECT COUNT(*) as total FROM parents p WHERE {$whereClause}");
        $countStmt->execute($bindParams);
        $total = $countStmt->fetch()['total'];

        // Get parents with linked children count
        $stmt = $this->db->prepare("
            SELECT p.*, 
                (SELECT COUNT(*) FROM student_parents sp WHERE sp.parent_id = p.id) as children_count,
                s.name as school_name
            FROM parents p
            LEFT JOIN schools s ON p.school_id = s.id
            WHERE {$whereClause}
            ORDER BY p.last_name, p.first_name, p.id
            LIMIT {$limit} OFFSET {$offset}
        ");
        $stmt->execute($bindParams);
        $parents = $stmt->fetchAll();

        return ApiResponse::paginated(
            ApiResponse::wrap($parents, 'parents'),
            $total,
            $page,
            $limit
        );
    }

    /**
     * Get single parent by ID with linked students
     */
    public function show($id) {
        $payload = RBACMiddleware::requirePermission('parents.view');
        
        $stmt = $this->db->prepare("
            SELECT p.*, s.name as school_name
            FROM parents p
            LEFT JOIN schools s ON p.school_id = s.id
            WHERE p.id = ? AND p.school_id = ? AND (?<>'parent' OR p.user_id=?)
        ");
        $stmt->execute([$id,$payload['school_id'],$payload['role'],$payload['user_id']]);
        $parent = $stmt->fetch();

        if (!$parent) {
            return $this->error('Parent not found', 404);
        }

        $parent['students'] = $this->linkedStudents($payload, $id);

        return ApiResponse::wrap($parent, 'parents');
    }

    /**
     * Create new parent
     */
    public function store($data) {
        $payload = RBACMiddleware::requirePermission('parents.create');
        if ($issue=CoreAccount::invalidContact($data)) return $this->error($issue,422);
        
        // CRITICAL: Validate required fields
        $required = ['first_name', 'last_name'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 422);
            }
        }

        // CRITICAL: Validate email if provided
        if (!empty($data['email']) && !filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
            return $this->error('Invalid email format', 422);
        }

        // CRITICAL: Validate phone if provided (basic check - digits, spaces, plus, hyphens)
        if (!empty($data['phone']) && !preg_match('/^[\d\s\+\-\(\)]{7,20}$/', $data['phone'])) {
            return $this->error('Invalid phone number format', 422);
        }

        $this->db->beginTransaction();
        try {
        if (CoreAccount::exists($this->db,(int)$payload['school_id'],'parents',$data['email']??'',true)) {
            $this->db->rollBack();
            return $this->error('This directory already contains this email. Review the existing record.',409);
        }
        // Generate parent ID
        $parentId = 'PAR' . date('Y') . str_pad(rand(1, 99999), 5, '0', STR_PAD_LEFT);

        $stmt = $this->db->prepare("
            INSERT INTO parents (
                parent_id, school_id, first_name, last_name, email, phone, 
                alternate_phone, id_number, occupation, employer, work_phone, 
                address, city, postal_code, preferred_contact, parent_code, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW())
        ");
        $stmt->execute([
            $parentId,
            $payload['school_id'],
            $data['first_name'],
            $data['last_name'],
            $data['email'] ?? null,
            $data['phone'] ?? null,
            $data['alternate_phone'] ?? null,
            $data['id_number'] ?? null,
            $data['occupation'] ?? null,
            $data['employer'] ?? null,
            $data['work_phone'] ?? null,
            $data['address'] ?? null,
            $data['city'] ?? null,
            $data['postal_code'] ?? null,
            $data['preferred_contact'] ?? 'email',
            $this->generateCode()
        ]);

        $id = $this->db->lastInsertId();
        $accountId=null;
        (new ContactSyncService($this->db))->sync((int)$payload['school_id'],(int)$payload['user_id'],'parent',(int)$id,$accountId,$data);
        $this->logAudit($payload['user_id'], 'parent_create', "Created parent: {$parentId}");
        (new DomainEventService($this->db))->append(
            (int)$payload['school_id'],(int)$payload['user_id'],'parent',(string)$id,'parent.created',
            ['parent_id'=>(int)$id,'user_id'=>$accountId?(int)$accountId:null,'source'=>'manual'],"parent:$id:created"
        );
        
        $this->db->commit();
        return ApiResponse::wrap(['id' => $id, 'parent_id' => $parentId], 'Parent created successfully', 201);
        } finally { if($this->db->inTransaction())$this->db->rollBack(); }
    }

    /**
     * Update parent
     */
    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('parents.update');
        if ($issue=CoreAccount::invalidContact($data)) return $this->error($issue,422);
        
        // Check if parent exists
        $stmt = $this->db->prepare("SELECT id,user_id FROM parents WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $parent = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$parent) {
            return $this->error('Parent not found', 404);
        }

        // CRITICAL: Validate email if provided
        if (!empty($data['email']) && !filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
            return $this->error('Invalid email format', 422);
        }

        // CRITICAL: Validate phone if provided
        if (!empty($data['phone']) && !preg_match('/^[\d\s\+\-\(\)]{7,20}$/', $data['phone'])) {
            return $this->error('Invalid phone number format', 422);
        }

        $fields = [];
        $values = [];

        $allowedFields = [
            'first_name', 'last_name', 'email', 'phone', 'alternate_phone',
            'id_number', 'occupation', 'employer', 'work_phone', 'address',
            'city', 'postal_code', 'preferred_contact', 'status', 'photo'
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

        $ownsTransaction = !$this->db->inTransaction();
        if ($ownsTransaction) $this->db->beginTransaction();
        try {
        if ($issue=SchoolMembership::checkTransition($this->db,$payload,'parent',(int)$id,$data)) {
            if ($ownsTransaction) $this->db->rollBack();
            return $issue;
        }


        $fields[] = "updated_at = NOW()";
        $values[] = $id;
        $values[] = $payload['school_id'];

        $stmt = $this->db->prepare("UPDATE parents SET " . implode(", ", $fields) . " WHERE id = ? AND school_id = ?");
        $stmt->execute($values);

        if (isset($data['status'])) SchoolMembership::holdInactive($this->db,$payload,'parent',(int)$id);
        (new ContactSyncService($this->db))->syncSourceRecord((int)$payload['school_id'], (int)$payload['user_id'], 'parent', (int)$id);
        $this->logAudit($payload['user_id'], 'parent_update', "Updated parent ID: {$id}");
        (new DomainEventService($this->db))->append(
            (int)$payload['school_id'],(int)$payload['user_id'],'parent',(string)$id,'parent.updated',
            ['parent_id'=>(int)$id,'changed_fields'=>array_values(array_keys($data))],
            'parent:'.$id.':updated:'.bin2hex(random_bytes(8))
        );
        if ($ownsTransaction) $this->db->commit();

        return $this->success(null, 'Parent updated successfully');
        } catch (Throwable $e) {
            if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    /**
     * Delete parent
     */
    public function destroy($id) {
        $payload = RBACMiddleware::requirePermission('parents.delete');
        
        $stmt = $this->db->prepare("SELECT * FROM parents WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $parent = $stmt->fetch();

        if (!$parent) {
            return $this->error('Parent not found', 404);
        }

        $ownsTransaction = !$this->db->inTransaction();
        if ($ownsTransaction) $this->db->beginTransaction();
        try {
        $stmt = $this->db->prepare("UPDATE parents SET status = 'inactive', updated_at = NOW() WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);

        SchoolMembership::holdInactive($this->db,$payload,'parent',(int)$id);
        (new ContactSyncService($this->db))->setSourceActive((int)$payload['school_id'], 'parent', (int)$id, false);
        $this->logAudit($payload['user_id'], 'parent_delete', "Deleted parent: {$parent['parent_id']}");
        (new DomainEventService($this->db))->append(
            (int)$payload['school_id'],(int)$payload['user_id'],'parent',(string)$id,'parent.archived',
            ['parent_id'=>(int)$id],'parent:'.$id.':archived:'.bin2hex(random_bytes(8))
        );
        if ($ownsTransaction) $this->db->commit();

        return $this->success(null, 'Parent deleted successfully');
        } catch (Throwable $e) {
            if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    /**
     * Get associations for a parent (referential integrity check)
     */
    public function getAssociations($id) {
        $payload = RBACMiddleware::requirePermission('parents.delete');
        
        $stmt = $this->db->prepare("SELECT * FROM parents WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $parent = $stmt->fetch();

        if (!$parent) {
            return $this->error('Parent not found', 404);
        }

        $associations = [];
        $warnings = [];
        $canDelete = true;

        // Check linked students
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM student_parents WHERE parent_id = ?");
        $stmt->execute([$id]);
        $studentCount = $stmt->fetch()['count'];
        if ($studentCount > 0) {
            $associations[] = ['label' => 'Linked Students', 'count' => (int)$studentCount];
            $warnings[] = "Parent is linked to {$studentCount} student(s) - links will be removed";
        }

        // Check if primary contact for any student
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM student_parents WHERE parent_id = ? AND is_primary = 1");
        $stmt->execute([$id]);
        $primaryCount = $stmt->fetch()['count'];
        if ($primaryCount > 0) {
            $associations[] = ['label' => 'Primary Contact For', 'count' => (int)$primaryCount];
            $warnings[] = "Parent is primary contact for {$primaryCount} student(s)";
        }

        // Check if emergency contact for any student
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM student_parents WHERE parent_id = ? AND is_emergency_contact = 1");
        $stmt->execute([$id]);
        $emergencyCount = $stmt->fetch()['count'];
        if ($emergencyCount > 0) {
            $associations[] = ['label' => 'Emergency Contact For', 'count' => (int)$emergencyCount];
            $warnings[] = "Parent is emergency contact for {$emergencyCount} student(s)";
        }

        // Check if financially responsible for any student
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM student_parents WHERE parent_id = ? AND financial_responsible = 1");
        $stmt->execute([$id]);
        $financialCount = $stmt->fetch()['count'];
        if ($financialCount > 0) {
            $associations[] = ['label' => 'Financially Responsible For', 'count' => (int)$financialCount];
            $warnings[] = "Parent is financially responsible for {$financialCount} student(s) - invoice assignments may be affected";
        }

        // Check payments made (via parent_id column)
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM payments WHERE parent_id = ?");
        $stmt->execute([$id]);
        $paymentsCount = $stmt->fetch()['count'];
        if ($paymentsCount > 0) {
            $associations[] = ['label' => 'Payments Made', 'count' => (int)$paymentsCount];
            $warnings[] = "Parent has made {$paymentsCount} payment(s) in the system";
        }

        // Check chat messages
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM chat_messages WHERE sender_id = ?");
        $stmt->execute([$parent['user_id'] ?? 0]);
        $messagesCount = $stmt->fetch()['count'];
        if ($messagesCount > 0) {
            $associations[] = ['label' => 'Chat Messages', 'count' => (int)$messagesCount];
        }

        return ApiResponse::wrap(['associations' => $associations,
            'warnings' => $warnings,
            'canDelete' => $canDelete,
            'totalAssociations' => array_sum(array_column($associations, 'count'))
        ]);
    }

    /**
     * Link parent to student
     */
    private function schoolPair(int $school, $parent, $student): bool {
        $query = $this->db->prepare('SELECT 1 FROM parents p JOIN students s ON s.school_id=p.school_id WHERE p.school_id=? AND p.id=? AND s.id=?');
        $query->execute([$school,$parent,$student]);
        return (bool)$query->fetchColumn();
    }

    public function linkStudent($parentId, $data) {
        $payload = RBACMiddleware::requirePermission('parents.update');
        
        if (empty($data['student_id']) || empty($data['relation'])) {
            return $this->error('student_id and relation are required', 400);
        }

        if (!$this->schoolPair($payload['school_id'],$parentId,$data['student_id'])) return ApiResponse::error('Access denied',403);
        $studentParentCode = $this->generateCode();
        $relationshipCode = $this->generateCode();

        $stmt = $this->db->prepare("
            INSERT INTO student_parents (student_id, parent_id, relation, is_primary, 
                is_emergency_contact, can_pickup, financial_responsible, student_parent_code, relationship_code)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON DUPLICATE KEY UPDATE 
                relation = VALUES(relation),
                is_primary = VALUES(is_primary),
                is_emergency_contact = VALUES(is_emergency_contact),
                can_pickup = VALUES(can_pickup),
                financial_responsible = VALUES(financial_responsible)
        ");
        
        $stmt->execute([
            $data['student_id'],
            $parentId,
            $data['relation'],
            $data['is_primary'] ?? 0,
            $data['is_emergency_contact'] ?? 0,
            $data['can_pickup'] ?? 1,
            $data['financial_responsible'] ?? 0,
            $studentParentCode,
            $relationshipCode
        ]);

        $this->logAudit($payload['user_id'], 'parent_student_linked', "Linked parent {$parentId} to student {$data['student_id']}");

        return $this->success(null, 'Student linked successfully');
    }

    /**
     * Unlink parent from student
     */
    public function unlinkStudent($parentId, $studentId) {
        $payload = RBACMiddleware::requirePermission('parents.update');
        
        if (!$this->schoolPair($payload['school_id'],$parentId,$studentId)) return ApiResponse::error('Access denied',403);
        $stmt = $this->db->prepare("DELETE FROM student_parents WHERE parent_id = ? AND student_id = ?");
        $stmt->execute([$parentId, $studentId]);

        $this->logAudit($payload['user_id'], 'parent_student_unlinked', "Unlinked parent {$parentId} from student {$studentId}");

        return $this->success(null, 'Student unlinked successfully');
    }

    /**
     * Get parent's linked students
     */
    public function getStudents($parentId) {
        $payload = RBACMiddleware::requirePermission('parents.view');
        
        return ApiResponse::wrap($this->linkedStudents($payload, $parentId), 'parents');
    }

    private function linkedStudents(array $actor, $parentId): array {
        $stmt = $this->db->prepare("SELECT st.id,st.student_id,st.student_code,st.first_name,st.last_name,st.grade,
            st.status,sp.relation,sp.is_primary,sp.is_emergency_contact,sp.can_pickup,sp.financial_responsible,c.name AS class_name
            FROM students st JOIN student_parents sp ON st.id=sp.student_id
            JOIN parents p ON p.id=sp.parent_id AND p.school_id=st.school_id
            LEFT JOIN classes c ON st.class_id=c.id AND c.school_id=st.school_id
            WHERE p.id=? AND p.school_id=? AND (?<>'parent' OR p.user_id=?)
            ORDER BY st.last_name,st.first_name");
        $stmt->execute([$parentId,$actor['school_id'],$actor['role'],$actor['user_id']]);
        return $stmt->fetchAll();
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
