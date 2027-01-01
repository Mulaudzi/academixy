<?php

/**
 * School Controller
 * Manages school CRUD operations and multi-school functionality
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/RegistrationValidator.php';

class SchoolController {
    private $db;
    private $apiResponse;
    private $identifierService;

    public function __construct() {
        $this->db = getDB();
        $this->apiResponse = new ApiResponse();
        $this->identifierService = new IdentifierService();
    }

    /**
     * List all schools (admin only or user's accessible schools)
     */
    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('schools.view');

        $page = max(1, intval($params['page'] ?? 1));
        $limit = min(MAX_PAGE_SIZE, max(1, intval($params['limit'] ?? DEFAULT_PAGE_SIZE)));
        $offset = ($page - 1) * $limit;
        $search = $params['search'] ?? '';
        $status = $params['status'] ?? '';

        $where = [];
        $bindings = [];

        $where[] = "(s.id=(SELECT school_id FROM users WHERE id=?) OR s.id IN
            (SELECT school_id FROM user_school_access WHERE user_id=? AND (access_expires_at IS NULL OR access_expires_at>NOW())))";
        $bindings = [$payload['user_id'], $payload['user_id']];

        if (!empty($search)) {
            $where[] = "(s.name LIKE ? OR s.email LIKE ? OR s.phone LIKE ? OR s.school_code LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindings = array_merge($bindings, [$searchTerm, $searchTerm, $searchTerm, $searchTerm]);
        }

        if (!empty($status)) {
            $where[] = "s.status = ?";
            $bindings[] = $status;
        }

        $whereClause = !empty($where) ? "WHERE " . implode(' AND ', $where) : "";

        // Get total
        $countStmt = $this->db->prepare("SELECT COUNT(*) as total FROM schools s {$whereClause}");
        $countStmt->execute($bindings);
        $total = $countStmt->fetch()['total'];

        // Get schools
        $stmt = $this->db->prepare("
            SELECT s.*, 
                   COUNT(DISTINCT st.id) as total_students,
                   COUNT(DISTINCT t.id) as total_teachers,
                   COUNT(DISTINCT st2.id) as total_staff
            FROM schools s
            LEFT JOIN students st ON s.id = st.school_id
            LEFT JOIN teachers t ON s.id = t.school_id
            LEFT JOIN staff st2 ON s.id = st2.school_id
            {$whereClause}
            GROUP BY s.id
            ORDER BY s.name ASC
            LIMIT {$limit} OFFSET {$offset}
        ");
        $stmt->execute($bindings);
        $schools = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Add codes to response
        $schools = $this->apiResponse->wrap($schools, 'schools');

        return $this->apiResponse->paginated($schools, $total, $page, $limit);
    }

    /**
     * Get single school by code
     */
    public function show($schoolCode) {
        $payload = RBACMiddleware::requirePermission('schools.view');

        $schoolId = ctype_digit((string)$schoolCode) ? (int)$schoolCode : $this->identifierService->getSchoolIdByCode($schoolCode);
        if (!$schoolId) {
            return $this->apiResponse->error('School not found', 'NOT_FOUND');
        }

        if (!AuthMiddleware::schoolAuthority((int)$payload['user_id'], (int)$schoolId)) {
            return $this->apiResponse->error('Access denied', 403);
        }

        $stmt = $this->db->prepare("
            SELECT s.*,
                   COUNT(DISTINCT st.id) as total_students,
                   COUNT(DISTINCT t.id) as total_teachers,
                   COUNT(DISTINCT st2.id) as total_staff,
                   COUNT(DISTINCT c.id) as total_classes
            FROM schools s
            LEFT JOIN students st ON s.id = st.school_id
            LEFT JOIN teachers t ON s.id = t.school_id
            LEFT JOIN staff st2 ON s.id = st2.school_id
            LEFT JOIN classes c ON s.id = c.school_id
            WHERE s.id = ?
            GROUP BY s.id
        ");
        $stmt->execute([$schoolId]);
        $school = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$school) {
            return $this->apiResponse->error('School not found', 'NOT_FOUND');
        }

        $school = $this->apiResponse->wrap($school, 'schools');
        return $this->apiResponse->success($school);
    }

    /**
     * Create new school
     */
    public function store($params) {
        $actor = RBACMiddleware::requireSchoolPermission('schools.create', true);
        if (!in_array($actor['role'], [ROLE_MASTER, ROLE_DEVELOPER], true)) {
            return $this->apiResponse->error('Access denied', 403);
        }

        $this->validate($params, [
            'name' => 'required|string|max:255',
            'email' => 'required|email',
            'phone' => 'required|string|max:20',
            'address' => 'required|string',
            'city' => 'required|string',
            'state' => 'required|string',
            'country' => 'required|string',
            'postal_code' => 'required|string',
            'school_group_id' => 'nullable|integer',
            'school_type' => 'required|string',
        ]);

        if (!in_array($params['school_type'] ?? '', RegistrationValidator::SCHOOL_TYPES, true)) return $this->apiResponse->error('Invalid school type', 422);

        if (isset($params['school_group_id'])) {
            $sql="SELECT 1 FROM school_groups sg WHERE sg.id=? AND sg.status='active'";
            $values=[$params['school_group_id']];
            if ($actor['role']===ROLE_MASTER) {
                $sql.=" AND EXISTS (SELECT 1 FROM schools s WHERE s.school_group_id=sg.id AND s.status='active'
                  AND (s.id=? OR EXISTS (SELECT 1 FROM user_school_access m WHERE m.school_id=s.id AND m.user_id=?
                    AND m.role_in_school IN ('master','owner','admin')
                    AND (m.access_expires_at IS NULL OR m.access_expires_at>NOW()))))";
                array_push($values,$actor['school_id'],$actor['user_id']);
            }
            $group=$this->db->prepare($sql);
            $group->execute($values);
            if (!$group->fetchColumn()) return $this->apiResponse->error('School group unavailable',403);
        }
        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("
                INSERT INTO schools (
                    name, school_type, email, phone, address, city, state,
                    country, postal_code, school_group_id, school_code, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW())
            ");

            $stmt->execute([
                $params['name'],
                $params['school_type'],
                $params['email'],
                $params['phone'],
                $params['address'],
                $params['city'],
                $params['state'],
                $params['country'],
                $params['postal_code'],
                $params['school_group_id'] ?? null,
                substr(bin2hex(random_bytes(7)),0,13),
            ]);

            $schoolId = $this->db->lastInsertId();
            $this->db->prepare('INSERT INTO user_school_access(user_id,school_id,role_in_school) VALUES(?,?,?)')
                ->execute([$actor['user_id'],$schoolId,$actor['role']]);
            $school = $this->getSchoolById($schoolId);
            $school = $this->apiResponse->wrap($school, 'schools');

            $this->db->commit();
            return $this->apiResponse->success($school, 'School created successfully');
        } catch (Exception $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            return $this->apiResponse->error('Failed to create school: ' . $e->getMessage());
        }
    }

    /**
     * Update school
     */
    public function update($schoolCode, $params) {
        $payload = RBACMiddleware::requireSchoolPermission('schools.update', true);

        $schoolId = ctype_digit((string)$schoolCode) ? (int)$schoolCode : $this->identifierService->getSchoolIdByCode($schoolCode);
        if (!$schoolId) {
            return $this->apiResponse->error('School not found', 'NOT_FOUND');
        }

        $isOwner = $payload['role'] === 'owner';
        if ((int)$payload['school_id'] !== (int)$schoolId
            || (!$isOwner && !in_array($payload['role'], [ROLE_MASTER, ROLE_DEVELOPER], true))) {
            return $this->apiResponse->error('Access denied', 403);
        }
        if ($isOwner && (array_key_exists('status', $params) || array_key_exists('school_group_id', $params))) {
            return $this->apiResponse->error('School status and group membership require elevated access', 403);
        }

        try {
            $updates = [];
            $bindings = [];

            $updateableFields = [
                'name', 'email', 'phone', 'address', 'city', 'state',
                'country', 'postal_code', 'status', 'school_group_id', 'school_type'
            ];

            if (isset($params['school_type']) && !in_array($params['school_type'], RegistrationValidator::SCHOOL_TYPES, true)) return $this->apiResponse->error('Invalid school type', 422);

            foreach ($updateableFields as $field) {
                if (isset($params[$field])) {
                    $updates[] = "`{$field}` = ?";
                    $bindings[] = $params[$field];
                }
            }

            if (empty($updates)) {
                return $this->apiResponse->error('No fields to update');
            }

            $updates[] = "updated_at = NOW()";
            $bindings[] = $schoolId;

            $sql = "UPDATE schools SET " . implode(', ', $updates) . " WHERE id = ?";
            $stmt = $this->db->prepare($sql);
            $stmt->execute($bindings);

            $school = $this->getSchoolById($schoolId);
            $school = $this->apiResponse->wrap($school, 'schools');

            return $this->apiResponse->success($school, 'School updated successfully');
        } catch (Exception $e) {
            return $this->apiResponse->error('Failed to update school: ' . $e->getMessage());
        }
    }

    /**
     * Delete school
     */
    public function destroy($schoolCode) {
        $payload = RBACMiddleware::requireSchoolPermission('schools.delete', true);

        $schoolId = ctype_digit((string)$schoolCode) ? (int)$schoolCode : $this->identifierService->getSchoolIdByCode($schoolCode);
        if (!$schoolId) {
            return $this->apiResponse->error('School not found', 'NOT_FOUND');
        }

        if ((int)$payload['school_id'] !== (int)$schoolId || $payload['role'] !== ROLE_DEVELOPER) {
            return $this->apiResponse->error('Access denied', 403);
        }

        try {
            // Check if school has critical data
            $checks = [
                'students' => "SELECT COUNT(*) FROM students WHERE school_id = ?",
                'teachers' => "SELECT COUNT(*) FROM teachers WHERE school_id = ?",
                'staff' => "SELECT COUNT(*) FROM staff WHERE school_id = ?",
            ];

            foreach ($checks as $entity => $query) {
                $stmt = $this->db->prepare($query);
                $stmt->execute([$schoolId]);
                $count = $stmt->fetchColumn();
                if ($count > 0) {
                    return $this->apiResponse->error(
                        "Cannot delete school with existing {$entity}",
                        'CONSTRAINT_VIOLATION'
                    );
                }
            }

            // Delete school
            $stmt = $this->db->prepare("DELETE FROM schools WHERE id = ?");
            $stmt->execute([$schoolId]);

            return $this->apiResponse->success(null, 'School deleted successfully');
        } catch (Exception $e) {
            return $this->apiResponse->error('Failed to delete school: ' . $e->getMessage());
        }
    }

    /**
     * Get school statistics
     */
    public function stats($schoolCode) {
        $payload = RBACMiddleware::requirePermission('schools.view');

        $schoolId = ctype_digit((string)$schoolCode) ? (int)$schoolCode : $this->identifierService->getSchoolIdByCode($schoolCode);
        if (!$schoolId) {
            return $this->apiResponse->error('School not found', 'NOT_FOUND');
        }

        // Check access
        if (true) {
            $access = $this->db->prepare("
                SELECT id FROM user_school_access 
                WHERE user_id = ? AND school_id = ? AND (access_expires_at IS NULL OR access_expires_at>NOW())
            ");
            $access->execute([$payload['user_id'], $schoolId]);
            if (!$access->fetch()) {
                return $this->apiResponse->error('Access denied', 'FORBIDDEN');
            }
        }

        $stats = [];

        // Students
        $stmt = $this->db->prepare("SELECT COUNT(*) FROM students WHERE school_id = ?");
        $stmt->execute([$schoolId]);
        $stats['total_students'] = intval($stmt->fetchColumn());

        // Teachers
        $stmt = $this->db->prepare("SELECT COUNT(*) FROM teachers WHERE school_id = ?");
        $stmt->execute([$schoolId]);
        $stats['total_teachers'] = intval($stmt->fetchColumn());

        // Staff
        $stmt = $this->db->prepare("SELECT COUNT(*) FROM staff WHERE school_id = ?");
        $stmt->execute([$schoolId]);
        $stats['total_staff'] = intval($stmt->fetchColumn());

        // Classes
        $stmt = $this->db->prepare("SELECT COUNT(*) FROM classes WHERE school_id = ?");
        $stmt->execute([$schoolId]);
        $stats['total_classes'] = intval($stmt->fetchColumn());

        // Pending invoices
        $stmt = $this->db->prepare("
            SELECT SUM(total_amount - paid_amount) as pending 
            FROM invoices 
            WHERE school_id = ? AND status != 'paid'
        ");
        $stmt->execute([$schoolId]);
        $pending = $stmt->fetch(PDO::FETCH_ASSOC);
        $stats['pending_payments'] = floatval($pending['pending'] ?? 0);

        return $this->apiResponse->success($stats);
    }

    /**
     * Get school by ID (helper)
     */
    private function getSchoolById($schoolId) {
        $stmt = $this->db->prepare("
            SELECT s.*,
                   COUNT(DISTINCT st.id) as total_students,
                   COUNT(DISTINCT t.id) as total_teachers,
                   COUNT(DISTINCT st2.id) as total_staff
            FROM schools s
            LEFT JOIN students st ON s.id = st.school_id
            LEFT JOIN teachers t ON s.id = t.school_id
            LEFT JOIN staff st2 ON s.id = st2.school_id
            WHERE s.id = ?
            GROUP BY s.id
        ");
        $stmt->execute([$schoolId]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    /**
     * Validate parameters
     */
    private function validate($params, $rules) {
        // Basic validation - extend as needed
        foreach ($rules as $field => $rule) {
            if (strpos($rule, 'required') !== false && !isset($params[$field])) {
                CoreScope::deny("Field {$field} is required",422);
            }
        }
    }

    /**
     * Response helpers
     */
    private function success($data = [], $message = 'Success', $meta = null) {
        return $this->apiResponse->success($data, $message, $meta);
    }

    private function error($message = 'Error', $code = null) {
        return $this->apiResponse->error($message, $code);
    }
}
