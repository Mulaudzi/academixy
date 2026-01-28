<?php

/**
 * User Management Controller
 * Manages user CRUD operations and multi-school user access
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/MultiSchoolUserService.php';

class UserManagementController {
    private $db;
    private $apiResponse;
    private $identifierService;
    private $multiSchoolService;

    public function __construct() {
        $this->db = getDB();
        $this->apiResponse = new ApiResponse();
        $this->identifierService = new IdentifierService();
        $this->multiSchoolService = new MultiSchoolUserService();
    }

    /**
     * List all users
     */
    public function index($params = []) {
        RBACMiddleware::requirePermission('users.view');
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_SUPER_ADMIN]);

        $page = max(1, intval($params['page'] ?? 1));
        $limit = min(MAX_PAGE_SIZE, max(1, intval($params['limit'] ?? DEFAULT_PAGE_SIZE)));
        $offset = ($page - 1) * $limit;
        $search = $params['search'] ?? '';
        $role = $params['role'] ?? '';
        $status = $params['status'] ?? '';

        $where = [];
        $bindings = [];

        if (!empty($search)) {
            $where[] = "(u.first_name LIKE ? OR u.last_name LIKE ? OR u.email LIKE ? OR u.user_code LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindings = array_merge($bindings, [$searchTerm, $searchTerm, $searchTerm, $searchTerm]);
        }

        if (!empty($role)) {
            $where[] = "ur.role_id = ?";
            $bindings[] = $role;
        }

        if (!empty($status)) {
            $where[] = "u.status = ?";
            $bindings[] = $status;
        }

        $whereClause = !empty($where) ? "WHERE " . implode(' AND ', $where) : "";

        // Count total
        $countStmt = $this->db->prepare("
            SELECT COUNT(DISTINCT u.id) as total 
            FROM users u
            LEFT JOIN user_roles ur ON u.id = ur.user_id
            {$whereClause}
        ");
        $countStmt->execute($bindings);
        $total = $countStmt->fetch()['total'];

        // Get users
        $stmt = $this->db->prepare("
            SELECT DISTINCT u.*, 
                   GROUP_CONCAT(r.name) as roles,
                   COUNT(DISTINCT usa.school_id) as accessible_schools
            FROM users u
            LEFT JOIN user_roles ur ON u.id = ur.user_id
            LEFT JOIN roles r ON ur.role_id = r.id
            LEFT JOIN user_school_access usa ON u.id = usa.user_id
            {$whereClause}
            GROUP BY u.id
            ORDER BY u.first_name, u.last_name
            LIMIT {$limit} OFFSET {$offset}
        ");
        $stmt->execute($bindings);
        $users = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $users = $this->apiResponse->wrap($users, 'users');

        return $this->apiResponse->paginated($users, $total, $page, $limit);
    }

    /**
     * Get single user by code
     */
    public function show($userCode) {
        RBACMiddleware::requirePermission('users.view');

        $userId = $this->identifierService->getUserIdByCode($userCode);
        if (!$userId) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        $stmt = $this->db->prepare("
            SELECT u.*,
                   GROUP_CONCAT(DISTINCT r.name) as roles,
                   GROUP_CONCAT(DISTINCT s.school_code) as school_codes,
                   GROUP_CONCAT(DISTINCT s.name) as school_names
            FROM users u
            LEFT JOIN user_roles ur ON u.id = ur.user_id
            LEFT JOIN roles r ON ur.role_id = r.id
            LEFT JOIN user_school_access usa ON u.id = usa.user_id
            LEFT JOIN schools s ON usa.school_id = s.id
            WHERE u.id = ?
            GROUP BY u.id
        ");
        $stmt->execute([$userId]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        $user = $this->apiResponse->wrap($user, 'users');
        return $this->apiResponse->success($user);
    }

    /**
     * Create new user
     */
    public function store($params) {
        RBACMiddleware::requirePermission('users.create');
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_SUPER_ADMIN]);

        // Validate required fields
        $required = ['first_name', 'last_name', 'email', 'password'];
        foreach ($required as $field) {
            if (empty($params[$field])) {
                return $this->apiResponse->error("Field {$field} is required");
            }
        }

        try {
            // Check if email exists
            $check = $this->db->prepare("SELECT id FROM users WHERE email = ?");
            $check->execute([$params['email']]);
            if ($check->fetch()) {
                return $this->apiResponse->error('Email already exists', 'DUPLICATE');
            }

            // Create user
            $stmt = $this->db->prepare("
                INSERT INTO users (
                    first_name, last_name, email, password, 
                    phone, status, created_at
                ) VALUES (?, ?, ?, ?, ?, 'active', NOW())
            ");

            $stmt->execute([
                $params['first_name'],
                $params['last_name'],
                $params['email'],
                password_hash($params['password'], PASSWORD_BCRYPT),
                $params['phone'] ?? null,
            ]);

            $userId = $this->db->lastInsertId();

            // Add to school if specified
            if (!empty($params['school_id'])) {
                $schoolId = $params['school_id'];
                if (is_string($params['school_id'])) {
                    $schoolId = $this->identifierService->getSchoolIdByCode($params['school_id']);
                }

                $this->multiSchoolService->addUserToSchool(
                    $userId,
                    $schoolId,
                    $params['role_in_school'] ?? 'staff',
                    $params['is_primary'] ?? true,
                    $params['access_level'] ?? 'view'
                );
            }

            // Add roles if specified
            if (!empty($params['roles']) && is_array($params['roles'])) {
                foreach ($params['roles'] as $roleId) {
                    $roleStmt = $this->db->prepare("
                        INSERT INTO user_roles (user_id, role_id)
                        VALUES (?, ?)
                    ");
                    $roleStmt->execute([$userId, $roleId]);
                }
            }

            $user = $this->getUserById($userId);
            $user = $this->apiResponse->wrap($user, 'users');

            return $this->apiResponse->success($user, 'User created successfully');
        } catch (Exception $e) {
            return $this->apiResponse->error('Failed to create user: ' . $e->getMessage());
        }
    }

    /**
     * Update user
     */
    public function update($userCode, $params) {
        RBACMiddleware::requirePermission('users.edit');

        $userId = $this->identifierService->getUserIdByCode($userCode);
        if (!$userId) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        try {
            $updates = [];
            $bindings = [];

            $updateableFields = [
                'first_name', 'last_name', 'phone', 'status', 'avatar'
            ];

            foreach ($updateableFields as $field) {
                if (isset($params[$field])) {
                    $updates[] = "`{$field}` = ?";
                    $bindings[] = $params[$field];
                }
            }

            // Handle password change
            if (!empty($params['password'])) {
                $updates[] = "`password` = ?";
                $bindings[] = password_hash($params['password'], PASSWORD_BCRYPT);
            }

            if (empty($updates)) {
                return $this->apiResponse->error('No fields to update');
            }

            $updates[] = "updated_at = NOW()";
            $bindings[] = $userId;

            $sql = "UPDATE users SET " . implode(', ', $updates) . " WHERE id = ?";
            $stmt = $this->db->prepare($sql);
            $stmt->execute($bindings);

            $user = $this->getUserById($userId);
            $user = $this->apiResponse->wrap($user, 'users');

            return $this->apiResponse->success($user, 'User updated successfully');
        } catch (Exception $e) {
            return $this->apiResponse->error('Failed to update user: ' . $e->getMessage());
        }
    }

    /**
     * Delete user
     */
    public function destroy($userCode) {
        RBACMiddleware::requirePermission('users.delete');
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_SUPER_ADMIN]);

        $userId = $this->identifierService->getUserIdByCode($userCode);
        if (!$userId) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        try {
            // Delete user roles
            $stmt = $this->db->prepare("DELETE FROM user_roles WHERE user_id = ?");
            $stmt->execute([$userId]);

            // Delete school access
            $stmt = $this->db->prepare("DELETE FROM user_school_access WHERE user_id = ?");
            $stmt->execute([$userId]);

            // Delete user
            $stmt = $this->db->prepare("DELETE FROM users WHERE id = ?");
            $stmt->execute([$userId]);

            return $this->apiResponse->success(null, 'User deleted successfully');
        } catch (Exception $e) {
            return $this->apiResponse->error('Failed to delete user: ' . $e->getMessage());
        }
    }

    /**
     * Get user's accessible schools
     */
    public function getUserSchools($userCode) {
        RBACMiddleware::requirePermission('users.view');

        $userId = $this->identifierService->getUserIdByCode($userCode);
        if (!$userId) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        try {
            $schools = $this->multiSchoolService->getUserSchools($userId);
            return $this->apiResponse->success($schools);
        } catch (Exception $e) {
            return $this->apiResponse->error('Failed to get schools: ' . $e->getMessage());
        }
    }

    /**
     * Add user to school
     */
    public function addToSchool($userCode, $params) {
        RBACMiddleware::requirePermission('users.edit');
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_SUPER_ADMIN]);

        $userId = $this->identifierService->getUserIdByCode($userCode);
        if (!$userId) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        if (empty($params['school_id'])) {
            return $this->apiResponse->error('school_id is required');
        }

        try {
            $schoolId = $params['school_id'];
            if (is_string($params['school_id'])) {
                $schoolId = $this->identifierService->getSchoolIdByCode($params['school_id']);
            }

            $this->multiSchoolService->addUserToSchool(
                $userId,
                $schoolId,
                $params['role_in_school'] ?? 'staff',
                $params['is_primary'] ?? false,
                $params['access_level'] ?? 'view'
            );

            $schools = $this->multiSchoolService->getUserSchools($userId);
            return $this->apiResponse->success($schools, 'User added to school');
        } catch (Exception $e) {
            return $this->apiResponse->error('Failed to add user to school: ' . $e->getMessage());
        }
    }

    /**
     * Remove user from school
     */
    public function removeFromSchool($userCode, $schoolCode) {
        RBACMiddleware::requirePermission('users.edit');
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_SUPER_ADMIN]);

        $userId = $this->identifierService->getUserIdByCode($userCode);
        $schoolId = $this->identifierService->getSchoolIdByCode($schoolCode);

        if (!$userId || !$schoolId) {
            return $this->apiResponse->error('User or school not found', 'NOT_FOUND');
        }

        try {
            $this->multiSchoolService->removeUserFromSchool($userId, $schoolId);
            $schools = $this->multiSchoolService->getUserSchools($userId);
            return $this->apiResponse->success($schools, 'User removed from school');
        } catch (Exception $e) {
            return $this->apiResponse->error('Failed to remove user from school: ' . $e->getMessage());
        }
    }

    /**
     * Assign role to user
     */
    public function assignRole($userCode, $params) {
        RBACMiddleware::requirePermission('users.edit');
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_SUPER_ADMIN]);

        $userId = $this->identifierService->getUserIdByCode($userCode);
        if (!$userId) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        if (empty($params['role_id'])) {
            return $this->apiResponse->error('role_id is required');
        }

        try {
            // Check if already has role
            $check = $this->db->prepare("
                SELECT id FROM user_roles 
                WHERE user_id = ? AND role_id = ?
            ");
            $check->execute([$userId, $params['role_id']]);
            if ($check->fetch()) {
                return $this->apiResponse->error('User already has this role', 'DUPLICATE');
            }

            $stmt = $this->db->prepare("
                INSERT INTO user_roles (user_id, role_id)
                VALUES (?, ?)
            ");
            $stmt->execute([$userId, $params['role_id']]);

            $user = $this->getUserById($userId);
            $user = $this->apiResponse->wrap($user, 'users');

            return $this->apiResponse->success($user, 'Role assigned successfully');
        } catch (Exception $e) {
            return $this->apiResponse->error('Failed to assign role: ' . $e->getMessage());
        }
    }

    /**
     * Remove role from user
     */
    public function removeRole($userCode, $roleId) {
        RBACMiddleware::requirePermission('users.edit');
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_SUPER_ADMIN]);

        $userId = $this->identifierService->getUserIdByCode($userCode);
        if (!$userId) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        try {
            $stmt = $this->db->prepare("
                DELETE FROM user_roles 
                WHERE user_id = ? AND role_id = ?
            ");
            $stmt->execute([$userId, $roleId]);

            $user = $this->getUserById($userId);
            $user = $this->apiResponse->wrap($user, 'users');

            return $this->apiResponse->success($user, 'Role removed successfully');
        } catch (Exception $e) {
            return $this->apiResponse->error('Failed to remove role: ' . $e->getMessage());
        }
    }

    /**
     * Get user by ID (helper)
     */
    private function getUserById($userId) {
        $stmt = $this->db->prepare("
            SELECT u.*,
                   GROUP_CONCAT(DISTINCT r.name) as roles
            FROM users u
            LEFT JOIN user_roles ur ON u.id = ur.user_id
            LEFT JOIN roles r ON ur.role_id = r.id
            WHERE u.id = ?
            GROUP BY u.id
        ");
        $stmt->execute([$userId]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }
    /**
     * Get user profile information
     */
    public function getUserProfile($userId) {
        try {
            $stmt = $this->db->prepare("
                SELECT 
                    id, 
                    first_name, 
                    last_name, 
                    email, 
                    phone, 
                    avatar,
                    bio,
                    title,
                    role,
                    created_at,
                    updated_at
                FROM users 
                WHERE id = ? AND deleted_at IS NULL
            ");
            $stmt->execute([$userId]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if (!$user) {
                return $this->apiResponse->error('User not found', 404);
            }
            
            // Ensure avatar path is absolute URL if it's a relative path
            if ($user['avatar'] && !filter_var($user['avatar'], FILTER_VALIDATE_URL)) {
                $user['avatar'] = $this->getAssetUrl($user['avatar']);
            }
            
            return $this->apiResponse->success($user);
            
        } catch (Exception $e) {
            return $this->apiResponse->error($e->getMessage());
        }
    }
    
    /**
     * Update user profile information
     */
    public function updateUserProfile($userId, $data) {
        try {
            // Validate user exists
            $stmt = $this->db->prepare("SELECT id FROM users WHERE id = ? AND deleted_at IS NULL");
            $stmt->execute([$userId]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if (!$user) {
                return $this->apiResponse->error('User not found', 404);
            }
            
            // Build update fields from provided data
            $updateFields = [];
            $updateValues = [];
            $allowedFields = ['first_name', 'last_name', 'email', 'phone', 'bio', 'title', 'avatar'];
            
            foreach ($allowedFields as $field) {
                if (isset($data[$field]) && !is_null($data[$field])) {
                    // Skip email if it's already taken by another user
                    if ($field === 'email') {
                        $checkStmt = $this->db->prepare(
                            "SELECT id FROM users WHERE email = ? AND id != ? AND deleted_at IS NULL"
                        );
                        $checkStmt->execute([$data[$field], $userId]);
                        if ($checkStmt->fetch(PDO::FETCH_ASSOC)) {
                            return $this->apiResponse->error('Email already in use by another user', 400);
                        }
                    }
                    
                    $updateFields[] = "$field = ?";
                    $updateValues[] = $data[$field];
                }
            }
            
            if (empty($updateFields)) {
                return $this->apiResponse->error('No valid fields to update', 400);
            }
            
            // Add updated_at timestamp
            $updateFields[] = "updated_at = NOW()";
            $updateValues[] = $userId; // For WHERE clause
            
            // Execute update
            $query = "UPDATE users SET " . implode(', ', $updateFields) . " WHERE id = ? AND deleted_at IS NULL";
            $stmt = $this->db->prepare($query);
            $stmt->execute($updateValues);
            
            // Fetch and return updated user data
            $getStmt = $this->db->prepare("
                SELECT 
                    id, 
                    first_name, 
                    last_name, 
                    email, 
                    phone, 
                    avatar,
                    bio,
                    title,
                    role,
                    updated_at
                FROM users 
                WHERE id = ? AND deleted_at IS NULL
            ");
            $getStmt->execute([$userId]);
            $updatedUser = $getStmt->fetch(PDO::FETCH_ASSOC);
            
            // Ensure avatar path is absolute URL
            if ($updatedUser['avatar'] && !filter_var($updatedUser['avatar'], FILTER_VALIDATE_URL)) {
                $updatedUser['avatar'] = $this->getAssetUrl($updatedUser['avatar']);
            }
            
            return $this->apiResponse->success($updatedUser, 'Profile updated successfully');
            
        } catch (Exception $e) {
            return $this->apiResponse->error($e->getMessage());
        }
    }
    
    /**
     * Convert relative asset path to absolute URL
     */
    private function getAssetUrl($path) {
        if (empty($path)) {
            return null;
        }
        
        $baseUrl = sprintf(
            "%s://%s%s",
            isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http',
            $_SERVER['HTTP_HOST'],
            dirname($_SERVER['SCRIPT_NAME'])
        );
        
        return $baseUrl . '/' . ltrim($path, '/');
    }}
