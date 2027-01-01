<?php
/**
 * Staff Controller
 * Handles all non-teaching staff operations - PDO version
 */

require_once __DIR__.'/../services/SchoolMembership.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../services/SchoolAuditAccess.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/IdentifierService.php';require_once __DIR__ . '/../middleware/RBACMiddleware.php';

require_once __DIR__.'/../services/CoreAccount.php';
require_once __DIR__.'/../services/ContactSyncService.php';
require_once __DIR__.'/../services/DomainEventService.php';
class StaffController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    public function index($params = []) {
        $actor = RBACMiddleware::requirePermission('staff.view');
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $search = isset($params['search']) ? trim($params['search']) : '';
        $schoolId = (int)$actor['school_id'];
        $department = isset($params['department']) ? trim($params['department']) : '';

        $where = "WHERE 1=1";
        if($actor['role']==='staff')$where.=" AND st.user_id=".(int)$actor['user_id'];
        $bindParams = [];

        $where .= " AND st.school_id = ?";
        $bindParams[] = $schoolId;

        if ($search) {
            $where .= " AND (st.first_name LIKE ? OR st.last_name LIKE ? OR st.email LIKE ? OR st.employee_id LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindParams[] = $searchTerm;
            $bindParams[] = $searchTerm;
            $bindParams[] = $searchTerm;
            $bindParams[] = $searchTerm;
        }

        if ($department) {
            $where .= " AND st.department = ?";
            $bindParams[] = $department;
        }

        // Count
        $countSql = "SELECT COUNT(*) as total FROM staff st {$where}";
        $countStmt = $this->db->prepare($countSql);
        $countStmt->execute($bindParams);
        $total = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];

        // Get staff
        $sql = "SELECT st.*, s.name as school_name
                FROM staff st
                LEFT JOIN schools s ON st.school_id = s.id
                {$where}
                ORDER BY st.last_name, st.first_name
                LIMIT {$limit} OFFSET {$offset}";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $staff = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::paginated(
            ApiResponse::wrap($staff, 'staff'),
            $total,
            $page,
            $limit
        );
    }

    public function show($id, $schoolId = null) {
        $actor = RBACMiddleware::requirePermission('staff.view');
        $sql = "SELECT st.*, s.name as school_name
                FROM staff st
                LEFT JOIN schools s ON st.school_id = s.id
                WHERE st.id = ? AND st.school_id = ? AND (? <> 'staff' OR st.user_id = ?)";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id, (int)$actor['school_id'], $actor['role'], (int)$actor['user_id']]);
        
        $staff = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$staff) {
            return $this->error('Staff member not found', 404);
        }

        return ApiResponse::wrap($staff, 'staff');
    }

    public function store($data) {
        $actor = RBACMiddleware::requirePermission('staff.create');
        if ($issue=CoreAccount::invalidContact($data)) return $this->error($issue,422);
        
        $required = ['first_name', 'last_name'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        // Validate department if provided - must not be empty if set
        if (isset($data['department']) && trim($data['department']) === '') {
            return $this->error('Department cannot be empty', 400);
        }

        $employeeId = 'STF' . date('Y') . strtoupper(bin2hex(random_bytes(5)));

        $this->db->beginTransaction();
        try {
        if (CoreAccount::exists($this->db,(int)$actor['school_id'],'staff',$data['email']??'',true)) {
            $this->db->rollBack();
            return $this->error('This directory already contains this email. Review the existing record.',409);
        }
        $sql = "INSERT INTO staff (employee_id, school_id, first_name, last_name, email, phone, 
                id_number, date_of_birth, gender, department, position, salary, hire_date, 
                contract_type, bank_name, bank_account, tax_number, address, staff_code, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $employeeId,
            $actor['school_id'],
            $data['first_name'],
            $data['last_name'],
            $data['email'] ?? null,
            $data['phone'] ?? null,
            $data['id_number'] ?? null,
            $data['date_of_birth'] ?? null,
            $data['gender'] ?? null,
            $data['department'] ?? null,
            $data['position'] ?? null,
            $data['salary'] ?? 0,
            $data['hire_date'] ?? date('Y-m-d'),
            $data['contract_type'] ?? 'permanent',
            $data['bank_name'] ?? null,
            $data['bank_account'] ?? null,
            $data['tax_number'] ?? null,
            $data['address'] ?? null,
            $this->generateCode(),
            $data['status'] ?? 'active'
        ]);

        $id = $this->db->lastInsertId();
        $userId=null;
        (new ContactSyncService($this->db))->sync((int)$actor['school_id'],(int)$actor['user_id'],'staff',(int)$id,$userId,$data);
        (new DomainEventService($this->db))->append(
            (int)$actor['school_id'],(int)$actor['user_id'],'staff',(string)$id,'staff.created',
            ['staff_id'=>(int)$id,'user_id'=>$userId?(int)$userId:null,'source'=>'manual'],"staff:$id:created"
        );
        $this->db->commit();
        if ($id) {
            $this->logAudit('staff.created', 'staff', $id);
            return $this->show($id);
        }

        return $this->error('Failed to create staff member', 500);
        } finally { if($this->db->inTransaction())$this->db->rollBack(); }
    }

    public function update($id, $data) {
        $actor = RBACMiddleware::requirePermission('staff.update');
        if ($issue=CoreAccount::invalidContact($data)) return $this->error($issue,422);
        $schoolId = (int)$actor['school_id'];
        
        $stmt = $this->db->prepare("SELECT id,user_id FROM staff WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $schoolId]);
        $staff = $stmt->fetch(PDO::FETCH_ASSOC);
        if (!$staff) {
            return $this->error('Staff member not found or does not belong to your school', 403);
        }

        $fields = [];
        $values = [];

        $allowedFields = [
            'first_name', 'last_name', 'email', 'phone', 'id_number', 'date_of_birth',
            'gender', 'department', 'position', 'salary', 'contract_type', 'bank_name',
            'bank_account', 'tax_number', 'address', 'hire_date', 'status', 'photo'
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
        if ($issue=SchoolMembership::checkTransition($this->db,$actor,'staff',(int)$id,$data)) {
            if ($ownsTransaction) $this->db->rollBack();
            return $issue;
        }


        $values[] = $id;
        $values[] = $schoolId;

        $sql = "UPDATE staff SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ? AND school_id = ?";
        $stmt = $this->db->prepare($sql);

        if ($stmt->execute($values)) {
            if (isset($data['status'])) SchoolMembership::holdInactive($this->db,$actor,'staff',(int)$id);
            (new ContactSyncService($this->db))->syncSourceRecord($schoolId, (int)$actor['user_id'], 'staff', (int)$id);
            $this->logAudit('staff.updated', 'staff', $id);
            (new DomainEventService($this->db))->append(
                $schoolId,(int)$actor['user_id'],'staff',(string)$id,'staff.updated',
                ['staff_id'=>(int)$id,'changed_fields'=>array_values(array_keys($data))],
                'staff:'.$id.':updated:'.bin2hex(random_bytes(8))
            );
            if ($ownsTransaction) $this->db->commit();
            return $this->show($id, $schoolId);
        }

        if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
        return $this->error('Failed to update staff member', 500);
        } catch (Throwable $e) {
            if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    public function destroy($id, $schoolId = null) {
        $actor = RBACMiddleware::requirePermission('staff.delete');
        $schoolId = (int)$actor['school_id'];
        $find = $this->db->prepare('SELECT id FROM staff WHERE id=? AND school_id=?');
        $find->execute([$id, $schoolId]);
        if (!$find->fetchColumn()) return $this->error('Staff member not found', 404);
        $ownsTransaction = !$this->db->inTransaction();
        if ($ownsTransaction) $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("UPDATE staff SET status='inactive',updated_at=NOW() WHERE id=? AND school_id=?");
            $stmt->execute([$id, $schoolId]);
            SchoolMembership::holdInactive($this->db,$actor,'staff',(int)$id);
            (new ContactSyncService($this->db))->setSourceActive($schoolId, 'staff', (int)$id, false);
            $this->logAudit('staff.deleted', 'staff', $id);
            (new DomainEventService($this->db))->append(
                $schoolId,(int)$actor['user_id'],'staff',(string)$id,'staff.archived',
                ['staff_id'=>(int)$id],'staff:'.$id.':archived:'.bin2hex(random_bytes(8))
            );
            if ($ownsTransaction) $this->db->commit();
            return $this->success(null, 'Staff member archived successfully');
        } catch (Throwable $e) {
            if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    public function getAssociations($id) {
        $actor = RBACMiddleware::requirePermission('staff.view');
        if ($actor['role'] === 'staff') return $this->error('School administration access required.', 403);
        
        $stmt = $this->db->prepare("SELECT * FROM staff WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, (int)$actor['school_id']]);
        $staff = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$staff) {
            return $this->error('Staff member not found', 404);
        }

        $associations = [];
        $warnings = [];
        $canDelete = true;

        // Check transport assignments (if driver) - use transport_vehicles table
        try {
            $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM transport_vehicles WHERE driver_name = CONCAT(?, ' ', ?)");
            $stmt->execute([$staff['first_name'], $staff['last_name']]);
            $vehicleCount = $stmt->fetch(PDO::FETCH_ASSOC)['count'];
            if ($vehicleCount > 0) {
                $associations[] = ['label' => 'Assigned Vehicles', 'count' => (int)$vehicleCount];
                $warnings[] = "Staff is assigned as driver for {$vehicleCount} vehicle(s)";
                $canDelete = false;
            }
        } catch (Exception $e) {
            // Table may not exist, skip this check
        }

        // Check library issues (if librarian)
        try {
            $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM library_issues WHERE issued_by = ?");
            $stmt->execute([$staff['user_id'] ?? 0]);
            $libraryCount = $stmt->fetch(PDO::FETCH_ASSOC)['count'];
            if ($libraryCount > 0) {
                $associations[] = ['label' => 'Library Issues', 'count' => (int)$libraryCount];
                $warnings[] = "Staff has processed {$libraryCount} library issue(s)";
            }
        } catch (Exception $e) {
            // Table may not exist, skip this check
        }

        if (SchoolAuditAccess::allows($actor)) {
            $stmt = $this->db->prepare("SELECT COUNT(*) FROM audit_logs WHERE user_id = ? AND school_id = ?");
            $stmt->execute([$staff['user_id'] ?? 0, $actor['school_id']]);
            $auditCount = (int)$stmt->fetchColumn();
            if ($auditCount > 0) $associations[] = ['label' => 'Audit Log Entries', 'count' => $auditCount];
        }

        return ApiResponse::wrap(['associations' => $associations,
            'warnings' => $warnings,
            'canDelete' => $canDelete,
            'totalAssociations' => array_sum(array_column($associations, 'count'))
        ]);
    }

    public function getDepartments($schoolId) {
        $sql = "SELECT DISTINCT department FROM staff WHERE school_id = ? AND department IS NOT NULL ORDER BY department";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId]);
        
        $departments = [];
        while ($row = $stmt->fetch(PDO::FETCH_ASSOC)) {
            $departments[] = $row['department'];
        }

        return ApiResponse::wrap($departments, 'staff');
    }

    public function checkAssociations($id) {
        return $this->getAssociations($id);
    }

    private function logAudit($action, $entityType, $entityId) {
        // Generate unique identifier (13 characters: alphanumeric)
        $logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
        
        $user = AuthMiddleware::authenticate();
        $userId = $user ? $user['user_id'] : null;
        
        $stmt = $this->db->prepare(
            "INSERT INTO audit_logs (log_code, user_id, action, entity_type, entity_id, ip_address) VALUES (?, ?, ?, ?, ?, ?)"
        );
        $ip = $_SERVER['REMOTE_ADDR'] ?? null;
        $stmt->execute([$logCode, $userId, $action, $entityType, $entityId, $ip]);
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
