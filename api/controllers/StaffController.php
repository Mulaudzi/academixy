<?php
/**
 * Staff Controller
 * Handles all non-teaching staff operations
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
        $types = "";

        if ($schoolId) {
            $where .= " AND st.school_id = ?";
            $bindParams[] = $schoolId;
            $types .= "i";
        }

        if ($search) {
            $where .= " AND (st.first_name LIKE ? OR st.last_name LIKE ? OR st.email LIKE ? OR st.employee_id LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindParams = array_merge($bindParams, [$searchTerm, $searchTerm, $searchTerm, $searchTerm]);
            $types .= "ssss";
        }

        if ($department) {
            $where .= " AND st.department = ?";
            $bindParams[] = $department;
            $types .= "s";
        }

        // Count
        $countSql = "SELECT COUNT(*) as total FROM staff st {$where}";
        $countStmt = $this->db->prepare($countSql);
        if (!empty($bindParams)) {
            $countStmt->bind_param($types, ...$bindParams);
        }
        $countStmt->execute();
        $total = $countStmt->get_result()->fetch_assoc()['total'];

        // Get staff
        $sql = "SELECT st.*, s.name as school_name
                FROM staff st
                LEFT JOIN schools s ON st.school_id = s.id
                {$where}
                ORDER BY st.last_name, st.first_name
                LIMIT ? OFFSET ?";
        
        $bindParams[] = $limit;
        $bindParams[] = $offset;
        $types .= "ii";

        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$bindParams);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $staff = [];
        while ($row = $result->fetch_assoc()) {
            $staff[] = $row;
        }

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
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $staff = $stmt->get_result()->fetch_assoc();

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
        $stmt->bind_param("sisssssssssdsssssss",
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
        );

        if ($stmt->execute()) {
            $id = $this->db->insert_id;
            $this->logAudit('staff.created', 'staff', $id);
            return $this->show($id);
        }

        return $this->error('Failed to create staff member: ' . $this->db->error, 500);
    }

    public function update($id, $data) {
        $this->rbac->requirePermission('staff.update');
        
        $stmt = $this->db->prepare("SELECT id FROM staff WHERE id = ?");
        $stmt->bind_param("i", $id);
        $stmt->execute();
        if (!$stmt->get_result()->fetch_assoc()) {
            return $this->error('Staff member not found', 404);
        }

        $fields = [];
        $values = [];
        $types = "";

        $allowedFields = [
            'first_name', 'last_name', 'email', 'phone', 'id_number', 'date_of_birth',
            'gender', 'department', 'position', 'salary', 'contract_type', 'bank_name',
            'bank_account', 'tax_number', 'address', 'status', 'photo'
        ];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
                $types .= $field === 'salary' ? "d" : "s";
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $values[] = $id;
        $types .= "i";

        $sql = "UPDATE staff SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$values);

        if ($stmt->execute()) {
            $this->logAudit('staff.updated', 'staff', $id);
            return $this->show($id);
        }

        return $this->error('Failed to update staff member', 500);
    }

    public function destroy($id) {
        $this->rbac->requirePermission('staff.delete');
        
        $stmt = $this->db->prepare("DELETE FROM staff WHERE id = ?");
        $stmt->bind_param("i", $id);

        if ($stmt->execute()) {
            $this->logAudit('staff.deleted', 'staff', $id);
            return $this->success(null, 'Staff member deleted successfully');
        }

        return $this->error('Failed to delete staff member', 500);
    }

    public function getDepartments($schoolId) {
        $sql = "SELECT DISTINCT department FROM staff WHERE school_id = ? AND department IS NOT NULL ORDER BY department";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $schoolId);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $departments = [];
        while ($row = $result->fetch_assoc()) {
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
        $stmt->bind_param("issis", $userId, $action, $entityType, $entityId, $ip);
        $stmt->execute();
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
