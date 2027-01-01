<?php
/**
 * Role-Based Access Control Middleware
 */

require_once __DIR__ . '/../config/config.php';
require_once __DIR__ . '/AuthMiddleware.php';
require_once __DIR__.'/../services/SchoolOperations.php';

class RBACMiddleware {
    
    // Role hierarchy (higher = more permissions)
    private static $roleHierarchy = [
        ROLE_STUDENT => 1,
        ROLE_PARENT => 2,
        ROLE_TEACHER => 3,
        ROLE_ADMIN => 4,
        ROLE_MASTER => 5,
        ROLE_DEVELOPER => 6
    ];
    
    // Permission matrix
    private static $permissions = [
        // Explicit checkpoint2 policies. Owner is normalized to master; scope is checked separately.
        'diagnostics.view' => [ROLE_MASTER, ROLE_DEVELOPER],
        'analytics.view' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'discipline.notify' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'payments.refund' => [ROLE_MASTER, ROLE_DEVELOPER],
        'payroll.view' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'payroll.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'payroll.process' => [ROLE_MASTER, ROLE_DEVELOPER],
        'reports.financial' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'contacts.view' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'contacts.manage' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'campaigns.view' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'campaigns.manage' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'campaigns.send' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'credits.view' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        // No browser role is a settled-payment service or an outbox accounting worker.
        'credits.settle' => [],
        'credits.deduct' => [],
        // Students
        'students.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'students.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'students.update' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'students.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Teachers
        'teachers.view' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER],
        'teachers.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'teachers.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'teachers.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Classes
        'classes.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'classes.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'classes.update' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'classes.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Parents
        'parents.view' => [ROLE_PARENT, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'parents.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'parents.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'parents.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Attendance
        'attendance.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'attendance.create' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'attendance.update' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'attendance.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Exams
        'exams.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'exams.create' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'exams.update' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'exams.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Subjects
        'subjects.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'subjects.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'subjects.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'subjects.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],

        // Admissions
        'admissions.view' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'admissions.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'admissions.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'admissions.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Timetable
        'timetable.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'timetable.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'timetable.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'timetable.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Finance
        'finance.view' => [ROLE_PARENT, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'finance.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'finance.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'finance.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Invoices
        'invoices.view' => [ROLE_PARENT, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'invoices.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'invoices.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'invoices.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Payments
        'payments.view' => [ROLE_PARENT, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'payments.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'payments.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Grades
        'grades.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'grades.create' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'grades.update' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'grades.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Assignments
        'assignments.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'assignments.create' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'assignments.update' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'assignments.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Health Records
        'health.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'health.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'health.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'health.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Discipline Records
        'discipline.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'discipline.create' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'discipline.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'discipline.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Library
        'library.view' => [ROLE_STAFF, ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'library.create' => [ROLE_STAFF, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'library.update' => [ROLE_STAFF, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'library.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Transport
        'transport.view' => [ROLE_STAFF, ROLE_DRIVER, ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'transport.create' => [ROLE_STAFF, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'transport.update' => [ROLE_STAFF, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'transport.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Drivers
        'drivers.view' => [ROLE_DRIVER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'drivers.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'drivers.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'drivers.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Alumni
        'alumni.view' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'alumni.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'alumni.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'alumni.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Accounting
        'accounting.view' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'accounting.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'accounting.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Communication
        'communication.view' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'communication.send' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'communication.templates' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'templates.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'templates.view' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'templates.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'templates.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Chat
        'chat.view' => [ROLE_STAFF, ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'chat.send' => [ROLE_STAFF, ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Tasks
        'tasks.view' => [ROLE_STAFF, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'tasks.create' => [ROLE_STAFF, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'tasks.update' => [ROLE_STAFF, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'tasks.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Events (only admins/teachers can create)
        'events.view' => [ROLE_STAFF, ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'events.create' => [ROLE_STAFF, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'events.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'events.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],

        // Opportunity hub: everyone can view role-targeted publications; school leadership manages them.
        'opportunities.view' => [ROLE_DRIVER, ROLE_STAFF, ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'opportunities.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'opportunities.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'opportunities.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'assist.suggest' => [ROLE_STAFF, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Rooms
        'rooms.view' => [ROLE_STUDENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'rooms.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'rooms.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'rooms.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Staff
        'staff.view' => [ROLE_STAFF, ROLE_ADMIN, ROLE_MASTER],
        'staff.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'staff.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'staff.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Reports
        'reports.view' => [ROLE_ADMIN, ROLE_MASTER],
        'reports.generate' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Settings
        'settings.view' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'settings.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Schools (multi-school)
        'schools.view' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'schools.create' => [ROLE_MASTER, ROLE_DEVELOPER],
        'schools.update' => [ROLE_MASTER, ROLE_DEVELOPER],
        'schools.delete' => [ROLE_DEVELOPER],
        
        // Developer Tools
        'admissions.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'admissions.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'admissions.enroll' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'assignments.submit' => [ROLE_STUDENT],
        'assignments.grade' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'discipline.resolve' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'library.edit' => [ROLE_STAFF, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'library.issue' => [ROLE_STAFF, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'library.return' => [ROLE_STAFF, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'tasks.edit' => [ROLE_STAFF, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'transport.assign' => [ROLE_STAFF, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'schools.edit' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'uploads.create' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_STAFF, ROLE_DRIVER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'uploads.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_STAFF, ROLE_DRIVER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'uploads.delete' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_STAFF, ROLE_DRIVER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'users.view' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'users.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'users.edit' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'users.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'developer.access' => [ROLE_DEVELOPER],
        'developer.impersonate' => [ROLE_DEVELOPER],
        'developer.logs' => [ROLE_DEVELOPER],
        'developer.api_test' => [ROLE_DEVELOPER],
    ];
    
    public static function requireRole($requiredRoles) {
        $payload = AuthMiddleware::authenticate();
        if (!self::allowsRole($payload, (array)$requiredRoles)) {
            self::forbidden('Insufficient permissions');
        }
        return $payload;
    }

    public static function allowsRole(array $actor, array $roles): bool
    {
        $role = $actor['role'] ?? '';
        return $role === ROLE_DEVELOPER || in_array($role, $roles, true)
            || ($role === 'owner' && in_array(ROLE_MASTER, $roles, true));
    }

    public static function requirePermission($permission) {
        $payload = AuthMiddleware::authenticate();
        if (!isset(self::$permissions[$permission])) {
            self::forbidden('Unknown permission');
        }
        if (!self::allowsPermission($payload, $permission)) {
            self::forbidden('Insufficient permissions for this action');
        }
        return $payload;
    }

    public static function allowsPermission(array $actor, string $permission, ?array $custom = null): bool
    {
        $role = $actor['role'] ?? '';
        if (!self::allowsCampusData($role, $permission) || SchoolOperations::restricted($actor,$permission)) return false;
        if (!empty($actor['school_id']) && in_array($role,['master','admin','teacher','staff'],true)) {
            require_once __DIR__.'/../services/SchoolGovernanceStore.php';
            $category = SchoolGovernanceStore::permissionCategory($permission);
            if ($category !== null) {
                // PHP request-local, including navigation and custom grants.
                static $policy = [];
                $school = (int)$actor['school_id'];
                $rules = $policy[$school] ??= SchoolGovernanceStore::config($school);
                if ($rules['policy_revision'] && !($rules['role_permissions'][$role][$category] ?? true)) return false;
            }
        }
        return isset(self::$permissions[$permission]) && (
            self::hasPermission($role, $permission)
            || isset(($custom ?? self::schoolCustomPermissions($actor))[$permission])
        );
    }

    public static function hasPermission($userRole, $permission) {
        if (!isset(self::$permissions[$permission]) || !self::allowsCampusData($userRole, $permission)) {
            return false;
        }

        if ($userRole === 'owner') {
            return in_array(ROLE_MASTER,self::$permissions[$permission],true)
                || (self::$permissions[$permission]!==[] && !str_starts_with($permission,'developer.')
                    && !in_array($permission,['schools.delete','assignments.submit'],true));
        }
        return in_array($userRole, self::$permissions[$permission],true);
    }

    // These boundaries apply to built-in and custom school roles alike.
    private static function allowsCampusData(string $role, string $permission): bool
    {
        [$resource, $operation] = array_pad(explode('.', $permission, 2), 2, '');
        $read = $operation === 'view';
        $access = match ($resource) {
            'students' => $read ? ['student','parent','teacher','admin','master','owner'] : ['admin','master','owner'],
            'parents' => $read ? ['parent','admin','master','owner'] : ['admin','master','owner'],
            'drivers' => $read ? ['driver','admin','master','owner'] : ['admin','owner'],
            'users', 'settings' => ['admin','master','owner'],
            'schools' => $read ? ['master','owner'] : ['owner'],
            'assignments' => match ($operation) {
                'submit' => ['student'],
                'grade' => ['teacher','admin','owner'],
                'view' => ['student','parent','teacher','admin','master','owner'],
                default => ['teacher','admin','master','owner'],
            },
            'classes', 'subjects', 'attendance', 'timetable', 'exams' => $read
                ? ['student','parent','teacher','admin','master','owner']
                : ['teacher','admin','master','owner'],
            'teachers' => $read ? ['teacher','admin','master','owner'] : ['admin','owner'],
            'staff' => $read ? ['staff','admin','master','owner'] : ['admin','owner'],
            'grades' => $read ? ['student','parent','teacher','admin','master','owner'] : ['teacher','admin','owner'],
            'library' => $read ? ['student','parent','teacher','staff','admin','master','owner'] : ['staff','admin','owner'],
            'reports' => $read ? ['admin','master','owner'] : null,
            'transport' => $read ? ['student','parent','staff','driver','admin','master','owner'] : ['staff','admin','owner'],
            'health' => $read ? ['student','parent','admin','owner'] : ['admin','owner'],
            default => null,
        };
        return $access === null || in_array($role, $access, true);
    }

    public static function requireSchoolPermission(string $permission, bool $write = false): array
    {
        $actor = AuthMiddleware::authenticate();
        $school = (int)($actor['school_id'] ?? 0);
        if (!$school) self::forbidden('No active school selected');

        $authority = AuthMiddleware::actorSchoolAuthority($actor);
        if (!$authority || $authority['role']!==$actor['role'] || ($write && $authority['access_level']==='view')) {
            self::forbidden('School membership does not permit this operation');
        }
        if (!self::allowsPermission($actor, $permission)) {
            self::forbidden('Insufficient permissions for this action');
        }
        return $actor;
    }

    /** Canonical permission keys exposed to the school-role editor. */
    public static function permissionCatalog(): array {
        $catalog=[];
        $nonDelegable=['credits.settle','credits.deduct','payments.refund','payroll.process'];
        foreach(array_keys(self::$permissions) as $key){
            if(str_starts_with($key,'developer.')||in_array($key,$nonDelegable,true))continue;
            [$module,$action]=array_pad(explode('.',$key,2),2,'');
            $catalog[]=['key'=>$key,'module'=>$module,'action'=>$action];
        }
        usort($catalog,fn($a,$b)=>strcmp($a['key'],$b['key']));
        return $catalog;
    }

    /** Permission keys granted by active whole-school custom roles for the selected person type. */
    public static function schoolCustomPermissions(array $actor): array
    {
        if (empty($actor['user_id']) || empty($actor['school_id'])) return [];
        try {
            $query = getDB()->prepare("SELECT DISTINCT rp.permission_key
                FROM user_school_custom_roles ucr
                JOIN school_custom_roles r ON r.id=ucr.role_id AND r.school_id=ucr.school_id AND r.status='active'
                JOIN school_custom_role_permissions rp ON rp.role_id=r.id
                WHERE ucr.user_id=? AND ucr.school_id=? AND ucr.scope_type='school' AND ucr.scope_id=0
                    AND (BINARY r.person_type=? OR (r.person_type='admin' AND ? IN ('admin','master','owner')))");
            $role = $actor['role'] ?? '';
            $query->execute([$actor['user_id'], $actor['school_id'], $role, $role]);
            return array_fill_keys($query->fetchAll(PDO::FETCH_COLUMN), true);
        } catch (PDOException $error) {
            error_log('Custom role lookup unavailable: '.$error->getCode());
            return [];
        }
    }
    
    public static function isHigherRole($role1, $role2) {
        $level1 = self::$roleHierarchy[$role1] ?? 0;
        $level2 = self::$roleHierarchy[$role2] ?? 0;
        return $level1 > $level2;
    }
    
    public static function checkSubscriptionFeature($schoolId, $feature) {
        require_once __DIR__ . '/../config/db.php';
        $db = getDB();
        
        $tierFeatures = [
            TIER_ESSENTIAL => [
                'students', 'teachers', 'classes', 'attendance', 'basic_fees', 'basic_reports'
            ],
            TIER_PRESTIGE => [
                'students', 'teachers', 'classes', 'attendance', 'basic_fees', 'basic_reports',
                'timetable', 'library', 'transport', 'analytics', 'custom_reports', 'bulk_sms'
            ],
            TIER_LEGACY => [
                'students', 'teachers', 'classes', 'attendance', 'basic_fees', 'basic_reports',
                'timetable', 'library', 'transport', 'analytics', 'custom_reports', 'bulk_sms',
                'ai_predictions', 'advanced_integrations', 'dedicated_support', 'custom_branding',
                'alumni', 'health', 'multi_campus', 'accounting'
            ]
        ];
        
        $stmt = $db->prepare("
            SELECT tier FROM subscriptions 
            WHERE school_id = ? AND status = 'active' AND expiry_date > NOW()
            LIMIT 1
        ");
        $stmt->execute([$schoolId]);
        $subscription = $stmt->fetch();
        
        if (!$subscription) {
            return false;
        }
        
        $tier = $subscription['tier'];
        return in_array($feature, $tierFeatures[$tier] ?? []);
    }
    
    private static function forbidden($message) {
        http_response_code(403);
        header('Content-Type: application/json');
        echo json_encode([
            'success' => false,
            'message' => $message,
            'data' => null
        ]);
        exit;
    }
}
