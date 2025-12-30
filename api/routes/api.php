<?php
/**
 * API Routes
 */

require_once __DIR__ . '/../controllers/AuthController.php';
require_once __DIR__ . '/../controllers/StudentController.php';
require_once __DIR__ . '/../controllers/TeacherController.php';
require_once __DIR__ . '/../controllers/ClassController.php';
require_once __DIR__ . '/../controllers/AttendanceController.php';
require_once __DIR__ . '/../controllers/InvoiceController.php';

function handleRoute($method, $uri, $params) {
    $uri = trim($uri, '/');
    $segments = explode('/', $uri);
    
    $routes = [
        // Auth
        'POST:auth/login' => fn($p) => (new AuthController())->login($p),
        'POST:auth/register' => fn($p) => (new AuthController())->register($p),
        'POST:auth/refresh' => fn($p) => (new AuthController())->refreshToken($p),
        'POST:auth/logout' => fn($p) => (new AuthController())->logout(),
        'GET:auth/me' => fn($p) => (new AuthController())->me(),
        'POST:auth/impersonate' => fn($p) => (new AuthController())->impersonate($p),
        
        // Students
        'GET:students' => fn($p) => (new StudentController())->index($p),
        'GET:students/{id}' => fn($p, $id) => (new StudentController())->show($id),
        'POST:students' => fn($p) => (new StudentController())->store($p),
        'PUT:students/{id}' => fn($p, $id) => (new StudentController())->update($id, $p),
        'DELETE:students/{id}' => fn($p, $id) => (new StudentController())->destroy($id),
        
        // Teachers
        'GET:teachers' => fn($p) => (new TeacherController())->index($p),
        'GET:teachers/{id}' => fn($p, $id) => (new TeacherController())->show($id),
        'POST:teachers' => fn($p) => (new TeacherController())->store($p),
        'PUT:teachers/{id}' => fn($p, $id) => (new TeacherController())->update($id, $p),
        'DELETE:teachers/{id}' => fn($p, $id) => (new TeacherController())->destroy($id),
        
        // Classes
        'GET:classes' => fn($p) => (new ClassController())->index($p),
        'GET:classes/{id}' => fn($p, $id) => (new ClassController())->show($id),
        'POST:classes' => fn($p) => (new ClassController())->store($p),
        'PUT:classes/{id}' => fn($p, $id) => (new ClassController())->update($id, $p),
        'DELETE:classes/{id}' => fn($p, $id) => (new ClassController())->destroy($id),
        
        // Attendance
        'GET:attendance' => fn($p) => (new AttendanceController())->index($p),
        'POST:attendance' => fn($p) => (new AttendanceController())->store($p),
        'POST:attendance/bulk' => fn($p) => (new AttendanceController())->bulkStore($p),
        'GET:attendance/class/{id}' => fn($p, $id) => (new AttendanceController())->getClassAttendance($id, $p),
        
        // Invoices
        'GET:invoices' => fn($p) => (new InvoiceController())->index($p),
        'GET:invoices/{id}' => fn($p, $id) => (new InvoiceController())->show($id),
        'POST:invoices' => fn($p) => (new InvoiceController())->store($p),
        'PUT:invoices/{id}' => fn($p, $id) => (new InvoiceController())->update($id, $p),
        'POST:invoices/{id}/issue' => fn($p, $id) => (new InvoiceController())->issue($id),
        'POST:invoices/{id}/send' => fn($p, $id) => (new InvoiceController())->send($id, $p),
    ];
    
    // Match route
    $routeKey = "{$method}:{$uri}";
    
    // Direct match
    if (isset($routes[$routeKey])) {
        return $routes[$routeKey]($params);
    }
    
    // Pattern match with {id}
    foreach ($routes as $pattern => $handler) {
        $regex = preg_replace('/\{[^}]+\}/', '([^/]+)', $pattern);
        $regex = str_replace('/', '\/', $regex);
        if (preg_match("/^{$regex}$/", $routeKey, $matches)) {
            array_shift($matches);
            return $handler($params, ...$matches);
        }
    }
    
    http_response_code(404);
    return ['success' => false, 'message' => 'Route not found', 'data' => null];
}
