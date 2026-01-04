<?php
/**
 * Staff Controller
 * Handles all non-teaching staff operations - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class StaffController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
        $this->rbac = new RBACMiddleware();
    }

    public function index($params = []) {
        $this->rbac->requirePermission('staff.view');
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $search = isset($params['search']) ? trim($params['search']) : '';
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;
        $department = isset($params['department']) ? trim($params['department']) : '';

        $where = "WHERE 1=1";
        $bindParams = [];

        if ($schoolId) {
            $where .= " AND st.school_id = ?";
            $bindParams[] = $schoolId;
        }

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

        return $this->success([
            'staff' => $staff,
            'pagination' => [
                'total' => $total,
                'page' => $page,
                'limit' => $limit,
                'pages' => ceil($total / $limit)
            ]
        ], 'Staff retrieved successfully');
    }

    public function show($id) {
        $this->rbac->requirePermission('staff.view');
        
        $sql = "SELECT st.*, s.name as school_name
                FROM staff st
                LEFT JOIN schools s ON st.school_id = s.id
                WHERE st.id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id]);
        $staff = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$staff) {
            return $this->error('Staff member not found', 404);
        }

        return $this->success($staff, 'Staff member retrieved successfully');
    }

    public function store($data) {
        $this->rbac->requirePermission('staff.create');
        
        $required = ['first_name', 'last_name', 'school_id'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        $employeeId = 'STF' . date('Y') . str_pad(rand(1, 99999), 5, '0', STR_PAD_LEFT);

        $sql = "INSERT INTO staff (employee_id, school_id, first_name, last_name, email, phone, 
                id_number, date_of_birth, gender, department, position, salary, hire_date, 
                contract_type, bank_name, bank_account, tax_number, address, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $employeeId,
            $data['school_id'],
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
            $data['status'] ?? 'active'
        ]);

        $id = $this->db->lastInsertId();
        if ($id) {
            $this->logAudit('staff.created', 'staff', $id);
            return $this->show($id);
        }

        return $this->error('Failed to create staff member', 500);
    }

    public function update($id, $data) {
        $this->rbac->requirePermission('staff.update');
        
        $stmt = $this->db->prepare("SELECT id FROM staff WHERE id = ?");
        $stmt->execute([$id]);
        if (!$stmt->fetch()) {
            return $this->error('Staff member not found', 404);
        }

        $fields = [];
        $values = [];

        $allowedFields = [
            'first_name', 'last_name', 'email', 'phone', 'id_number', 'date_of_birth',
            'gender', 'department', 'position', 'salary', 'contract_type', 'bank_name',
            'bank_account', 'tax_number', 'address', 'status', 'photo'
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

        $sql = "UPDATE staff SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);

        if ($stmt->execute($values)) {
            $this->logAudit('staff.updated', 'staff', $id);
            return $this->show($id);
        }

        return $this->error('Failed to update staff member', 500);
    }

    public function destroy($id) {
        $this->rbac->requirePermission('staff.delete');
        
        $stmt = $this->db->prepare("DELETE FROM staff WHERE id = ?");

        if ($stmt->execute([$id])) {
            $this->logAudit('staff.deleted', 'staff', $id);
            return $this->success(null, 'Staff member deleted successfully');
        }

        return $this->error('Failed to delete staff member', 500);
    }

    public function getAssociations($id) {
        $this->rbac->requirePermission('staff.view');
        
        $stmt = $this->db->prepare("SELECT * FROM staff WHERE id = ?");
        $stmt->execute([$id]);
        $staff = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$staff) {
            return $this->error('Staff member not found', 404);
        }

        $associations = [];
        $warnings = [];
        $canDelete = true;

        // Check transport assignments (if driver)
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM vehicles WHERE driver_id = ?");
        $stmt->execute([$id]);
        $vehicleCount = $stmt->fetch(PDO::FETCH_ASSOC)['count'];
        if ($vehicleCount > 0) {
            $associations[] = ['label' => 'Assigned Vehicles', 'count' => (int)$vehicleCount];
            $warnings[] = "Staff is assigned as driver for {$vehicleCount} vehicle(s)";
            $canDelete = false; // Cannot delete if assigned to vehicles
        }

        // Check library transactions (if librarian)
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM library_transactions WHERE issued_by = ?");
        $stmt->execute([$staff['user_id'] ?? 0]);
        $libraryCount = $stmt->fetch(PDO::FETCH_ASSOC)['count'];
        if ($libraryCount > 0) {
            $associations[] = ['label' => 'Library Transactions', 'count' => (int)$libraryCount];
            $warnings[] = "Staff has processed {$libraryCount} library transaction(s)";
        }

        // Check inventory management
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM inventory_transactions WHERE processed_by = ?");
        $stmt->execute([$staff['user_id'] ?? 0]);
        $inventoryCount = $stmt->fetch(PDO::FETCH_ASSOC)['count'];
        if ($inventoryCount > 0) {
            $associations[] = ['label' => 'Inventory Transactions', 'count' => (int)$inventoryCount];
            $warnings[] = "Staff has processed {$inventoryCount} inventory transaction(s)";
        }

        // Check maintenance requests handled
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM maintenance_requests WHERE assigned_to = ?");
        $stmt->execute([$id]);
        $maintenanceCount = $stmt->fetch(PDO::FETCH_ASSOC)['count'];
        if ($maintenanceCount > 0) {
            $associations[] = ['label' => 'Maintenance Requests', 'count' => (int)$maintenanceCount];
            $warnings[] = "Staff is assigned to {$maintenanceCount} maintenance request(s)";
        }

        // Check audit logs
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM audit_logs WHERE user_id = ?");
        $stmt->execute([$staff['user_id'] ?? 0]);
        $auditCount = $stmt->fetch(PDO::FETCH_ASSOC)['count'];
        if ($auditCount > 0) {
            $associations[] = ['label' => 'Audit Log Entries', 'count' => (int)$auditCount];
        }

        return $this->success([
            'associations' => $associations,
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

        return $this->success($departments, 'Departments retrieved successfully');
    }

    private function logAudit($action, $entityType, $entityId) {
        $user = $this->auth->authenticate();
        $userId = $user ? $user['user_id'] : null;
        
        $stmt = $this->db->prepare(
            "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, ip_address) VALUES (?, ?, ?, ?, ?)"
        );
        $ip = $_SERVER['REMOTE_ADDR'] ?? null;
        $stmt->execute([$userId, $action, $entityType, $entityId, $ip]);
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
