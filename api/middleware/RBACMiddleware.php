<?php
/**
 * Role-Based Access Control Middleware
 */

require_once __DIR__ . '/../config/config.php';
require_once __DIR__ . '/AuthMiddleware.php';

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
        // Students
        'students.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'students.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'students.update' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'students.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Teachers
        'teachers.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'teachers.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'teachers.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'teachers.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Classes
        'classes.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'classes.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'classes.update' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'classes.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Attendance
        'attendance.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'attendance.create' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'attendance.update' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'attendance.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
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
        
        // Accounting
        'accounting.view' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'accounting.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'accounting.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Communication
        'communication.view' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'communication.send' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'communication.templates' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Chat
        'chat.view' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'chat.send' => [ROLE_STUDENT, ROLE_PARENT, ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Reports
        'reports.view' => [ROLE_TEACHER, ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'reports.generate' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Settings
        'settings.view' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        'settings.update' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],
        
        // Schools (multi-school)
        'schools.view' => [ROLE_MASTER, ROLE_DEVELOPER],
        'schools.create' => [ROLE_MASTER, ROLE_DEVELOPER],
        'schools.update' => [ROLE_MASTER, ROLE_DEVELOPER],
        'schools.delete' => [ROLE_DEVELOPER],
        
        // Developer Tools
        'developer.access' => [ROLE_DEVELOPER],
        'developer.impersonate' => [ROLE_DEVELOPER],
        'developer.logs' => [ROLE_DEVELOPER],
        'developer.api_test' => [ROLE_DEVELOPER],
    ];
    
    public static function requireRole($requiredRoles) {
        $payload = AuthMiddleware::authenticate();
        $userRole = $payload['role'] ?? '';
        
        if (!is_array($requiredRoles)) {
            $requiredRoles = [$requiredRoles];
        }
        
        // Developer can access everything
        if ($userRole === ROLE_DEVELOPER) {
            return $payload;
        }
        
        if (!in_array($userRole, $requiredRoles)) {
            self::forbidden('Insufficient permissions');
        }
        
        return $payload;
    }
    
    public static function requirePermission($permission) {
        $payload = AuthMiddleware::authenticate();
        $userRole = $payload['role'] ?? '';
        
        // Developer can access everything
        if ($userRole === ROLE_DEVELOPER) {
            return $payload;
        }
        
        if (!isset(self::$permissions[$permission])) {
            self::forbidden('Unknown permission');
        }
        
        if (!in_array($userRole, self::$permissions[$permission])) {
            self::forbidden('Insufficient permissions for this action');
        }
        
        return $payload;
    }
    
    public static function hasPermission($userRole, $permission) {
        if ($userRole === ROLE_DEVELOPER) {
            return true;
        }
        
        if (!isset(self::$permissions[$permission])) {
            return false;
        }
        
        return in_array($userRole, self::$permissions[$permission]);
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
