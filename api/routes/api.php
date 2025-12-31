<?php
/**
 * API Routes - Complete
 */

require_once __DIR__ . '/../controllers/AuthController.php';
require_once __DIR__ . '/../controllers/StudentController.php';
require_once __DIR__ . '/../controllers/TeacherController.php';
require_once __DIR__ . '/../controllers/ClassController.php';
require_once __DIR__ . '/../controllers/AttendanceController.php';
require_once __DIR__ . '/../controllers/InvoiceController.php';
require_once __DIR__ . '/../controllers/ParentController.php';
require_once __DIR__ . '/../controllers/StaffController.php';
require_once __DIR__ . '/../controllers/PaymentController.php';
require_once __DIR__ . '/../controllers/SubjectController.php';
require_once __DIR__ . '/../controllers/ExamController.php';
require_once __DIR__ . '/../controllers/GradeController.php';
require_once __DIR__ . '/../controllers/AssignmentController.php';
require_once __DIR__ . '/../controllers/TimetableController.php';
require_once __DIR__ . '/../controllers/LibraryController.php';
require_once __DIR__ . '/../controllers/TransportController.php';
require_once __DIR__ . '/../controllers/HealthController.php';
require_once __DIR__ . '/../controllers/DisciplineController.php';
require_once __DIR__ . '/../controllers/EventController.php';
require_once __DIR__ . '/../controllers/AlumniController.php';
require_once __DIR__ . '/../controllers/ChatController.php';
require_once __DIR__ . '/../controllers/CommunicationController.php';
require_once __DIR__ . '/../controllers/ReportController.php';
require_once __DIR__ . '/../controllers/AdmissionController.php';
require_once __DIR__ . '/../controllers/UploadController.php';
require_once __DIR__ . '/../controllers/TestController.php';
require_once __DIR__ . '/../controllers/DashboardController.php';

function handleRoute($method, $uri, $params) {
    $uri = trim($uri, '/');
    
    $routes = [
        // Auth
        'POST:auth/login' => fn($p) => (new AuthController())->login($p),
        'POST:auth/register' => fn($p) => (new AuthController())->register($p),
        'POST:auth/refresh' => fn($p) => (new AuthController())->refreshToken($p),
        'POST:auth/logout' => fn($p) => (new AuthController())->logout(),
        'GET:auth/me' => fn($p) => (new AuthController())->me(),
        'POST:auth/impersonate' => fn($p) => (new AuthController())->impersonate($p),
        'POST:auth/forgot-password' => fn($p) => (new AuthController())->forgotPassword($p),
        'POST:auth/verify-reset-token' => fn($p) => (new AuthController())->verifyResetToken($p),
        'POST:auth/reset-password' => fn($p) => (new AuthController())->resetPassword($p),
        
        // Students
        'GET:students' => fn($p) => (new StudentController())->index($p),
        'GET:students/{id}' => fn($p, $id) => (new StudentController())->show($id),
        'POST:students' => fn($p) => (new StudentController())->store($p),
        'PUT:students/{id}' => fn($p, $id) => (new StudentController())->update($id, $p),
        'DELETE:students/{id}' => fn($p, $id) => (new StudentController())->destroy($id),
        
        // Parents
        'GET:parents' => fn($p) => (new ParentController())->index($p),
        'GET:parents/{id}' => fn($p, $id) => (new ParentController())->show($id),
        'POST:parents' => fn($p) => (new ParentController())->store($p),
        'PUT:parents/{id}' => fn($p, $id) => (new ParentController())->update($id, $p),
        'DELETE:parents/{id}' => fn($p, $id) => (new ParentController())->destroy($id),
        'POST:parents/{id}/link-student' => fn($p, $id) => (new ParentController())->linkStudent($id, $p),
        'DELETE:parents/{id}/unlink-student/{sid}' => fn($p, $id, $sid) => (new ParentController())->unlinkStudent($id, $sid),
        
        // Teachers
        'GET:teachers' => fn($p) => (new TeacherController())->index($p),
        'GET:teachers/{id}' => fn($p, $id) => (new TeacherController())->show($id),
        'POST:teachers' => fn($p) => (new TeacherController())->store($p),
        'PUT:teachers/{id}' => fn($p, $id) => (new TeacherController())->update($id, $p),
        'DELETE:teachers/{id}' => fn($p, $id) => (new TeacherController())->destroy($id),
        
        // Staff
        'GET:staff' => fn($p) => (new StaffController())->index($p),
        'GET:staff/{id}' => fn($p, $id) => (new StaffController())->show($id),
        'POST:staff' => fn($p) => (new StaffController())->store($p),
        'PUT:staff/{id}' => fn($p, $id) => (new StaffController())->update($id, $p),
        'DELETE:staff/{id}' => fn($p, $id) => (new StaffController())->destroy($id),
        
        // Classes
        'GET:classes' => fn($p) => (new ClassController())->index($p),
        'GET:classes/{id}' => fn($p, $id) => (new ClassController())->show($id),
        'POST:classes' => fn($p) => (new ClassController())->store($p),
        'PUT:classes/{id}' => fn($p, $id) => (new ClassController())->update($id, $p),
        'DELETE:classes/{id}' => fn($p, $id) => (new ClassController())->destroy($id),
        
        // Subjects
        'GET:subjects' => fn($p) => (new SubjectController())->index($p),
        'GET:subjects/{id}' => fn($p, $id) => (new SubjectController())->show($id),
        'POST:subjects' => fn($p) => (new SubjectController())->store($p),
        'PUT:subjects/{id}' => fn($p, $id) => (new SubjectController())->update($id, $p),
        'DELETE:subjects/{id}' => fn($p, $id) => (new SubjectController())->destroy($id),
        
        // Attendance
        'GET:attendance' => fn($p) => (new AttendanceController())->index($p),
        'POST:attendance' => fn($p) => (new AttendanceController())->store($p),
        'POST:attendance/bulk' => fn($p) => (new AttendanceController())->bulkStore($p),
        'GET:attendance/class/{id}' => fn($p, $id) => (new AttendanceController())->getClassAttendance($id, $p),
        
        // Exams
        'GET:exams' => fn($p) => (new ExamController())->index($p),
        'GET:exams/{id}' => fn($p, $id) => (new ExamController())->show($id),
        'POST:exams' => fn($p) => (new ExamController())->store($p),
        'PUT:exams/{id}' => fn($p, $id) => (new ExamController())->update($id, $p),
        'DELETE:exams/{id}' => fn($p, $id) => (new ExamController())->destroy($id),
        'POST:exams/{id}/marks' => fn($p, $id) => (new ExamController())->enterMarks($id, $p),
        
        // Grades
        'GET:grades' => fn($p) => (new GradeController())->index($p),
        'GET:grades/student/{id}' => fn($p, $id) => (new GradeController())->getStudentReport($id, $p),
        'GET:grades/class/{id}' => fn($p, $id) => (new GradeController())->getClassReport($id, $p),
        
        // Assignments
        'GET:assignments' => fn($p) => (new AssignmentController())->index($p),
        'GET:assignments/{id}' => fn($p, $id) => (new AssignmentController())->show($id),
        'POST:assignments' => fn($p) => (new AssignmentController())->store($p),
        'PUT:assignments/{id}' => fn($p, $id) => (new AssignmentController())->update($id, $p),
        'POST:assignments/{id}/submit' => fn($p, $id) => (new AssignmentController())->submit($id, $p),
        
        // Timetable
        'GET:timetable' => fn($p) => (new TimetableController())->index($p),
        'POST:timetable' => fn($p) => (new TimetableController())->store($p),
        'PUT:timetable/{id}' => fn($p, $id) => (new TimetableController())->update($id, $p),
        'DELETE:timetable/{id}' => fn($p, $id) => (new TimetableController())->destroy($id),
        
        // Finance
        'GET:invoices' => fn($p) => (new InvoiceController())->index($p),
        'GET:invoices/{id}' => fn($p, $id) => (new InvoiceController())->show($id),
        'POST:invoices' => fn($p) => (new InvoiceController())->store($p),
        'PUT:invoices/{id}' => fn($p, $id) => (new InvoiceController())->update($id, $p),
        'POST:invoices/{id}/issue' => fn($p, $id) => (new InvoiceController())->issue($id),
        'GET:payments' => fn($p) => (new PaymentController())->index($p),
        'GET:payments/{id}' => fn($p, $id) => (new PaymentController())->show($id),
        'POST:payments' => fn($p) => (new PaymentController())->store($p),
        'POST:payments/{id}/refund' => fn($p, $id) => (new PaymentController())->refund($id, $p),
        
        // Library
        'GET:library/books' => fn($p) => (new LibraryController())->getBooks($p),
        'POST:library/books' => fn($p) => (new LibraryController())->addBook($p),
        'POST:library/issue' => fn($p) => (new LibraryController())->issueBook($p),
        'POST:library/return/{id}' => fn($p, $id) => (new LibraryController())->returnBook($id),
        'GET:library/overdue/{id}' => fn($p, $id) => (new LibraryController())->getOverdue($id),
        
        // Transport
        'GET:transport/routes/{id}' => fn($p, $id) => (new TransportController())->getRoutes($id),
        'POST:transport/routes' => fn($p) => (new TransportController())->createRoute($p),
        'GET:transport/vehicles/{id}' => fn($p, $id) => (new TransportController())->getVehicles($id),
        'POST:transport/vehicles' => fn($p) => (new TransportController())->createVehicle($p),
        'POST:transport/assign' => fn($p) => (new TransportController())->assignStudent($p),
        
        // Health
        'GET:health' => fn($p) => (new HealthController())->index($p),
        'GET:health/{id}' => fn($p, $id) => (new HealthController())->show($id),
        'POST:health' => fn($p) => (new HealthController())->store($p),
        'PUT:health/{id}' => fn($p, $id) => (new HealthController())->update($id, $p),
        
        // Discipline
        'GET:discipline' => fn($p) => (new DisciplineController())->index($p),
        'GET:discipline/{id}' => fn($p, $id) => (new DisciplineController())->show($id),
        'POST:discipline' => fn($p) => (new DisciplineController())->store($p),
        'POST:discipline/{id}/resolve' => fn($p, $id) => (new DisciplineController())->resolve($id, $p),
        
        // Events
        'GET:events' => fn($p) => (new EventController())->index($p),
        'GET:events/{id}' => fn($p, $id) => (new EventController())->show($id),
        'POST:events' => fn($p) => (new EventController())->store($p),
        'PUT:events/{id}' => fn($p, $id) => (new EventController())->update($id, $p),
        'DELETE:events/{id}' => fn($p, $id) => (new EventController())->destroy($id),
        
        // Alumni
        'GET:alumni' => fn($p) => (new AlumniController())->index($p),
        'GET:alumni/{id}' => fn($p, $id) => (new AlumniController())->show($id),
        'POST:alumni' => fn($p) => (new AlumniController())->store($p),
        'PUT:alumni/{id}' => fn($p, $id) => (new AlumniController())->update($id, $p),
        
        // Chat
        'GET:chat/threads' => fn($p) => (new ChatController())->getThreads(),
        'GET:chat/threads/{id}/messages' => fn($p, $id) => (new ChatController())->getMessages($id, $p),
        'POST:chat/threads' => fn($p) => (new ChatController())->createThread($p),
        'POST:chat/threads/{id}/messages' => fn($p, $id) => (new ChatController())->sendMessage($id, $p),
        
        // Communication
        'GET:templates/{id}' => fn($p, $id) => (new CommunicationController())->getTemplates($id),
        'POST:templates' => fn($p) => (new CommunicationController())->createTemplate($p),
        'POST:messaging/send' => fn($p) => (new CommunicationController())->sendBulkMessage($p),
        'GET:logs/sms' => fn($p) => (new CommunicationController())->getSmsLogs($p),
        'GET:logs/email' => fn($p) => (new CommunicationController())->getEmailLogs($p),
        
        // Reports & Analytics
        'GET:dashboard/stats/{id}' => fn($p, $id) => (new ReportController())->getDashboardStats($id),
        'GET:reports/attendance' => fn($p) => (new ReportController())->getAttendanceReport($p),
        'GET:reports/financial' => fn($p) => (new ReportController())->getFinancialReport($p),
        'GET:reports/academic' => fn($p) => (new ReportController())->getAcademicReport($p),
        'GET:analytics/predictions/{id}' => fn($p, $id) => (new ReportController())->getPredictions($id),
        
        // Admissions
        'GET:admissions' => fn($p) => (new AdmissionController())->index($p),
        'GET:admissions/{id}' => fn($p, $id) => (new AdmissionController())->show($id),
        'POST:admissions' => fn($p) => (new AdmissionController())->store($p),
        'PUT:admissions/{id}/status' => fn($p, $id) => (new AdmissionController())->updateStatus($id, $p),
        'POST:admissions/{id}/enroll' => fn($p, $id) => (new AdmissionController())->enroll($id),
        
        // Uploads
        'POST:uploads/photo/{type}/{id}' => fn($p, $type, $id) => (new UploadController())->uploadProfilePhoto($type, $id),
        'POST:uploads/document/{type}/{id}' => fn($p, $type, $id) => (new UploadController())->uploadDocument($type, $id, $p['document_type'] ?? 'general'),
        'POST:uploads/multiple/{type}/{id}' => fn($p, $type, $id) => (new UploadController())->uploadMultiple($type, $id),
        'GET:uploads/documents/{type}/{id}' => fn($p, $type, $id) => (new UploadController())->getDocuments($type, $id),
        'DELETE:uploads/{id}' => fn($p, $id) => (new UploadController())->deleteDocument($id),
        'GET:uploads/file/{path}' => fn($p, $path) => (new UploadController())->serveFile($path),
        
        // PDF Generation
        'GET:pdf/invoice/{id}' => fn($p, $id) => (new InvoiceController())->generatePDF($id),
        'GET:pdf/report-card/{studentId}/{termId}' => fn($p, $sid, $tid) => (new ReportController())->generateReportCard($sid, $tid),
        
        // Test & Validation (Developer Only)
        'GET:test/validate-endpoints' => fn($p) => (new TestController())->validateEndpoints(),
        'GET:test/validate-database' => fn($p) => (new TestController())->validateDatabase(),
        'GET:test/button-audit' => fn($p) => (new TestController())->getButtonAudit(),
        'GET:test/role-dashboards' => fn($p) => (new TestController())->getRoleDashboardReport(),
        
        // Dashboard Metrics (Role-specific)
        'GET:dashboard/{role}/metrics' => fn($p, $role) => (new DashboardController())->getMetrics($role),
        'GET:messages/unread' => fn($p) => (new DashboardController())->getUnreadMessages(),
        'GET:dashboard/activity' => fn($p) => (new DashboardController())->getRecentActivity(),
    ];
    
    $routeKey = "{$method}:{$uri}";
    
    if (isset($routes[$routeKey])) {
        return $routes[$routeKey]($params);
    }
    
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
