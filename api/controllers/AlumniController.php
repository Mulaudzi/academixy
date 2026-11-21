<?php
/**
 * Alumni Controller - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class AlumniController {
    private $db;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
    }

    public function index($params = []) {
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $search = isset($params['search']) ? trim($params['search']) : '';
        $graduationYear = isset($params['graduation_year']) ? (int)$params['graduation_year'] : null;

        $where = "WHERE 1=1";
        $bindParams = [];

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
        $sql = "SELECT * FROM alumni WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id]);
        $alumni = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$alumni) {
            return $this->error('Alumni not found', 404);
        }

        return ApiResponse::wrap($alumni, 'alumni');
    }

    public function store($data) {
        RBACMiddleware::requirePermission('alumni.create');
        
        $sql = "INSERT INTO alumni (school_id, student_id, first_name, last_name, email, phone, graduation_year, class_name, alumni_code, current_occupation, current_employer, higher_education, achievements, linkedin_url, address, city, country)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $data['school_id'],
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
        if ($insertId) {
            return $this->show($insertId);
        }

        return $this->error('Failed to create alumni record', 500);
    }

    public function update($id, $data) {
        RBACMiddleware::requirePermission('alumni.update');
        
        $fields = [];
        $values = [];

        $allowedFields = ['graduation_year', 'first_name', 'last_name', 'email', 'phone', 'current_occupation', 'current_employer', 'higher_education', 'achievements', 'linkedin_url', 'address', 'city', 'country', 'is_verified', 'newsletter_subscribed'];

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

        $sql = "UPDATE alumni SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);

        if ($stmt->execute($values)) {
            return $this->show($id);
        }

        return $this->error('Failed to update alumni record', 500);
    }

    public function destroy($id) {
        RBACMiddleware::requirePermission('alumni.delete');
        
        $stmt = $this->db->prepare("DELETE FROM alumni WHERE id = ?");
        if ($stmt->execute([$id])) {
            return $this->success(null, 'Alumni record deleted successfully');
        }

        return $this->error('Failed to delete alumni record', 500);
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
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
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
