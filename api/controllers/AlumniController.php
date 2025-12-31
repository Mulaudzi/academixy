<?php
/**
 * Alumni Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class AlumniController {
    private $db;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->rbac = new RBACMiddleware();
    }

    public function index($params = []) {
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $search = isset($params['search']) ? trim($params['search']) : '';
        $graduationYear = isset($params['graduation_year']) ? (int)$params['graduation_year'] : null;

        $where = "WHERE 1=1";
        $bindParams = [];
        $types = "";

        if ($search) {
            $where .= " AND (first_name LIKE ? OR last_name LIKE ? OR email LIKE ? OR current_employer LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindParams = array_merge($bindParams, [$searchTerm, $searchTerm, $searchTerm, $searchTerm]);
            $types .= "ssss";
        }

        if ($graduationYear) {
            $where .= " AND graduation_year = ?";
            $bindParams[] = $graduationYear;
            $types .= "i";
        }

        $countSql = "SELECT COUNT(*) as total FROM alumni {$where}";
        $countStmt = $this->db->prepare($countSql);
        if (!empty($bindParams)) {
            $countStmt->bind_param($types, ...$bindParams);
        }
        $countStmt->execute();
        $total = $countStmt->get_result()->fetch_assoc()['total'];

        $sql = "SELECT * FROM alumni {$where} ORDER BY graduation_year DESC, last_name LIMIT ? OFFSET ?";
        $bindParams[] = $limit;
        $bindParams[] = $offset;
        $types .= "ii";

        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$bindParams);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $alumni = [];
        while ($row = $result->fetch_assoc()) {
            $alumni[] = $row;
        }

        return $this->success([
            'alumni' => $alumni,
            'pagination' => ['total' => $total, 'page' => $page, 'limit' => $limit, 'pages' => ceil($total / $limit)]
        ]);
    }

    public function show($id) {
        $sql = "SELECT * FROM alumni WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $alumni = $stmt->get_result()->fetch_assoc();

        if (!$alumni) {
            return $this->error('Alumni not found', 404);
        }

        return $this->success($alumni);
    }

    public function store($data) {
        $this->rbac->requirePermission('alumni.create');
        
        $sql = "INSERT INTO alumni (school_id, student_id, first_name, last_name, email, phone, graduation_year, class_name, current_occupation, current_employer, higher_education, achievements, linkedin_url, address, city, country)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("iissssississssss",
            $data['school_id'],
            $data['student_id'] ?? null,
            $data['first_name'],
            $data['last_name'],
            $data['email'] ?? null,
            $data['phone'] ?? null,
            $data['graduation_year'],
            $data['class_name'] ?? null,
            $data['current_occupation'] ?? null,
            $data['current_employer'] ?? null,
            $data['higher_education'] ?? null,
            $data['achievements'] ?? null,
            $data['linkedin_url'] ?? null,
            $data['address'] ?? null,
            $data['city'] ?? null,
            $data['country'] ?? null
        );

        if ($stmt->execute()) {
            return $this->show($this->db->insert_id);
        }

        return $this->error('Failed to create alumni record', 500);
    }

    public function update($id, $data) {
        $this->rbac->requirePermission('alumni.update');
        
        $fields = [];
        $values = [];
        $types = "";

        $allowedFields = ['first_name', 'last_name', 'email', 'phone', 'current_occupation', 'current_employer', 'higher_education', 'achievements', 'linkedin_url', 'address', 'city', 'country', 'is_verified', 'newsletter_subscribed'];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
                $types .= in_array($field, ['is_verified', 'newsletter_subscribed']) ? "i" : "s";
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $values[] = $id;
        $types .= "i";

        $sql = "UPDATE alumni SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$values);

        if ($stmt->execute()) {
            return $this->show($id);
        }

        return $this->error('Failed to update alumni record', 500);
    }

    public function getStats($schoolId) {
        $sql = "SELECT 
                COUNT(*) as total_alumni,
                COUNT(CASE WHEN is_verified = 1 THEN 1 END) as verified_count,
                COUNT(CASE WHEN newsletter_subscribed = 1 THEN 1 END) as newsletter_count,
                MIN(graduation_year) as earliest_year,
                MAX(graduation_year) as latest_year
                FROM alumni WHERE school_id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $schoolId);
        $stmt->execute();
        $stats = $stmt->get_result()->fetch_assoc();

        // Get by year
        $sql = "SELECT graduation_year, COUNT(*) as count FROM alumni WHERE school_id = ? GROUP BY graduation_year ORDER BY graduation_year DESC LIMIT 10";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $schoolId);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $byYear = [];
        while ($row = $result->fetch_assoc()) {
            $byYear[] = $row;
        }
        $stats['by_year'] = $byYear;

        return $this->success($stats);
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
