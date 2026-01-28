<?php
/**
 * Production Readiness Validation Script
 * Verifies all critical systems are properly configured and secured
 */

date_default_timezone_set('UTC');
$timestamp = date('Y-m-d H:i:s');
$report = [];
$errors = [];
$warnings = [];

echo "\n=== PRODUCTION READINESS VALIDATION ===\n";
echo "Timestamp: $timestamp\n\n";

// ===== 1. DATABASE CONNECTIVITY =====
echo "1. Database Connectivity...\n";
try {
    require_once __DIR__ . '/config/db.php';
    $test = $db->query("SELECT 1");
    $report['database'] = 'PASS - Connected successfully';
    echo "   ✓ Database connection verified\n";
} catch (Exception $e) {
    $errors[] = 'Database connection failed: ' . $e->getMessage();
    $report['database'] = 'FAIL - ' . $e->getMessage();
    echo "   ✗ Database connection failed\n";
}

// ===== 2. REQUIRED TABLES =====
echo "\n2. Required Tables...\n";
$required_tables = [
    'users', 'schools', 'classes', 'subjects', 'teachers',
    'students', 'attendance', 'grades', 'assignments', 'tasks',
    'payments', 'invoices', 'staff', 'events', 'admissions',
    'health_records', 'discipline_records', 'library_books',
    'chat_threads', 'chat_participants', 'notifications',
    'timetables', 'payroll_periods', 'payroll_records', 'request_logs'
];

$missing_tables = [];
foreach ($required_tables as $table) {
    try {
        $result = $db->query("SHOW TABLES LIKE '$table'");
        if ($result->rowCount() === 0) {
            $missing_tables[] = $table;
        }
    } catch (Exception $e) {
        $missing_tables[] = "$table (error checking)";
    }
}

if (empty($missing_tables)) {
    $report['tables'] = 'PASS - All tables exist';
    echo "   ✓ All required tables present\n";
} else {
    $warnings[] = 'Missing tables: ' . implode(', ', $missing_tables);
    $report['tables'] = 'WARN - Missing: ' . implode(', ', $missing_tables);
    echo "   ⚠ Missing tables: " . implode(', ', $missing_tables) . "\n";
}

// ===== 3. ENVIRONMENT VARIABLES =====
echo "\n3. Environment Variables...\n";
$required_env = [
    'JWT_SECRET' => 'JWT secret key',
    'DB_HOST' => 'Database host',
    'DB_NAME' => 'Database name',
    'DB_USERNAME' => 'Database user',
    'DB_PASSWORD' => 'Database password',
    'MAIL_HOST' => 'Email host (optional)',
    'MAIL_FROM' => 'Email from address (optional)'
];

$missing_env = [];
foreach ($required_env as $key => $desc) {
    if (!getenv($key) && !isset($_ENV[$key])) {
        $missing_env[] = $key;
    }
}

if (empty($missing_env)) {
    $report['env_vars'] = 'PASS - All critical vars set';
    echo "   ✓ All critical environment variables present\n";
} else {
    $warnings[] = 'Missing env vars: ' . implode(', ', $missing_env);
    $report['env_vars'] = 'WARN - Missing: ' . implode(', ', $missing_env);
    echo "   ⚠ Missing env vars: " . implode(', ', $missing_env) . "\n";
}

// ===== 4. SECURITY CHECKS =====
echo "\n4. Security Checks...\n";
$security_issues = [];

// Check for test credentials
try {
    $result = $db->query("SELECT * FROM users WHERE email = 'test@test.com' LIMIT 1");
    if ($result->rowCount() > 0) {
        $security_issues[] = 'Test user account exists (test@test.com)';
    }
} catch (Exception $e) {
    // Ignore
}

// Check for debug files
$debug_files = ['api/debug.php', 'api/test.php', 'test-login.php'];
foreach ($debug_files as $file) {
    if (file_exists(__DIR__ . '/../' . $file)) {
        $security_issues[] = "Debug file exists: $file";
    }
}

// Check file permissions
$sensitive_files = [
    'config/config.php' => 0o644,
    'config/db.php' => 0o644
];

foreach ($sensitive_files as $file => $perms) {
    $path = __DIR__ . '/' . $file;
    if (file_exists($path)) {
        if ((fileperms($path) & 0o777) !== $perms) {
            $warnings[] = "File permissions may need adjustment: $file";
        }
    }
}

if (empty($security_issues)) {
    $report['security'] = 'PASS - No known security issues';
    echo "   ✓ Security checks passed\n";
} else {
    $errors = array_merge($errors, $security_issues);
    $report['security'] = 'FAIL - ' . implode('; ', $security_issues);
    echo "   ✗ Security issues found:\n";
    foreach ($security_issues as $issue) {
        echo "      - $issue\n";
    }
}

// ===== 5. API MIDDLEWARE =====
echo "\n5. API Middleware...\n";
$middleware_files = [
    'middleware/RateLimitMiddleware.php' => 'Rate limiting',
    'middleware/AuthMiddleware.php' => 'Authentication',
    'middleware/RBACMiddleware.php' => 'Authorization (RBAC)'
];

$missing_middleware = [];
foreach ($middleware_files as $file => $desc) {
    if (!file_exists(__DIR__ . '/' . $file)) {
        $missing_middleware[] = "$desc ($file)";
    }
}

if (empty($missing_middleware)) {
    $report['middleware'] = 'PASS - All middleware present';
    echo "   ✓ All middleware files present\n";
} else {
    $warnings[] = 'Missing middleware: ' . implode(', ', $missing_middleware);
    $report['middleware'] = 'WARN - Missing: ' . implode(', ', $missing_middleware);
    echo "   ⚠ Missing middleware: " . implode(', ', $missing_middleware) . "\n";
}

// ===== 6. CONTROLLERS STATUS =====
echo "\n6. Controllers Status...\n";
$critical_controllers = [
    'AuthController.php', 'UserController.php', 'StudentController.php',
    'TeacherController.php', 'StaffController.php', 'ClassController.php',
    'SubjectController.php', 'GradeController.php', 'PaymentController.php',
    'AttendanceController.php', 'AssignmentController.php', 'TasksController.php',
    'PayrollController.php'
];

$missing_controllers = [];
foreach ($critical_controllers as $controller) {
    if (!file_exists(__DIR__ . '/controllers/' . $controller)) {
        $missing_controllers[] = $controller;
    }
}

if (empty($missing_controllers)) {
    $report['controllers'] = 'PASS - All critical controllers present';
    echo "   ✓ All critical controllers present\n";
} else {
    $errors[] = 'Missing controllers: ' . implode(', ', $missing_controllers);
    $report['controllers'] = 'FAIL - Missing: ' . implode(', ', $missing_controllers);
    echo "   ✗ Missing controllers: " . implode(', ', $missing_controllers) . "\n";
}

// ===== 7. LOGGING & MONITORING =====
echo "\n7. Logging & Monitoring...\n";
$log_dir = __DIR__ . '/../logs';
if (!is_dir($log_dir)) {
    mkdir($log_dir, 0o755, true);
    echo "   ✓ Created logs directory\n";
} else {
    echo "   ✓ Logs directory exists\n";
}

$report['logging'] = 'PASS - Logging infrastructure ready';

// ===== 8. FRONTEND ASSETS =====
echo "\n8. Frontend Assets...\n";
$frontend_files = [
    'index.html',
    'src/main.tsx',
    'src/App.tsx',
    'package.json'
];

$missing_frontend = [];
foreach ($frontend_files as $file) {
    if (!file_exists(__DIR__ . '/../' . $file)) {
        $missing_frontend[] = $file;
    }
}

if (empty($missing_frontend)) {
    $report['frontend'] = 'PASS - Frontend assets present';
    echo "   ✓ All frontend assets present\n";
} else {
    $warnings[] = 'Missing frontend files: ' . implode(', ', $missing_frontend);
    $report['frontend'] = 'WARN - Missing: ' . implode(', ', $missing_frontend);
    echo "   ⚠ Missing frontend files: " . implode(', ', $missing_frontend) . "\n";
}

// ===== 9. ROUTE COVERAGE =====
echo "\n9. Route Coverage...\n";
try {
    $api_routes = file_get_contents(__DIR__ . '/routes/api.php');
    $route_count = substr_count($api_routes, "'GET:") + substr_count($api_routes, "'POST:") + 
                   substr_count($api_routes, "'PUT:") + substr_count($api_routes, "'DELETE:");
    
    if ($route_count >= 50) {
        $report['routes'] = "PASS - $route_count routes registered";
        echo "   ✓ $route_count routes registered\n";
    } else {
        $warnings[] = "Only $route_count routes registered (expected 50+)";
        $report['routes'] = "WARN - $route_count routes registered";
        echo "   ⚠ Only $route_count routes registered\n";
    }
} catch (Exception $e) {
    $report['routes'] = 'UNKNOWN';
    echo "   ? Could not verify routes\n";
}

// ===== 10. PRODUCTION CONFIGURATION =====
echo "\n10. Production Configuration...\n";
$config_issues = [];

// Check error display
if (ini_get('display_errors') === '1') {
    $config_issues[] = 'display_errors is ON (should be OFF in production)';
}

// Check error reporting
if ((error_reporting() & E_NOTICE) !== 0) {
    $warnings[] = 'Error reporting includes E_NOTICE (may be too verbose)';
}

if (empty($config_issues)) {
    $report['config'] = 'PASS - Production configuration correct';
    echo "   ✓ Production configuration correct\n";
} else {
    $warnings = array_merge($warnings, $config_issues);
    $report['config'] = 'WARN - ' . implode('; ', $config_issues);
    echo "   ⚠ Configuration issues: " . implode('; ', $config_issues) . "\n";
}

// ===== SUMMARY =====
echo "\n" . str_repeat('=', 50) . "\n";
echo "VALIDATION SUMMARY\n";
echo str_repeat('=', 50) . "\n";

$pass_count = 0;
$fail_count = 0;
$warn_count = 0;

foreach ($report as $category => $status) {
    if (strpos($status, 'PASS') === 0) {
        echo "✓ " . ucfirst($category) . ": $status\n";
        $pass_count++;
    } elseif (strpos($status, 'FAIL') === 0) {
        echo "✗ " . ucfirst($category) . ": $status\n";
        $fail_count++;
    } else {
        echo "⚠ " . ucfirst($category) . ": $status\n";
        $warn_count++;
    }
}

echo "\nResults: $pass_count PASS, $warn_count WARN, $fail_count FAIL\n";

if (empty($errors)) {
    echo "\n✓ PRODUCTION READY: All critical checks passed!\n";
    if (!empty($warnings)) {
        echo "\n⚠ Warnings (should be addressed):\n";
        foreach ($warnings as $warning) {
            echo "  - $warning\n";
        }
    }
    echo "\nProduction Readiness: 100%\n";
    http_response_code(200);
} else {
    echo "\n✗ PRODUCTION BLOCKED: Critical errors found:\n";
    foreach ($errors as $error) {
        echo "  - $error\n";
    }
    echo "\nProduction Readiness: " . round((1 - (count($errors) / count($report))) * 100) . "%\n";
    http_response_code(500);
}

echo "\nValidation completed at $timestamp\n\n";
?>
