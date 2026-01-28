<?php
/**
 * API Health & Debug Endpoint
 */
header('Content-Type: application/json');

require_once 'config/db.php';
require_once 'middleware/AuthMiddleware.php';

$action = $_GET['action'] ?? 'health';

try {
    $db = Database::getInstance()->getConnection();
    
    switch ($action) {
        case 'full':
            // Full system check
            $checks = [
                'database' => ['status' => 'connected'],
                'jwt_config' => [
                    'secret_set' => defined('JWT_SECRET') && JWT_SECRET !== '',
                    'expiry_hours' => JWT_EXPIRY / 3600,
                ],
                'tables' => [],
                'controllers' => [],
                'middleware' => ['auth' => class_exists('AuthMiddleware')],
            ];
            
            // Check critical tables
            $critical_tables = ['users', 'students', 'teachers', 'admissions', 'transport_routes', 'transport_vehicles'];
            foreach ($critical_tables as $table) {
                try {
                    $result = $db->query("SELECT COUNT(*) FROM {$table}")->fetchColumn();
                    $checks['tables'][$table] = ['rows' => $result];
                } catch (Exception $e) {
                    $checks['tables'][$table] = ['error' => $e->getMessage()];
                }
            }
            
            // Check controller files
            $controllers = ['StudentController', 'TeacherController', 'AuthController', 'DashboardController'];
            foreach ($controllers as $controller) {
                $file = __DIR__ . '/controllers/' . $controller . '.php';
                $checks['controllers'][$controller] = ['exists' => file_exists($file)];
            }
            
            echo json_encode(['status' => 'ok', 'checks' => $checks], JSON_PRETTY_PRINT);
            break;
            
        case 'test_students':
            // Try to fetch students (requires auth)
            $headers = getallheaders();
            $auth = $headers['Authorization'] ?? '';
            
            if (empty($auth)) {
                echo json_encode(['error' => 'No Authorization header. Use: Authorization: Bearer TOKEN'], JSON_PRETTY_PRINT);
                break;
            }
            
            $user = AuthMiddleware::authenticate();
            $stmt = $db->prepare("SELECT id, first_name, last_name, student_id FROM students LIMIT 5");
            $stmt->execute();
            $students = $stmt->fetchAll();
            
            echo json_encode(['success' => true, 'students' => $students], JSON_PRETTY_PRINT);
            break;
            
        case 'health':
        default:
            echo json_encode([
                'status' => 'healthy',
                'timestamp' => date('c'),
                'message' => 'API is operational',
                'usage' => [
                    '?action=health' => 'This help message',
                    '?action=full' => 'Full system diagnostics',
                    '?action=test_students' => 'Test /students endpoint (requires auth header)',
                ]
            ], JSON_PRETTY_PRINT);
            break;
    }
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()], JSON_PRETTY_PRINT);
}
?>
