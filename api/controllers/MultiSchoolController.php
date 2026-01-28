<?php
/**
 * Multi-School Management Controller
 * Handles user-to-school relationships and school group management
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/MultiSchoolUserService.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class MultiSchoolController {
    private $db;
    private $service;

    public function __construct() {
        $this->db = getDB();
        $this->service = new MultiSchoolUserService();
    }

    /**
     * POST /api/multi-school/users/{userId}/schools
     * Add a user to a school
     */
    public function addUserToSchool($data) {
        RBACMiddleware::requirePermission('schools.update');

        $userId = $data['user_id'] ?? null;
        $schoolId = $data['school_id'] ?? null;
        $roleInSchool = $data['role_in_school'] ?? 'teacher';
        $isPrimary = $data['is_primary'] ?? false;
        $accessLevel = $data['access_level'] ?? 'view';

        if (!$userId || !$schoolId) {
            return $this->error('User ID and School ID are required', 400);
        }

        $result = $this->service->addUserToSchool(
            $userId,
            $schoolId,
            $roleInSchool,
            $isPrimary,
            $accessLevel
        );

        if ($result['success']) {
            return $this->success($result, 201);
        }
        return $this->error($result['message'], 400);
    }

    /**
     * GET /api/multi-school/users/{userId}/schools
     * Get all schools a user has access to
     */
    public function getUserSchools($userId) {
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER]);

        $schools = $this->service->getUserSchools($userId);
        
        return ApiResponse::wrap(['user_id' => $userId,
            'schools' => $schools,
            'total' => count($schools)
        ]);
    }

    /**
     * GET /api/multi-school/schools/{schoolId}/users
     * Get all users in a school
     */
    public function getSchoolUsers($schoolId, $roleFilter = null) {
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER]);

        $users = $this->service->getSchoolUsers($schoolId, $roleFilter);
        
        return ApiResponse::wrap(['school_id' => $schoolId,
            'users' => $users,
            'total' => count($users)
        ]);
    }

    /**
     * DELETE /api/multi-school/users/{userId}/schools/{schoolId}
     * Remove user from a school
     */
    public function removeUserFromSchool($userId, $schoolId) {
        RBACMiddleware::requirePermission('schools.update');

        $result = $this->service->removeUserFromSchool($userId, $schoolId);

        if ($result['success']) {
            return ApiResponse::wrap($result, 'multischoolcontroller');
        }
        return $this->error($result['message'], 400);
    }

    /**
     * POST /api/multi-school/groups
     * Create a school group
     */
    public function createSchoolGroup($data) {
        RBACMiddleware::requireRole([ROLE_MASTER, ROLE_DEVELOPER]);

        $name = $data['name'] ?? null;
        if (!$name) {
            return $this->error('Group name is required', 400);
        }

        $result = $this->service->createSchoolGroup($data);

        if ($result['success']) {
            return $this->success($result, 201);
        }
        return $this->error($result['message'], 400);
    }

    /**
     * POST /api/multi-school/groups/{groupId}/schools
     * Add school to a group
     */
    public function addSchoolToGroup($groupId, $data) {
        RBACMiddleware::requireRole([ROLE_MASTER, ROLE_DEVELOPER]);

        $schoolId = $data['school_id'] ?? null;
        $isHeadquarters = $data['is_headquarters'] ?? false;

        if (!$schoolId) {
            return $this->error('School ID is required', 400);
        }

        $result = $this->service->addSchoolToGroup($groupId, $schoolId, $isHeadquarters);

        if ($result['success']) {
            return $this->success($result, 201);
        }
        return $this->error($result['message'], 400);
    }

    /**
     * GET /api/multi-school/groups/{groupId}
     * Get group structure with all schools and users
     */
    public function getGroupStructure($groupId) {
        RBACMiddleware::requireRole([ROLE_MASTER, ROLE_DEVELOPER]);

        $result = $this->service->getGroupStructure($groupId);

        if ($result['success']) {
            return ApiResponse::wrap($result, 'multischoolcontroller');
        }
        return $this->error($result['message'], 400);
    }

    /**
     * GET /api/multi-school/groups/{groupId}/schools
     * Get all schools in a group
     */
    public function getGroupSchools($groupId) {
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER]);

        $schools = $this->service->getGroupSchools($groupId);
        
        return ApiResponse::wrap(['group_id' => $groupId,
            'schools' => $schools,
            'total' => count($schools)
        ]);
    }

    /**
     * POST /api/multi-school/groups/{groupId}/users
     * Add user to group
     */
    public function addUserToGroup($groupId, $data) {
        RBACMiddleware::requireRole([ROLE_MASTER, ROLE_DEVELOPER]);

        $userId = $data['user_id'] ?? null;
        $groupRole = $data['group_role'] ?? 'group_manager';
        $canManageSchools = $data['can_manage_schools'] ?? false;
        $canManageUsers = $data['can_manage_users'] ?? false;
        $canViewFinancials = $data['can_view_financials'] ?? false;

        if (!$userId) {
            return $this->error('User ID is required', 400);
        }

        $result = $this->service->addUserToGroup(
            $userId,
            $groupId,
            $groupRole,
            $canManageSchools,
            $canManageUsers,
            $canViewFinancials
        );

        if ($result['success']) {
            return $this->success($result, 201);
        }
        return $this->error($result['message'], 400);
    }

    /**
     * GET /api/multi-school/users/{userId}/groups
     * Get all groups a user manages
     */
    public function getUserGroups($userId) {
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER]);

        $groups = $this->service->getUserGroups($userId);
        
        return ApiResponse::wrap(['user_id' => $userId,
            'groups' => $groups,
            'total' => count($groups)
        ]);
    }

    /**
     * GET /api/multi-school/groups/{groupId}/administrators
     * Get group administrators
     */
    public function getGroupAdministrators($groupId) {
        RBACMiddleware::requireRole([ROLE_MASTER, ROLE_DEVELOPER]);

        $admins = $this->service->getGroupAdministrators($groupId);
        
        return ApiResponse::wrap(['group_id' => $groupId,
            'administrators' => $admins,
            'total' => count($admins)
        ]);
    }

    /**
     * GET /api/multi-school/users/{userId}/primary-school
     * Get user's primary school
     */
    public function getUserPrimarySchool($userId) {
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER]);

        $school = $this->service->getUserPrimarySchool($userId);

        if ($school) {
            return ApiResponse::wrap(['user_id' => $userId,
                'primary_school' => $school
            ]);
        }

        return $this->error('User has no primary school assigned', 404);
    }

    /**
     * GET /api/multi-school/verify-access/{userId}/{schoolId}
     * Verify if user has access to school
     */
    public function verifySchoolAccess($userId, $schoolId) {
        $hasAccess = $this->service->userHasSchoolAccess($userId, $schoolId);

        return ApiResponse::wrap(['user_id' => $userId,
            'school_id' => $schoolId,
            'has_access' => $hasAccess
        ]);
    }

    // Response helpers
    private function success($data, $statusCode = 200) {
        http_response_code($statusCode);
        return [
            'success' => true,
            'data' => $data
        ];
    }

    private function error($message, $statusCode = 400) {
        http_response_code($statusCode);
        return [
            'success' => false,
            'message' => $message
        ];
    }
}
