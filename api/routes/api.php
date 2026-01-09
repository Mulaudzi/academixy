<?php
/**
 * API Routes - Complete with Export and Delete endpoints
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
require_once __DIR__ . '/../controllers/ExportController.php';
require_once __DIR__ . '/../controllers/SetupController.php';
require_once __DIR__ . '/../controllers/NotificationController.php';
require_once __DIR__ . '/../controllers/SystemHealthController.php';

function handleRoute($method, $uri, $params) {
    $uri = trim($uri, '/');
    
    $routes = [
        // ==================== HEALTH CHECK ENDPOINTS ====================
        'GET:health' => fn($p) => (new SystemHealthController())->check(),
        'GET:health/detailed' => fn($p) => (new SystemHealthController())->detailed(),
        'GET:ping' => fn($p) => (new SystemHealthController())->ping(),
        
        // ==================== TEST ENDPOINT ====================
        'GET:test' => fn($p) => ['success' => true, 'message' => 'API is working', 'timestamp' => date('Y-m-d H:i:s')],
        'POST:test' => fn($p) => ['success' => true, 'message' => 'POST is working', 'data' => $p],
        
        // ==================== DEBUG ENDPOINT ====================
        'POST:debug/hash' => fn($p) => [
            'success' => true,
            'password' => $p['password'] ?? 'test123',
            'hash' => password_hash($p['password'] ?? 'test123', PASSWORD_ARGON2ID),
            'algorithm' => 'ARGON2ID'
        ],
        'POST:debug/verify' => fn($p) => [
            'success' => true,
            'password' => $p['password'] ?? '',
            'hash' => $p['hash'] ?? '',
            'valid' => password_verify($p['password'] ?? '', $p['hash'] ?? '')
        ],
        
        // ==================== AUTH ====================
        'POST:auth/login' => fn($p) => (new AuthController())->login($p),
        'POST:auth/register' => fn($p) => (new AuthController())->register($p),
        'POST:auth/refresh' => fn($p) => (new AuthController())->refreshToken($p),
        'POST:auth/logout' => fn($p) => (new AuthController())->logout(),
        'GET:auth/me' => fn($p) => (new AuthController())->me(),
        'POST:auth/impersonate' => fn($p) => (new AuthController())->impersonate($p),
        'POST:auth/forgot-password' => fn($p) => (new AuthController())->forgotPassword($p),
        'POST:auth/verify-reset-token' => fn($p) => (new AuthController())->verifyResetToken($p),
        'POST:auth/reset-password' => fn($p) => (new AuthController())->resetPassword($p),
        
        // ==================== STUDENTS ====================
        'GET:students' => fn($p) => (new StudentController())->index($p),
        'GET:students/{id}' => fn($p, $id) => (new StudentController())->show($id),
        'GET:students/{id}/associations' => fn($p, $id) => (new StudentController())->getAssociations($id),
        'POST:students' => fn($p) => (new StudentController())->store($p),
        'PUT:students/{id}' => fn($p, $id) => (new StudentController())->update($id, $p),
        'DELETE:students/{id}' => fn($p, $id) => (new StudentController())->destroy($id),
        'GET:export/students/pdf' => fn($p) => (new ExportController())->exportStudentsPdf($p),
        'GET:export/students/csv' => fn($p) => (new ExportController())->exportStudentsCsv($p),
        
        // ==================== PARENTS ====================
        'GET:parents' => fn($p) => (new ParentController())->index($p),
        'GET:parents/{id}' => fn($p, $id) => (new ParentController())->show($id),
        'GET:parents/{id}/associations' => fn($p, $id) => (new ParentController())->getAssociations($id),
        'POST:parents' => fn($p) => (new ParentController())->store($p),
        'PUT:parents/{id}' => fn($p, $id) => (new ParentController())->update($id, $p),
        'DELETE:parents/{id}' => fn($p, $id) => (new ParentController())->destroy($id),
        'POST:parents/{id}/link-student' => fn($p, $id) => (new ParentController())->linkStudent($id, $p),
        'DELETE:parents/{id}/unlink-student/{sid}' => fn($p, $id, $sid) => (new ParentController())->unlinkStudent($id, $sid),
        'GET:export/parents/pdf' => fn($p) => (new ExportController())->exportParentsPdf($p),
        'GET:export/parents/csv' => fn($p) => (new ExportController())->exportParentsCsv($p),
        
        // ==================== TEACHERS ====================
        'GET:teachers' => fn($p) => (new TeacherController())->index($p),
        'GET:teachers/{id}' => fn($p, $id) => (new TeacherController())->show($id),
        'GET:teachers/{id}/associations' => fn($p, $id) => (new TeacherController())->getAssociations($id),
        'POST:teachers' => fn($p) => (new TeacherController())->store($p),
        'PUT:teachers/{id}' => fn($p, $id) => (new TeacherController())->update($id, $p),
        'DELETE:teachers/{id}' => fn($p, $id) => (new TeacherController())->destroy($id),
        'GET:export/teachers/pdf' => fn($p) => (new ExportController())->exportTeachersPdf($p),
        'GET:export/teachers/csv' => fn($p) => (new ExportController())->exportTeachersCsv($p),
        
        // ==================== STAFF ====================
        'GET:staff' => fn($p) => (new StaffController())->index($p),
        'GET:staff/{id}' => fn($p, $id) => (new StaffController())->show($id),
        'GET:staff/{id}/associations' => fn($p, $id) => (new StaffController())->getAssociations($id),
        'POST:staff' => fn($p) => (new StaffController())->store($p),
        'PUT:staff/{id}' => fn($p, $id) => (new StaffController())->update($id, $p),
        'DELETE:staff/{id}' => fn($p, $id) => (new StaffController())->destroy($id),
        'GET:export/staff/pdf' => fn($p) => (new ExportController())->exportStaffPdf($p),
        'GET:export/staff/csv' => fn($p) => (new ExportController())->exportStaffCsv($p),
        
        // ==================== CLASSES ====================
        'GET:classes' => fn($p) => (new ClassController())->index($p),
        'GET:classes/{id}' => fn($p, $id) => (new ClassController())->show($id),
        'GET:classes/{id}/associations' => fn($p, $id) => (new ClassController())->getAssociations($id),
        'POST:classes' => fn($p) => (new ClassController())->store($p),
        'PUT:classes/{id}' => fn($p, $id) => (new ClassController())->update($id, $p),
        'DELETE:classes/{id}' => fn($p, $id) => (new ClassController())->destroy($id),
        'GET:export/classes/pdf' => fn($p) => (new ExportController())->exportClassesPdf($p),
        'GET:export/classes/csv' => fn($p) => (new ExportController())->exportClassesCsv($p),
        
        // ==================== SUBJECTS ====================
        'GET:subjects' => fn($p) => (new SubjectController())->index($p),
        'GET:subjects/{id}' => fn($p, $id) => (new SubjectController())->show($id),
        'POST:subjects' => fn($p) => (new SubjectController())->store($p),
        'PUT:subjects/{id}' => fn($p, $id) => (new SubjectController())->update($id, $p),
        'DELETE:subjects/{id}' => fn($p, $id) => (new SubjectController())->destroy($id),
        'GET:export/subjects/pdf' => fn($p) => (new ExportController())->exportSubjectsPdf($p),
        'GET:export/subjects/csv' => fn($p) => (new ExportController())->exportSubjectsCsv($p),
        
        // ==================== ATTENDANCE ====================
        'GET:attendance' => fn($p) => (new AttendanceController())->index($p),
        'POST:attendance' => fn($p) => (new AttendanceController())->store($p),
        'POST:attendance/bulk' => fn($p) => (new AttendanceController())->bulkStore($p),
        'GET:attendance/class/{id}' => fn($p, $id) => (new AttendanceController())->getClassAttendance($id, $p),
        'GET:export/attendance/pdf' => fn($p) => (new ExportController())->exportAttendancePdf($p),
        'GET:export/attendance/csv' => fn($p) => (new ExportController())->exportAttendanceCsv($p),
        
        // ==================== EXAMS ====================
        'GET:exams' => fn($p) => (new ExamController())->index($p),
        'GET:exams/{id}' => fn($p, $id) => (new ExamController())->show($id),
        'POST:exams' => fn($p) => (new ExamController())->store($p),
        'PUT:exams/{id}' => fn($p, $id) => (new ExamController())->update($id, $p),
        'DELETE:exams/{id}' => fn($p, $id) => (new ExamController())->destroy($id),
        'POST:exams/{id}/marks' => fn($p, $id) => (new ExamController())->enterMarks($id, $p),
        'GET:export/exams/pdf' => fn($p) => (new ExportController())->exportExamsPdf($p),
        'GET:export/exams/csv' => fn($p) => (new ExportController())->exportExamsCsv($p),
        
        // ==================== GRADES ====================
        'GET:grades' => fn($p) => (new GradeController())->index($p),
        'GET:grades/student/{id}' => fn($p, $id) => (new GradeController())->getStudentReport($id, $p),
        'GET:grades/class/{id}' => fn($p, $id) => (new GradeController())->getClassReport($id, $p),
        'GET:export/grades/pdf' => fn($p) => (new ExportController())->exportGradesPdf($p),
        'GET:export/grades/csv' => fn($p) => (new ExportController())->exportGradesCsv($p),
        
        // ==================== ASSIGNMENTS ====================
        'GET:assignments' => fn($p) => (new AssignmentController())->index($p),
        'GET:assignments/{id}' => fn($p, $id) => (new AssignmentController())->show($id),
        'POST:assignments' => fn($p) => (new AssignmentController())->store($p),
        'PUT:assignments/{id}' => fn($p, $id) => (new AssignmentController())->update($id, $p),
        'DELETE:assignments/{id}' => fn($p, $id) => (new AssignmentController())->destroy($id),
        'POST:assignments/{id}/submit' => fn($p, $id) => (new AssignmentController())->submit($id, $p),
        'GET:export/assignments/pdf' => fn($p) => (new ExportController())->exportAssignmentsPdf($p),
        'GET:export/assignments/csv' => fn($p) => (new ExportController())->exportAssignmentsCsv($p),
        
        // ==================== TIMETABLE ====================
        'GET:timetable' => fn($p) => (new TimetableController())->index($p),
        'POST:timetable' => fn($p) => (new TimetableController())->store($p),
        'PUT:timetable/{id}' => fn($p, $id) => (new TimetableController())->update($id, $p),
        'DELETE:timetable/{id}' => fn($p, $id) => (new TimetableController())->destroy($id),
        
        // ==================== FINANCE ====================
        'GET:invoices' => fn($p) => (new InvoiceController())->index($p),
        'GET:invoices/{id}' => fn($p, $id) => (new InvoiceController())->show($id),
        'POST:invoices' => fn($p) => (new InvoiceController())->store($p),
        'PUT:invoices/{id}' => fn($p, $id) => (new InvoiceController())->update($id, $p),
        'DELETE:invoices/{id}' => fn($p, $id) => (new InvoiceController())->destroy($id),
        'POST:invoices/{id}/issue' => fn($p, $id) => (new InvoiceController())->issue($id),
        'POST:invoices/{id}/void' => fn($p, $id) => (new InvoiceController())->void($id),
        'GET:payments' => fn($p) => (new PaymentController())->index($p),
        'GET:payments/{id}' => fn($p, $id) => (new PaymentController())->show($id),
        'POST:payments' => fn($p) => (new PaymentController())->store($p),
        'POST:payments/{id}/refund' => fn($p, $id) => (new PaymentController())->refund($id, $p),
        'GET:export/invoices/pdf' => fn($p) => (new ExportController())->exportInvoicesPdf($p),
        'GET:export/invoices/csv' => fn($p) => (new ExportController())->exportInvoicesCsv($p),
        
        // ==================== LIBRARY ====================
        'GET:library/books' => fn($p) => (new LibraryController())->getBooks($p),
        'POST:library/books' => fn($p) => (new LibraryController())->addBook($p),
        'PUT:library/books/{id}' => fn($p, $id) => (new LibraryController())->updateBook($id, $p),
        'DELETE:library/books/{id}' => fn($p, $id) => (new LibraryController())->deleteBook($id),
        'POST:library/issue' => fn($p) => (new LibraryController())->issueBook($p),
        'POST:library/return/{id}' => fn($p, $id) => (new LibraryController())->returnBook($id),
        'GET:library/overdue/{id}' => fn($p, $id) => (new LibraryController())->getOverdue($id),
        'GET:export/library/pdf' => fn($p) => (new ExportController())->exportLibraryPdf($p),
        'GET:export/library/csv' => fn($p) => (new ExportController())->exportLibraryCsv($p),
        
        // ==================== TRANSPORT ====================
        'GET:transport/routes' => fn($p) => (new TransportController())->index($p),
        'GET:transport/routes/{id}' => fn($p, $id) => (new TransportController())->getRoutes($id),
        'POST:transport/routes' => fn($p) => (new TransportController())->createRoute($p),
        'PUT:transport/routes/{id}' => fn($p, $id) => (new TransportController())->updateRoute($id, $p),
        'DELETE:transport/routes/{id}' => fn($p, $id) => (new TransportController())->deleteRoute($id),
        'GET:transport/vehicles' => fn($p) => (new TransportController())->getVehicles($p['school_id'] ?? null),
        'GET:transport/vehicles/{id}' => fn($p, $id) => (new TransportController())->getVehicles($id),
        'POST:transport/vehicles' => fn($p) => (new TransportController())->createVehicle($p),
        'DELETE:transport/vehicles/{id}' => fn($p, $id) => (new TransportController())->deleteVehicle($id),
        'POST:transport/assign' => fn($p) => (new TransportController())->assignStudent($p),
        'GET:export/transport/pdf' => fn($p) => (new ExportController())->exportTransportPdf($p),
        'GET:export/transport/csv' => fn($p) => (new ExportController())->exportTransportCsv($p),
        
        // ==================== HEALTH ====================
        'GET:health' => fn($p) => (new HealthController())->index($p),
        'GET:health/{id}' => fn($p, $id) => (new HealthController())->show($id),
        'POST:health' => fn($p) => (new HealthController())->store($p),
        'PUT:health/{id}' => fn($p, $id) => (new HealthController())->update($id, $p),
        'DELETE:health/{id}' => fn($p, $id) => (new HealthController())->destroy($id),
        'GET:export/health/pdf' => fn($p) => (new ExportController())->exportHealthPdf($p),
        'GET:export/health/csv' => fn($p) => (new ExportController())->exportHealthCsv($p),
        
        // ==================== DISCIPLINE ====================
        'GET:discipline' => fn($p) => (new DisciplineController())->index($p),
        'GET:discipline/{id}' => fn($p, $id) => (new DisciplineController())->show($id),
        'POST:discipline' => fn($p) => (new DisciplineController())->store($p),
        'PUT:discipline/{id}' => fn($p, $id) => (new DisciplineController())->update($id, $p),
        'DELETE:discipline/{id}' => fn($p, $id) => (new DisciplineController())->destroy($id),
        'POST:discipline/{id}/resolve' => fn($p, $id) => (new DisciplineController())->resolve($id, $p),
        'GET:export/discipline/pdf' => fn($p) => (new ExportController())->exportDisciplinePdf($p),
        'GET:export/discipline/csv' => fn($p) => (new ExportController())->exportDisciplineCsv($p),
        
        // ==================== EVENTS ====================
        'GET:events' => fn($p) => (new EventController())->index($p),
        'GET:events/{id}' => fn($p, $id) => (new EventController())->show($id),
        'GET:events/{id}/associations' => fn($p, $id) => (new EventController())->getAssociations($id),
        'POST:events' => fn($p) => (new EventController())->store($p),
        'PUT:events/{id}' => fn($p, $id) => (new EventController())->update($id, $p),
        'DELETE:events/{id}' => fn($p, $id) => (new EventController())->destroy($id),
        'GET:export/events/pdf' => fn($p) => (new ExportController())->exportEventsPdf($p),
        'GET:export/events/csv' => fn($p) => (new ExportController())->exportEventsCsv($p),
        
        // ==================== ALUMNI ====================
        'GET:alumni' => fn($p) => (new AlumniController())->index($p),
        'GET:alumni/{id}' => fn($p, $id) => (new AlumniController())->show($id),
        'POST:alumni' => fn($p) => (new AlumniController())->store($p),
        'PUT:alumni/{id}' => fn($p, $id) => (new AlumniController())->update($id, $p),
        'DELETE:alumni/{id}' => fn($p, $id) => (new AlumniController())->destroy($id),
        'GET:export/alumni/pdf' => fn($p) => (new ExportController())->exportAlumniPdf($p),
        'GET:export/alumni/csv' => fn($p) => (new ExportController())->exportAlumniCsv($p),
        
        // ==================== ADMISSIONS ====================
        'GET:admissions' => fn($p) => (new AdmissionController())->index($p),
        'GET:admissions/{id}' => fn($p, $id) => (new AdmissionController())->show($id),
        'POST:admissions' => fn($p) => (new AdmissionController())->store($p),
        'PUT:admissions/{id}/status' => fn($p, $id) => (new AdmissionController())->updateStatus($id, $p),
        'DELETE:admissions/{id}' => fn($p, $id) => (new AdmissionController())->destroy($id),
        'POST:admissions/{id}/enroll' => fn($p, $id) => (new AdmissionController())->enroll($id),
        
        // ==================== CHAT ====================
        'GET:chat/threads' => fn($p) => (new ChatController())->getThreads(),
        'GET:chat/threads/{id}/messages' => fn($p, $id) => (new ChatController())->getMessages($id, $p),
        'POST:chat/threads' => fn($p) => (new ChatController())->createThread($p),
        'POST:chat/threads/{id}/messages' => fn($p, $id) => (new ChatController())->sendMessage($id, $p),
        
        // ==================== COMMUNICATION ====================
        'GET:templates/{id}' => fn($p, $id) => (new CommunicationController())->getTemplates($id),
        'POST:templates' => fn($p) => (new CommunicationController())->createTemplate($p),
        'GET:communication/recipients/options' => fn($p) => (new CommunicationController())->getRecipientOptions($p),
        'POST:messaging/send' => fn($p) => (new CommunicationController())->sendBulkMessage($p),
        'POST:communication/bulk-send' => fn($p) => (new CommunicationController())->sendBulkMessage($p),
        'GET:logs/sms' => fn($p) => (new CommunicationController())->getSmsLogs($p),
        'GET:logs/email' => fn($p) => (new CommunicationController())->getEmailLogs($p),
        
        // ==================== REPORTS & ANALYTICS ====================
        'GET:reports' => fn($p) => (new ReportController())->index($p),
        'GET:dashboard/stats/{id}' => fn($p, $id) => (new ReportController())->getDashboardStats($id),
        'GET:reports/attendance' => fn($p) => (new ReportController())->getAttendanceReport($p),
        'GET:reports/financial' => fn($p) => (new ReportController())->getFinancialReport($p),
        'GET:reports/academic' => fn($p) => (new ReportController())->getAcademicReport($p),
        'GET:analytics/predictions/{id}' => fn($p, $id) => (new ReportController())->getPredictions($id),
        
        // ==================== UPLOADS ====================
        'POST:uploads/photo/{type}/{id}' => fn($p, $type, $id) => (new UploadController())->uploadProfilePhoto($type, $id),
        'POST:uploads/document/{type}/{id}' => fn($p, $type, $id) => (new UploadController())->uploadDocument($type, $id, $p['document_type'] ?? 'general'),
        'POST:uploads/multiple/{type}/{id}' => fn($p, $type, $id) => (new UploadController())->uploadMultiple($type, $id),
        'GET:uploads/documents/{type}/{id}' => fn($p, $type, $id) => (new UploadController())->getDocuments($type, $id),
        'DELETE:uploads/{id}' => fn($p, $id) => (new UploadController())->deleteDocument($id),
        'GET:uploads/file/{path}' => fn($p, $path) => (new UploadController())->serveFile($path),
        
        // ==================== PDF GENERATION ====================
        'GET:pdf/invoice/{id}' => fn($p, $id) => (new InvoiceController())->generatePDF($id),
        'GET:pdf/report-card/{studentId}/{termId}' => fn($p, $sid, $tid) => (new ReportController())->generateReportCard($sid, $tid),
        
        // ==================== TEST & VALIDATION (Developer Only) ====================
        'GET:test/validate-endpoints' => fn($p) => (new TestController())->validateEndpoints(),
        'GET:test/validate-database' => fn($p) => (new TestController())->validateDatabase(),
        'GET:test/button-audit' => fn($p) => (new TestController())->getButtonAudit(),
        'GET:test/role-dashboards' => fn($p) => (new TestController())->getRoleDashboardReport(),
        
        // ==================== DASHBOARD METRICS (Role-specific) ====================
        'GET:dashboard/{role}/metrics' => fn($p, $role) => (new DashboardController())->getMetrics($role),
        'GET:messages/unread' => fn($p) => (new DashboardController())->getUnreadMessages(),
        'GET:dashboard/activity' => fn($p) => (new DashboardController())->getRecentActivity(),
        
        // ==================== NOTIFICATIONS ====================
        'GET:notifications' => fn($p) => (new NotificationController())->index($p),
        'POST:notifications/{id}/read' => fn($p, $id) => (new NotificationController())->markRead($id),
        'POST:notifications/read-all' => fn($p) => (new NotificationController())->markAllRead(),
        
        // ==================== SETUP/SEED ====================
        'POST:setup/seed' => fn($p) => (new SetupController())->seed($p),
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
