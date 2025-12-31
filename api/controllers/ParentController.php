<?php
/**
 * Parent Controller
 * Handles all parent-related operations including linking to students
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class ParentController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
        $this->rbac = new RBACMiddleware();
    }

    /**
     * Get all parents with pagination and filtering
     */
    public function index($params = []) {
        $this->rbac->requirePermission('parents.view');
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $search = isset($params['search']) ? trim($params['search']) : '';
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;

        $where = "WHERE 1=1";
        $bindParams = [];
        $types = "";

        if ($schoolId) {
            $where .= " AND p.school_id = ?";
            $bindParams[] = $schoolId;
            $types .= "i";
        }

        if ($search) {
            $where .= " AND (p.first_name LIKE ? OR p.last_name LIKE ? OR p.email LIKE ? OR p.phone LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindParams = array_merge($bindParams, [$searchTerm, $searchTerm, $searchTerm, $searchTerm]);
            $types .= "ssss";
        }

        // Get total count
        $countSql = "SELECT COUNT(*) as total FROM parents p {$where}";
        $countStmt = $this->db->prepare($countSql);
        if (!empty($bindParams)) {
            $countStmt->bind_param($types, ...$bindParams);
        }
        $countStmt->execute();
        $total = $countStmt->get_result()->fetch_assoc()['total'];

        // Get parents with linked children count
        $sql = "SELECT p.*, 
                (SELECT COUNT(*) FROM student_parents sp WHERE sp.parent_id = p.id) as children_count,
                s.name as school_name
                FROM parents p
                LEFT JOIN schools s ON p.school_id = s.id
                {$where}
                ORDER BY p.last_name, p.first_name
                LIMIT ? OFFSET ?";
        
        $bindParams[] = $limit;
        $bindParams[] = $offset;
        $types .= "ii";

        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$bindParams);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $parents = [];
        while ($row = $result->fetch_assoc()) {
            $parents[] = $row;
        }

        return $this->success([
            'parents' => $parents,
            'pagination' => [
                'total' => $total,
                'page' => $page,
                'limit' => $limit,
                'pages' => ceil($total / $limit)
            ]
        ], 'Parents retrieved successfully');
    }

    /**
     * Get single parent by ID with linked students
     */
    public function show($id) {
        $this->rbac->requirePermission('parents.view');
        
        $sql = "SELECT p.*, s.name as school_name
                FROM parents p
                LEFT JOIN schools s ON p.school_id = s.id
                WHERE p.id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $parent = $stmt->get_result()->fetch_assoc();

        if (!$parent) {
            return $this->error('Parent not found', 404);
        }

        // Get linked students
        $sql = "SELECT st.*, sp.relation, sp.is_primary, sp.is_emergency_contact, 
                sp.can_pickup, sp.financial_responsible, c.name as class_name
                FROM students st
                INNER JOIN student_parents sp ON st.id = sp.student_id
                LEFT JOIN classes c ON st.class_id = c.id
                WHERE sp.parent_id = ?
                ORDER BY st.last_name, st.first_name";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $students = [];
        while ($row = $result->fetch_assoc()) {
            $students[] = $row;
        }
        $parent['students'] = $students;

        return $this->success($parent, 'Parent retrieved successfully');
    }

    /**
     * Create new parent
     */
    public function store($data) {
        $this->rbac->requirePermission('parents.create');
        
        // Validate required fields
        $required = ['first_name', 'last_name', 'school_id'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        // Validate email if provided
        if (!empty($data['email']) && !filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
            return $this->error('Invalid email format', 400);
        }

        // Generate parent ID
        $parentId = 'PAR' . date('Y') . str_pad(rand(1, 99999), 5, '0', STR_PAD_LEFT);

        $sql = "INSERT INTO parents (parent_id, school_id, first_name, last_name, email, phone, 
                alternate_phone, id_number, occupation, employer, work_phone, address, city, 
                postal_code, preferred_contact, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("sissssssssssssss",
            $parentId,
            $data['school_id'],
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
            $data['status'] ?? 'active'
        );

        if ($stmt->execute()) {
            $id = $this->db->insert_id;
            $this->logAudit('parent.created', 'parent', $id);
            return $this->show($id);
        }

        return $this->error('Failed to create parent: ' . $this->db->error, 500);
    }

    /**
     * Update parent
     */
    public function update($id, $data) {
        $this->rbac->requirePermission('parents.update');
        
        // Check if parent exists
        $stmt = $this->db->prepare("SELECT id FROM parents WHERE id = ?");
        $stmt->bind_param("i", $id);
        $stmt->execute();
        if (!$stmt->get_result()->fetch_assoc()) {
            return $this->error('Parent not found', 404);
        }

        $fields = [];
        $values = [];
        $types = "";

        $allowedFields = [
            'first_name', 'last_name', 'email', 'phone', 'alternate_phone',
            'id_number', 'occupation', 'employer', 'work_phone', 'address',
            'city', 'postal_code', 'preferred_contact', 'status', 'photo'
        ];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
                $types .= "s";
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $values[] = $id;
        $types .= "i";

        $sql = "UPDATE parents SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$values);

        if ($stmt->execute()) {
            $this->logAudit('parent.updated', 'parent', $id);
            return $this->show($id);
        }

        return $this->error('Failed to update parent', 500);
    }

    /**
     * Delete parent
     */
    public function destroy($id) {
        $this->rbac->requirePermission('parents.delete');
        
        $stmt = $this->db->prepare("DELETE FROM parents WHERE id = ?");
        $stmt->bind_param("i", $id);

        if ($stmt->execute()) {
            $this->logAudit('parent.deleted', 'parent', $id);
            return $this->success(null, 'Parent deleted successfully');
        }

        return $this->error('Failed to delete parent', 500);
    }

    /**
     * Link parent to student
     */
    public function linkStudent($parentId, $data) {
        $this->rbac->requirePermission('parents.update');
        
        if (empty($data['student_id']) || empty($data['relation'])) {
            return $this->error('student_id and relation are required', 400);
        }

        $sql = "INSERT INTO student_parents (student_id, parent_id, relation, is_primary, 
                is_emergency_contact, can_pickup, financial_responsible)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE 
                relation = VALUES(relation),
                is_primary = VALUES(is_primary),
                is_emergency_contact = VALUES(is_emergency_contact),
                can_pickup = VALUES(can_pickup),
                financial_responsible = VALUES(financial_responsible)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("iissiii",
            $data['student_id'],
            $parentId,
            $data['relation'],
            $data['is_primary'] ?? false,
            $data['is_emergency_contact'] ?? false,
            $data['can_pickup'] ?? true,
            $data['financial_responsible'] ?? false
        );

        if ($stmt->execute()) {
            $this->logAudit('parent.student_linked', 'student_parents', $parentId);
            return $this->success(null, 'Student linked successfully');
        }

        return $this->error('Failed to link student', 500);
    }

    /**
     * Unlink parent from student
     */
    public function unlinkStudent($parentId, $studentId) {
        $this->rbac->requirePermission('parents.update');
        
        $stmt = $this->db->prepare("DELETE FROM student_parents WHERE parent_id = ? AND student_id = ?");
        $stmt->bind_param("ii", $parentId, $studentId);

        if ($stmt->execute()) {
            $this->logAudit('parent.student_unlinked', 'student_parents', $parentId);
            return $this->success(null, 'Student unlinked successfully');
        }

        return $this->error('Failed to unlink student', 500);
    }

    /**
     * Get parent's linked students
     */
    public function getStudents($parentId) {
        $this->rbac->requirePermission('parents.view');
        
        $sql = "SELECT st.*, sp.relation, sp.is_primary, sp.is_emergency_contact,
                sp.can_pickup, sp.financial_responsible, c.name as class_name
                FROM students st
                INNER JOIN student_parents sp ON st.id = sp.student_id
                LEFT JOIN classes c ON st.class_id = c.id
                WHERE sp.parent_id = ?
                ORDER BY st.last_name, st.first_name";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $parentId);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $students = [];
        while ($row = $result->fetch_assoc()) {
            $students[] = $row;
        }

        return $this->success($students, 'Students retrieved successfully');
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
