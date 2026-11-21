<?php
/**
 * Multi-School User Management Service
 * Handles users connected to multiple schools and school groups
 */

require_once __DIR__ . '/../config/db.php';

class MultiSchoolUserService {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    /**
     * Add a user to a school (many-to-many relationship)
     * 
     * @param int $userId
     * @param int $schoolId
     * @param string $roleInSchool (teacher, admin, support_staff, finance_officer, principal)
     * @param bool $isPrimary
     * @param string $accessLevel (view, edit, full)
     * @return array
     */
    public function addUserToSchool($userId, $schoolId, $roleInSchool = 'teacher', $isPrimary = false, $accessLevel = 'view') {
        $ownsTransaction = !$this->db->inTransaction();
        if ($ownsTransaction) $this->db->beginTransaction();
        try {
            $lock=$this->db->prepare('SELECT id FROM users WHERE id=? FOR UPDATE');$lock->execute([$userId]);
            // If making this primary, remove primary from other schools
            if ($isPrimary) {
                $stmt = $this->db->prepare("
                    UPDATE user_school_access 
                    SET is_primary = FALSE 
                    WHERE user_id = ?
                ");
                $stmt->execute([$userId]);
            }

            $stmt = $this->db->prepare("
                INSERT INTO user_school_access 
                (user_id, school_id, role_in_school, is_primary, access_level)
                VALUES (?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE 
                    role_in_school = VALUES(role_in_school),
                    is_primary = VALUES(is_primary),
                    access_level = VALUES(access_level),
                    updated_at = NOW()
            ");
            $stmt->execute([$userId, $schoolId, $roleInSchool, $isPrimary ? 1 : 0, $accessLevel]);
            if ($stmt->rowCount()) $this->db->prepare('UPDATE users SET session_version=session_version+1 WHERE id=?')->execute([$userId]);

            if ($ownsTransaction) $this->db->commit();
            return [
                'success' => true,
                'message' => "User added to school successfully"
            ];
        } catch (Exception $e) {
            if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
            return [
                'success' => false,
                'message' => 'Error adding user to school: ' . $e->getMessage()
            ];
        }
    }

    /**
     * Get all schools a user has access to
     * 
     * @param int $userId
     * @return array
     */
    public function getUserSchools($userId) {
        try {
            $stmt = $this->db->prepare("
                SELECT 
                    s.id,
                    s.name,
                    s.code,
                    s.email,
                    s.phone,
                    usa.role_in_school,
                    usa.is_primary,
                    usa.access_level,
                    usa.department,
                    sg.id as school_group_id,
                    sg.name as school_group_name,
                    usa.access_expires_at
                FROM user_school_access usa
                JOIN schools s ON usa.school_id = s.id
                LEFT JOIN school_group_members sgm ON s.id = sgm.school_id
                LEFT JOIN school_groups sg ON sgm.school_group_id = sg.id
                WHERE usa.user_id = ?
                AND (usa.access_expires_at IS NULL OR usa.access_expires_at > NOW())
                ORDER BY usa.is_primary DESC, s.name
            ");
            $stmt->execute([$userId]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }

    /**
     * Get all users in a school
     * 
     * @param int $schoolId
     * @param string $roleFilter (optional, e.g., 'admin', 'teacher')
     * @return array
     */
    public function getSchoolUsers($schoolId, $roleFilter = null) {
        try {
            $query = "
                SELECT 
                    u.id,
                    u.email,
                    u.first_name,
                    u.last_name,
                    u.phone,
                    u.avatar,
                    usa.role_in_school,
                    usa.is_primary,
                    usa.access_level,
                    usa.department,
                    usa.access_expires_at,
                    ur.role_name as system_role
                FROM user_school_access usa
                JOIN users u ON usa.user_id = u.id
                LEFT JOIN user_roles ur ON u.id = ur.user_id
                WHERE usa.school_id = ?
                AND (usa.access_expires_at IS NULL OR usa.access_expires_at > NOW())
            ";

            if ($roleFilter) {
                $query .= " AND usa.role_in_school = ?";
                $stmt = $this->db->prepare($query);
                $stmt->execute([$schoolId, $roleFilter]);
            } else {
                $stmt = $this->db->prepare($query);
                $stmt->execute([$schoolId]);
            }

            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }

    /**
     * Remove user from a school
     * 
     * @param int $userId
     * @param int $schoolId
     * @return array
     */
    public function removeUserFromSchool($userId, $schoolId) {
        $ownsTransaction = !$this->db->inTransaction();
        if ($ownsTransaction) $this->db->beginTransaction();
        try {
            $lock=$this->db->prepare('SELECT id FROM users WHERE id=? FOR UPDATE');$lock->execute([$userId]);
            $stmt = $this->db->prepare("
                DELETE FROM user_school_access 
                WHERE user_id = ? AND school_id = ?
            ");
            $stmt->execute([$userId, $schoolId]);
            if ($stmt->rowCount()) $this->db->prepare('UPDATE users SET session_version=session_version+1 WHERE id=?')->execute([$userId]);

            if ($ownsTransaction) $this->db->commit();
            return [
                'success' => true,
                'message' => "User removed from school"
            ];
        } catch (Exception $e) {
            if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
            return [
                'success' => false,
                'message' => 'Error removing user: ' . $e->getMessage()
            ];
        }
    }

    /**
     * Create a school group (umbrella organization)
     * 
     * @param array $groupData
     * @return array
     */
    public function createSchoolGroup($groupData) {
        try {
            $stmt = $this->db->prepare("
                INSERT INTO school_groups 
                (name, code, description, contact_email, contact_phone, subscription_tier)
                VALUES (?, ?, ?, ?, ?, ?)
            ");
            
            $stmt->execute([
                $groupData['name'],
                $groupData['code'] ?? null,
                $groupData['description'] ?? null,
                $groupData['contact_email'] ?? null,
                $groupData['contact_phone'] ?? null,
                $groupData['subscription_tier'] ?? 'essential'
            ]);

            return [
                'success' => true,
                'group_id' => $this->db->lastInsertId(),
                'message' => "School group created successfully"
            ];
        } catch (Exception $e) {
            return [
                'success' => false,
                'message' => 'Error creating group: ' . $e->getMessage()
            ];
        }
    }

    /**
     * Add school to a group
     * 
     * @param int $groupId
     * @param int $schoolId
     * @param bool $isHeadquarters
     * @return array
     */
    public function addSchoolToGroup($groupId, $schoolId, $isHeadquarters = false) {
        try {
            $stmt = $this->db->prepare("
                INSERT INTO school_group_members 
                (school_group_id, school_id, is_headquarters)
                VALUES (?, ?, ?)
                ON DUPLICATE KEY UPDATE is_headquarters = VALUES(is_headquarters)
            ");
            $stmt->execute([$groupId, $schoolId, $isHeadquarters ? 1 : 0]);

            // Update school's group reference
            $updateStmt = $this->db->prepare("
                UPDATE schools 
                SET school_group_id = ? 
                WHERE id = ?
            ");
            $updateStmt->execute([$groupId, $schoolId]);

            return [
                'success' => true,
                'message' => "School added to group"
            ];
        } catch (Exception $e) {
            return [
                'success' => false,
                'message' => 'Error adding school to group: ' . $e->getMessage()
            ];
        }
    }

    /**
     * Get all schools in a group
     * 
     * @param int $groupId
     * @return array
     */
    public function getGroupSchools($groupId) {
        try {
            $stmt = $this->db->prepare("
                SELECT 
                    s.id,
                    s.name,
                    s.code,
                    s.email,
                    s.phone,
                    s.subscription_tier,
                    sgm.is_headquarters,
                    COUNT(DISTINCT st.id) as student_count,
                    COUNT(DISTINCT t.id) as teacher_count
                FROM school_group_members sgm
                JOIN schools s ON sgm.school_id = s.id
                LEFT JOIN students st ON s.id = st.school_id
                LEFT JOIN teachers t ON s.id = t.school_id
                WHERE sgm.school_group_id = ?
                GROUP BY s.id
                ORDER BY sgm.is_headquarters DESC, s.name
            ");
            $stmt->execute([$groupId]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }

    /**
     * Add user to school group (group-level admin)
     * 
     * @param int $userId
     * @param int $groupId
     * @param string $groupRole
     * @param bool $canManageSchools
     * @param bool $canManageUsers
     * @param bool $canViewFinancials
     * @return array
     */
    public function addUserToGroup($userId, $groupId, $groupRole = 'group_manager', $canManageSchools = false, $canManageUsers = false, $canViewFinancials = false) {
        try {
            $stmt = $this->db->prepare("
                INSERT INTO school_group_users 
                (user_id, school_group_id, group_role, can_manage_schools, can_manage_users, can_view_financials)
                VALUES (?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE 
                    group_role = VALUES(group_role),
                    can_manage_schools = VALUES(can_manage_schools),
                    can_manage_users = VALUES(can_manage_users),
                    can_view_financials = VALUES(can_view_financials)
            ");
            
            $stmt->execute([
                $userId,
                $groupId,
                $groupRole,
                $canManageSchools ? 1 : 0,
                $canManageUsers ? 1 : 0,
                $canViewFinancials ? 1 : 0
            ]);

            return [
                'success' => true,
                'message' => "User added to group"
            ];
        } catch (Exception $e) {
            return [
                'success' => false,
                'message' => 'Error adding user to group: ' . $e->getMessage()
            ];
        }
    }

    /**
     * Get all groups a user manages
     * 
     * @param int $userId
     * @return array
     */
    public function getUserGroups($userId) {
        try {
            $stmt = $this->db->prepare("
                SELECT 
                    sg.id,
                    sg.name,
                    sg.code,
                    sgu.group_role,
                    sgu.can_manage_schools,
                    sgu.can_manage_users,
                    sgu.can_view_financials,
                    COUNT(DISTINCT sgm.school_id) as member_schools
                FROM school_group_users sgu
                JOIN school_groups sg ON sgu.school_group_id = sg.id
                LEFT JOIN school_group_members sgm ON sg.id = sgm.school_group_id
                WHERE sgu.user_id = ?
                AND (sgu.access_expires_at IS NULL OR sgu.access_expires_at > NOW())
                GROUP BY sg.id
            ");
            $stmt->execute([$userId]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }

    /**
     * Get group administrators and managers
     * 
     * @param int $groupId
     * @return array
     */
    public function getGroupAdministrators($groupId) {
        try {
            $stmt = $this->db->prepare("
                SELECT 
                    u.id,
                    u.email,
                    u.first_name,
                    u.last_name,
                    sgu.group_role,
                    sgu.can_manage_schools,
                    sgu.can_manage_users,
                    sgu.can_view_financials
                FROM school_group_users sgu
                JOIN users u ON sgu.user_id = u.id
                WHERE sgu.school_group_id = ?
                AND (sgu.access_expires_at IS NULL OR sgu.access_expires_at > NOW())
                ORDER BY sgu.group_role DESC
            ");
            $stmt->execute([$groupId]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }

    /**
     * Get comprehensive organization structure
     * Shows schools under groups and users under schools
     * 
     * @param int $groupId
     * @return array
     */
    public function getGroupStructure($groupId) {
        try {
            $groupStmt = $this->db->prepare("
                SELECT id, name, code, subscription_tier, status
                FROM school_groups
                WHERE id = ?
            ");
            $groupStmt->execute([$groupId]);
            $group = $groupStmt->fetch(PDO::FETCH_ASSOC);

            $schools = $this->getGroupSchools($groupId);
            
            $admins = $this->getGroupAdministrators($groupId);

            // Get users in each school
            $schoolUsers = [];
            foreach ($schools as $school) {
                $schoolUsers[$school['id']] = $this->getSchoolUsers($school['id']);
            }

            return [
                'success' => true,
                'group' => $group,
                'schools' => $schools,
                'group_administrators' => $admins,
                'school_users' => $schoolUsers
            ];
        } catch (Exception $e) {
            return [
                'success' => false,
                'message' => 'Error fetching group structure: ' . $e->getMessage()
            ];
        }
    }

    /**
     * Check if user has access to a specific school
     * 
     * @param int $userId
     * @param int $schoolId
     * @return bool
     */
    public function userHasSchoolAccess($userId, $schoolId) {
        try {
            $stmt = $this->db->prepare("
                SELECT id FROM user_school_access
                WHERE user_id = ? AND school_id = ?
                AND (access_expires_at IS NULL OR access_expires_at > NOW())
                LIMIT 1
            ");
            $stmt->execute([$userId, $schoolId]);
            return $stmt->rowCount() > 0;
        } catch (Exception $e) {
            return false;
        }
    }

    /**
     * Get user's primary school
     * 
     * @param int $userId
     * @return array|null
     */
    public function getUserPrimarySchool($userId) {
        try {
            $stmt = $this->db->prepare("
                SELECT 
                    s.id,
                    s.name,
                    s.code,
                    usa.role_in_school
                FROM user_school_access usa
                JOIN schools s ON usa.school_id = s.id
                WHERE usa.user_id = ? AND usa.is_primary = TRUE
                AND (usa.access_expires_at IS NULL OR usa.access_expires_at > NOW())
                LIMIT 1
            ");
            $stmt->execute([$userId]);
            return $stmt->fetch(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return null;
        }
    }
}
