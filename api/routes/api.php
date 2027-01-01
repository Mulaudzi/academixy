<?php
/**
 * API Routes - Complete with Export and Delete endpoints
 */

require_once __DIR__ . '/../controllers/AuthController.php';
require_once __DIR__ . '/../controllers/CentralAuthController.php';
require_once __DIR__ . '/../services/SchoolAuthorityConsent.php';
require_once __DIR__ . '/../controllers/RegistrationController.php';
require_once __DIR__ . '/../controllers/StudentController.php';
require_once __DIR__ . '/../controllers/TeacherController.php';
require_once __DIR__ . '/../controllers/ClassController.php';
require_once __DIR__ . '/../controllers/AttendanceController.php';
require_once __DIR__ . '/../controllers/InvoiceController.php';
require_once __DIR__ . '/../controllers/ParentController.php';
require_once __DIR__ . '/../controllers/StaffController.php';
require_once __DIR__ . '/../controllers/PeopleImportController.php';
require_once __DIR__ . '/../controllers/PaymentController.php';
require_once __DIR__ . '/../controllers/SubjectController.php';
require_once __DIR__ . '/../controllers/ExamController.php';
require_once __DIR__ . '/../controllers/GradeController.php';
require_once __DIR__ . '/../controllers/AssignmentController.php';
require_once __DIR__ . '/../controllers/ClassroomController.php';
require_once __DIR__ . '/../controllers/TasksController.php';
require_once __DIR__ . '/../controllers/TimetableController.php';
require_once __DIR__ . '/../controllers/LibraryController.php';
require_once __DIR__ . '/../controllers/TransportController.php';
require_once __DIR__ . '/../controllers/DriverController.php';
require_once __DIR__ . '/../controllers/HealthController.php';
require_once __DIR__ . '/../controllers/DisciplineController.php';
require_once __DIR__ . '/../controllers/EventController.php';
require_once __DIR__ . '/../controllers/OpportunityController.php';
require_once __DIR__ . '/../controllers/SuggestionController.php';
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
require_once __DIR__ . '/../controllers/PayrollController.php';
require_once __DIR__ . '/../controllers/SchoolGroupController.php';
require_once __DIR__ . '/../controllers/SubscriptionController.php';
require_once __DIR__ . '/../controllers/SchoolController.php';
require_once __DIR__ . '/../controllers/UserManagementController.php';
require_once __DIR__ . '/../controllers/RoleManagementController.php';
require_once __DIR__ . '/../controllers/SchoolGovernanceController.php';
require_once __DIR__ . '/../controllers/ContactController.php';
require_once __DIR__ . '/../controllers/CampaignController.php';
require_once __DIR__ . '/../controllers/CreditController.php';
require_once __DIR__ . '/../controllers/RoomController.php';
require_once __DIR__ . '/../middleware/CodeToIdConverter.php';
require_once __DIR__ . '/../middleware/CoreScope.php';
require_once __DIR__ . '/../middleware/ModuleScope.php';
require_once __DIR__ . '/../controllers/CoreSettingsController.php';
require_once __DIR__.'/../controllers/CoreReportsController.php';
require_once __DIR__.'/../controllers/TutorialController.php';
require_once __DIR__.'/../middleware/ApplicationContractScope.php';
require_once __DIR__.'/../services/ProviderDisableGuard.php';

function handleRoute($method, $uri, $params) {
    $uri = trim($uri, '/');
    if (getenv('APP_ENV') === 'production'
        && ($uri === 'test' || str_starts_with($uri, 'test/') || $uri === 'setup' || str_starts_with($uri, 'setup/'))) {
        ModuleScope::deny('Not found', 404);
    }
    ProviderDisableGuard::enforce($uri, $method);
    if (str_starts_with($uri,'credits/')) {
        // Legacy endpoints accepted browser payment references and changed a local balance.
        // Keep them retired even when a provider is enabled later.
        return ApiResponse::error('Use school communication credits.',410);
    }
    ModuleScope::enforce($method, $uri, $params);
    ApplicationContractScope::enforce($method, $uri);
    if (!empty($GLOBALS['REQUEST_JSON_INVALID'])) ModuleScope::deny('Invalid JSON object',400);
    if ($method!=='GET' && preg_match('~^users/[^/]+/(?:schools|roles)(?:/|$)~D',$uri)) {
        $member=SchoolOperations::forActor(AuthMiddleware::authenticate());
        if (!$member?->owner) ModuleScope::deny('Only the school owner can change membership or base roles.',403);
    }
    if (getenv('APP_ENV') === 'local' && $method === 'GET' && $uri === 'integrations/sms/status') {
        require_once __DIR__.'/../services/SchoolSmsIntegration.php';
        return SchoolSmsIntegration::status($params);
    }
    if (str_starts_with($uri,'operations/')) {
        require_once __DIR__.'/../controllers/SchoolOperationsController.php';
        return (new SchoolOperationsController())->handle($method, substr($uri,11), $params);
    }
    if (preg_match('~^imports/(classes|subjects)/(preview|commit|operations/([a-f0-9-]{36}))$~D', $uri, $import)
        && $method === (isset($import[3]) ? 'GET' : 'POST')) {
        RBACMiddleware::requireSchoolPermission($import[1].'.create', true);
        require_once __DIR__.'/../controllers/PeopleImportController.php';
        $controller = new PeopleImportController();
        return match ($import[2]) {
            'preview' => $controller->preview($import[1], $params),
            'commit' => $controller->commit($import[1], $params),
            default => $controller->status($import[1], $import[3]),
        };
    }
    if ($method==='GET' && preg_match('~^home/(student|parent|teacher|admin|staff|driver|master|owner|developer)$~D',$uri,$home)) {
        require_once __DIR__.'/../controllers/WorkspaceHomeController.php';
        return (new WorkspaceHomeController(getDB()))->handle($home[1],$params);
    }
    if ($uri === 'admission-conversations' && $method === 'GET') {
        require_once __DIR__.'/../controllers/AdmissionConversationController.php';
        return (new AdmissionConversationController())->handle('list', '', []);
    }
    if (preg_match('~^admission-conversations/([A-Za-z0-9-]{1,24})/(messages|participants)$~D', $uri, $conversation)) {
        $operation = match($method.':'.$conversation[2]) {
            'GET:messages'=>'messages','POST:messages'=>'write','GET:participants'=>'options','PUT:participants'=>'assign',
            default=>null,
        };
        if ($operation!==null) {
            require_once __DIR__.'/../controllers/AdmissionConversationController.php';
            return (new AdmissionConversationController())->handle($operation,$conversation[1],$params);
        }
    }
    if (in_array($method, ['GET','PUT'], true) && preg_match('~^learning/progress/([1-9][0-9]{0,9})$~D', $uri, $progress)) {
        require_once __DIR__.'/../controllers/AcademicProgressController.php';
        return (new AcademicProgressController())->handle((int)$progress[1], $method, $params);
    }
    if ($uri === 'help/assistant/autofill' && $method === 'POST') {
        require_once __DIR__.'/../controllers/LufunoController.php';
        $body = json_decode($GLOBALS['REQUEST_BODY'] ?? '', true);
        return (new LufunoController())->autofill(is_array($body) && !array_is_list($body) ? $body : []);
    }
    if ($uri === 'help/assistant/public' && $method === 'POST') {
        require_once __DIR__.'/../controllers/LufunoController.php';
        $body = json_decode($GLOBALS['REQUEST_BODY'] ?? '', true);
        return (new LufunoController())->publicAsk(is_array($body) && !array_is_list($body) ? $body : []);
    }
    if ($uri === 'help/assistant' && in_array($method, ['GET','POST'], true)) {
        require_once __DIR__.'/../controllers/LufunoController.php';
        $assistant = new LufunoController();
        if ($method === 'GET') return $assistant->availability();
        $body = json_decode($GLOBALS['REQUEST_BODY'] ?? '', true);
        return $assistant->ask(is_array($body) && !array_is_list($body) ? $body : []);
    }
    if (in_array($uri,['learner-care','learner-sharing'],true) && in_array($method,['GET','POST'],true)) {
        require_once __DIR__.'/../controllers/CareController.php';
        return CareController::handle($method,$params,$uri==='learner-sharing');
    }
    if ($uri==='school-announcements/tools' && $method==='POST') {
        require_once __DIR__.'/../controllers/SchoolAnnouncementController.php';
        return SchoolAnnouncementController::dispatch('tools',$params);
    }
    if ($uri === 'school-announcements' && in_array($method, ['GET','POST'], true)) {
        require_once __DIR__.'/../controllers/SchoolAnnouncementController.php';
        return SchoolAnnouncementController::dispatch($method === 'GET' ? 'list' : 'publish', $params);
    }
    if (preg_match('~^school-announcements/([a-f0-9]{32})/(attachment|acknowledge|acknowledgements)$~D', $uri, $announcement)
        && $method === ($announcement[2] === 'acknowledge' ? 'POST' : 'GET')) {
        require_once __DIR__.'/../controllers/SchoolAnnouncementController.php';
        return SchoolAnnouncementController::dispatch($announcement[2], $params, $announcement[1]);
    }
    if ($uri === 'guardian-requests' && in_array($method, ['GET','POST'], true)) {
        require_once __DIR__.'/../controllers/GuardianRequestController.php';
        return GuardianRequestController::dispatch($method === 'GET' ? 'list' : 'submit', $params);
    }
    if ($method === 'POST' && preg_match('~^guardian-requests/([a-f0-9]{32})/review$~D', $uri, $request)) {
        require_once __DIR__.'/../controllers/GuardianRequestController.php';
        return GuardianRequestController::dispatch('review', $params, $request[1]);
    }
    if ($uri === 'school-notices' && in_array($method, ['GET','POST'], true)) {
        require_once __DIR__.'/../controllers/SchoolNoticeController.php';
        return SchoolNoticeController::dispatch($method === 'GET' ? 'list' : 'publish', $params);
    }
    if (preg_match('~^school-notices/([a-f0-9]{32})/(roster|history|respond|cancel|correct)$~D', $uri, $notice)
        && $method === (in_array($notice[2], ['roster','history'], true) ? 'GET' : 'POST')) {
        require_once __DIR__.'/../controllers/SchoolNoticeController.php';
        return SchoolNoticeController::dispatch($notice[2], $params, $notice[1]);
    }
    if ($uri==='academics/calendar' && in_array($method,['GET','PUT'],true)) {
        require_once __DIR__.'/../services/AcademicCalendar.php';
        return AcademicCalendar::handle(getDB(),$method,$params);
    }
    if ($uri === 'academics/quizzes' || str_starts_with($uri, 'academics/quizzes/')) {
        require_once __DIR__.'/../controllers/AcademicAssessmentController.php';
        return (new AcademicAssessmentController(getDB()))->dispatch($uri,$method,$params);
    }
    if (str_starts_with($uri, 'academics/')) {
        require_once __DIR__.'/../controllers/AcademicWorkspaceController.php';
        return (new AcademicWorkspaceController(getDB()))->dispatch($uri,$method,$params);
    }
    if (str_starts_with($uri, 'learning/')) {
        $learning = [
            'GET:learning/library'=>'library','POST:learning/library'=>'add-resource',
            'GET:learning/classrooms'=>'list','POST:learning/classrooms'=>'create',
            'POST:learning/jaas-events'=>'webhook',
            'POST:learning/assessment-draft'=>'draft',
        ];
        if (isset($learning[$method.':'.$uri])) return (new ClassroomController())->handle($learning[$method.':'.$uri],$params);
        if ($method === 'GET' && preg_match('~^learning/library/([a-f0-9]{32})/download$~D',$uri,$match)) {
            return (new ClassroomController())->handle('download',[],$match[1]);
        }
        if ($method === 'PUT' && preg_match('~^learning/library/([a-f0-9]{32})/like$~D',$uri,$match)) {
            return (new ClassroomController())->handle('like',$params,$match[1]);
        }
        if (preg_match('~^(POST|GET):learning/classrooms/(ac[xqr]-[a-f0-9]{32})/(join|roster|remove|status|end)$~D',$method.':'.$uri,$match)
            && ($method === 'GET') === in_array($match[3], ['roster','status'], true)) {
            return (new ClassroomController())->handle($match[3],$params,$match[2]);
        }
    }
    if ($method==='GET' && ($uri==='schools/search' || preg_match('~^schools/validate/([^/]+)$~D',$uri,$emis))) {
        header('Cache-Control: no-store');
        try {
            $directory = new DbeSchoolDirectory(getDB());
            return $uri==='schools/search'
                ? ApiResponse::success($directory->search($params['q']??'',$params['province']??''))
                : $directory->validate($emis[1]);
        } catch (DomainException $error) {
            return ApiResponse::error($error->getMessage(),$error->getCode());
        }
    }
    if ($method==='POST' && $uri==='institutions/register') {
        if ((int)($_SERVER['CONTENT_LENGTH']??0)>5*1024*1024) return ApiResponse::error('The registration upload is too large.',413);
        if (str_starts_with(strtolower($_SERVER['CONTENT_TYPE']??''),'multipart/form-data')) {
            $raw = $_POST['registration'] ?? null;
            $params = is_string($raw) && strlen($raw)<=16384 ? json_decode($raw,true) : null;
            if (!is_array($params) || array_is_list($params)) return ApiResponse::error('Missing or invalid registration details.',422);
        }
        if (($params['subscription_tier']??null)==='legacy') return ApiResponse::error('Use the school-group registration flow.',422);
        return (new RegistrationController())->register($params);
    }
    // Convert any code parameters to IDs
    CodeToIdConverter::convertParams($params);
    CoreScope::enforce($method, $uri, $params);
    $uri = trim($uri, '/');
    
    $routes = [
        // ==================== HEALTH CHECK ENDPOINTS ====================
        'GET:health' => fn($p) => (new SystemHealthController())->check(),
        'GET:health/detailed' => fn($p) => (new SystemHealthController())->detailed(),
        'GET:ping' => fn($p) => (new SystemHealthController())->ping(),
        
        // ==================== TEST ENDPOINT ====================
        'GET:test' => fn($p) => ['success' => true, 'message' => 'API is working', 'timestamp' => date('Y-m-d H:i:s')],
        'POST:test' => fn($p) => ['success' => true, 'message' => 'POST is working', 'data' => $p],
        
        // ==================== AUTH ====================
        'POST:auth/login' => fn($p) => getenv('APP_ENV') === 'local'
            && getenv('ACADEMIXY_CHECKPOINT') === 'isolated-synthetic-v1'
            ? (new AuthController())->login($p)
            : ApiResponse::error('Sign in with IEOSUIA Auth.', 410),
        'POST:auth/register' => fn($p) => (new RegistrationController())->register($p),
        'GET:auth/ieosuia/start' => fn($p) => (new CentralAuthController())->start($p),
        'GET:auth/ieosuia/callback' => fn($p) => (new CentralAuthController())->callback($p),
        'GET:auth/ieosuia/signup-profile' => fn($p) => (new CentralAuthController())->signupProfile(),
        'POST:auth/ieosuia/link-start' => fn($p) => (new CentralAuthController())->linkStart(),
        'POST:auth/ieosuia/school-invitation' => fn($p) => (new CentralAuthController())->startSchoolInvitation($p),
        'POST:school-invitations' => fn($p) => (new CentralAuthController())->sendSchoolInvitation($p),
        'GET:auth/ieosuia/status' => fn($p) => (new CentralAuthController())->status(),
        'GET:integrations/qr/pilot' => fn($p) => SchoolAuthorityConsent::status(),
        'POST:integrations/qr/grants' => fn($p) => SchoolAuthorityConsent::handle(),
        'POST:auth/verify-email' => fn($p) => (new AuthController())->verifyEmail($p),
        'POST:auth/resend-verification' => fn($p) => (new AuthController())->resendEmailVerification($p),
        'POST:auth/refresh' => fn($p) => (new AuthController())->refreshToken($p),
        'POST:auth/change-password' => fn($p) => (new AuthController())->changePassword($p),
        'POST:auth/logout' => fn($p) => (new AuthController())->logout($p),
        'GET:auth/schools' => fn($p) => (new AuthController())->schools(),
        'POST:auth/test-role' => fn($p) => (new AuthController())->startSchoolTestRole($p),
        'GET:auth/default-school' => fn($p) => (new AuthController())->defaultSchool(),
        'POST:auth/default-school' => fn($p) => (new AuthController())->defaultSchool(true),
        'POST:auth/open-school' => fn($p) => (new AuthController())->openOwnerSchool($p),
        'POST:auth/close-school' => fn($p) => (new AuthController())->closeOwnerSchool(),
        'POST:auth/switch-school' => fn($p) => (new AuthController())->switchSchool($p),
        'GET:auth/profile-entity' => fn($p) => (new AuthController())->profileEntity($p),
        'GET:auth/me' => fn($p) => (new AuthController())->me(),
        'POST:auth/impersonate' => fn($p) => (new AuthController())->impersonate($p),
        'POST:auth/forgot-password' => fn($p) => (new AuthController())->forgotPassword($p),
        'POST:auth/verify-reset-token' => fn($p) => (new AuthController())->verifyResetToken($p),
        'POST:auth/reset-password' => fn($p) => (new AuthController())->resetPassword($p),
        
        // ==================== STUDENTS ====================
        'GET:students' => fn($p) => (new StudentController())->index($p),
        'GET:students/{id}' => fn($p, $id) => (new StudentController())->show($id),
        'GET:students/{id}/parents' => fn($p, $id) => (new StudentController())->getParents($id),
        'GET:students/{id}/associations' => fn($p, $id) => (new StudentController())->checkAssociations($id),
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
        
        // ==================== ROOMS ====================
        'GET:rooms' => fn($p) => (new RoomController())->index($p),
        'GET:rooms/{id}' => fn($p, $id) => (new RoomController())->show($id),
        'POST:rooms' => fn($p) => (new RoomController())->store($p),
        'PUT:rooms/{id}' => fn($p, $id) => (new RoomController())->update($id, $p),
        'DELETE:rooms/{id}' => fn($p, $id) => (new RoomController())->delete($id),
        
        // ==================== STAFF ====================
        'GET:staff' => fn($p) => (new StaffController())->index($p),
        'GET:staff/{id}' => fn($p, $id) => (new StaffController())->show($id),
        'GET:staff/{id}/associations' => fn($p, $id) => (new StaffController())->getAssociations($id),
        'POST:staff' => fn($p) => (new StaffController())->store($p),
        'PUT:staff/{id}' => fn($p, $id) => (new StaffController())->update($id, $p),
        'DELETE:staff/{id}' => fn($p, $id) => (new StaffController())->destroy($id),
        'GET:staffs/{id}/associations' => fn($p, $id) => (new StaffController())->checkAssociations($id),
        'GET:export/staff/pdf' => fn($p) => (new ExportController())->exportStaffPdf($p),
        'GET:export/staff/csv' => fn($p) => (new ExportController())->exportStaffCsv($p),

        // ==================== PEOPLE CSV IMPORTS ====================
        'POST:imports/workbook/preview' => fn($p) => (new PeopleImportController())->previewWorkbook($p),
        'POST:imports/workbook/commit' => fn($p) => (new PeopleImportController())->commitWorkbook($p),
        'GET:imports/workbook/operations/{token}' => fn($p, $token) => (new PeopleImportController())->workbookStatus($token),
        'POST:imports/{resource}/preview' => fn($p, $resource) => (new PeopleImportController())->preview($resource, $p),
        'POST:imports/{resource}/commit' => fn($p, $resource) => (new PeopleImportController())->commit($resource, $p),
        'GET:imports/{resource}/operations/{token}' => fn($p, $resource, $token) => (new PeopleImportController())->status($resource, $token),
        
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
        'GET:attendance/{id}' => fn($p,$id) => (new AttendanceController())->show($id),
        'PUT:attendance/{id}' => fn($p,$id) => (new AttendanceController())->update($id,$p),
        'DELETE:attendance/{id}' => fn($p,$id) => (new AttendanceController())->destroy($id),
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
        'GET:grades/{id}' => fn($p,$id) => (new GradeController())->show($id),
        'POST:grades' => fn($p) => (new GradeController())->store($p),
        'PUT:grades/{id}' => fn($p,$id) => (new GradeController())->update($id,$p),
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
        'GET:assignments/{id}/submissions' => fn($p,$id) => (new AssignmentController())->show($id),
        'POST:assignments/submissions/{id}/grade' => fn($p,$id) => (new AssignmentController())->grade($id,$p),
        'POST:assignments/{id}/submit' => fn($p, $id) => (new AssignmentController())->submit($id, $p),
        'GET:assignments/{id}/submission-document/{submission}' => fn($p,$id,$submission) => (new AssignmentController())->downloadSubmission($id,$submission),
        'GET:export/assignments/pdf' => fn($p) => (new ExportController())->exportAssignmentsPdf($p),
        'GET:export/assignments/csv' => fn($p) => (new ExportController())->exportAssignmentsCsv($p),
        
        // ==================== TASKS ====================
        'GET:tasks/assignees' => fn($p) => (new TasksController())->assignees(),
        'GET:tasks' => fn($p) => (new TasksController())->index($p),
        'GET:tasks/{id}' => fn($p, $id) => (new TasksController())->show($id),
        'POST:tasks' => fn($p) => (new TasksController())->store($p),
        'PUT:tasks/{id}' => fn($p, $id) => (new TasksController())->update($id, $p),
        'DELETE:tasks/{id}' => fn($p, $id) => (new TasksController())->destroy($id),
        
        // ==================== TIMETABLE ====================
        'GET:timetable' => fn($p) => (new TimetableController())->index($p),
        'GET:timetable/{id}' => fn($p,$id) => (new TimetableController())->show($id),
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
        'GET:library/borrowers' => fn($p) => (new LibraryController())->getBorrowers($p),
        'GET:library/books/{id}' => fn($p,$id) => (new LibraryController())->show($id),
        'POST:library/books' => fn($p) => (new LibraryController())->addBook($p),
        'PUT:library/books/{id}' => fn($p, $id) => (new LibraryController())->updateBook($id, $p),
        'DELETE:library/books/{id}' => fn($p, $id) => (new LibraryController())->deleteBook($id),
        'POST:library/issue' => fn($p) => (new LibraryController())->issueBook($p),
        'POST:library/return/{id}' => fn($p, $id) => (new LibraryController())->returnBook($id),
        'GET:library/overdue/{id}' => fn($p, $id) => (new LibraryController())->getOverdue($id),
        'GET:library/issues' => fn($p) => (new LibraryController())->getIssues($p),
        'GET:library/stats/{id}' => fn($p, $id) => (new LibraryController())->getStats($id),
        'GET:export/library/pdf' => fn($p) => (new ExportController())->exportLibraryPdf($p),
        'GET:export/library/csv' => fn($p) => (new ExportController())->exportLibraryCsv($p),
        
        // ==================== TRANSPORT ====================
        'GET:transport/routes' => fn($p) => (new TransportController())->index($p),
        'GET:transport/routes/{id}' => fn($p, $id) => (new TransportController())->showRoute($id),
        'POST:transport/routes' => fn($p) => (new TransportController())->createRoute($p),
        'PUT:transport/routes/{id}' => fn($p, $id) => (new TransportController())->updateRoute($id, $p),
        'DELETE:transport/routes/{id}' => fn($p, $id) => (new TransportController())->deleteRoute($id),
        'GET:transport/vehicles' => fn($p) => (new TransportController())->getVehicles($p['school_id'] ?? null),
        'GET:transport/vehicles/{id}' => fn($p, $id) => (new TransportController())->showVehicle($id),
        'PUT:transport/vehicles/{id}' => fn($p,$id) => (new TransportController())->updateVehicle($id,$p),
        'POST:transport/vehicles' => fn($p) => (new TransportController())->createVehicle($p),
        'DELETE:transport/vehicles/{id}' => fn($p, $id) => (new TransportController())->deleteVehicle($id),
        'POST:transport/assign' => fn($p) => (new TransportController())->assignStudent($p),
        'POST:transport/trips' => fn($p) => (new TransportController())->changeTrip($p),
        'GET:transport/passengers' => fn($p) => (new TransportController())->passengers(),
        'GET:transport/stats/{id}' => fn($p, $id) => (new TransportController())->getStats($id),
        'GET:export/transport/pdf' => fn($p) => (new ExportController())->exportTransportPdf($p),
        'GET:export/transport/csv' => fn($p) => (new ExportController())->exportTransportCsv($p),
        
        // ==================== DRIVERS ====================
        'GET:drivers' => fn($p) => (new DriverController())->getDrivers(),
        'GET:drivers/{id}' => fn($p, $id) => (new DriverController())->getDriverProfile($id),
        'POST:drivers' => fn($p) => (new DriverController())->registerDriver($p),
        'DELETE:drivers/{id}' => fn($p,$id) => (new DriverController())->destroy($id),
        'PUT:drivers/{id}' => fn($p, $id) => (new DriverController())->updateDriverProfile($id, $p),
        'GET:drivers/{id}/documents' => fn($p, $id) => (new DriverController())->getDriverDocuments($id),
        'POST:drivers/{id}/documents' => fn($p, $id) => (new DriverController())->uploadDocument($id, $p),
        'POST:drivers/{id}/incidents' => fn($p, $id) => (new DriverController())->reportIncident($id, $p),
        'GET:drivers/{id}/incidents' => fn($p, $id) => (new DriverController())->getDriverIncidents($id),
        'GET:drivers/{id}/performance' => fn($p, $id) => (new DriverController())->getPerformanceMetrics($id),
        'GET:drivers/{id}/schedule' => fn($p, $id) => (new DriverController())->getDriverTodaySchedule(),
        
        // ==================== HEALTH RECORDS ====================
        'GET:health-records' => fn($p) => (new HealthController())->index($p),
        'GET:health-records/{id}' => fn($p, $id) => (new HealthController())->show($id),
        'POST:health-records' => fn($p) => (new HealthController())->store($p),
        'PUT:health-records/{id}' => fn($p, $id) => (new HealthController())->update($id, $p),
        'DELETE:health-records/{id}' => fn($p, $id) => (new HealthController())->destroy($id),
        'GET:export/health-records/pdf' => fn($p) => (new ExportController())->exportHealthPdf($p),
        'GET:export/health-records/csv' => fn($p) => (new ExportController())->exportHealthCsv($p),
        
        // ==================== DISCIPLINE ====================
        'GET:discipline' => fn($p) => (new DisciplineController())->index($p),
        'GET:discipline/{id}' => fn($p, $id) => (new DisciplineController())->show($id),
        'POST:discipline' => fn($p) => (new DisciplineController())->store($p),
        'PUT:discipline/{id}' => fn($p, $id) => (new DisciplineController())->update($id, $p),
        'DELETE:discipline/{id}' => fn($p, $id) => (new DisciplineController())->destroy($id),
        'POST:discipline/{id}/resolve' => fn($p, $id) => (new DisciplineController())->resolve($id, $p),
        'POST:discipline/{id}/mark-parent-notified' => fn($p, $id) => (new DisciplineController())->notifyParent($id),
        'GET:export/discipline/pdf' => fn($p) => (new ExportController())->exportDisciplinePdf($p),
        'GET:export/discipline/csv' => fn($p) => (new ExportController())->exportDisciplineCsv($p),
        
        // ==================== EVENTS ====================
        'GET:events' => fn($p) => (new EventController())->index($p),
        'GET:events/{id}' => fn($p, $id) => (new EventController())->show($id),
        'GET:events/{id}/associations' => fn($p, $id) => (new EventController())->getAssociations($id),
        'PUT:events/{id}/answer' => fn($p,$id) => (new EventController())->answer($id,$p),
        'POST:events' => fn($p) => (new EventController())->store($p),
        'PUT:events/{id}' => fn($p, $id) => (new EventController())->update($id, $p),
        'DELETE:events/{id}' => fn($p, $id) => (new EventController())->destroy($id),
        'GET:export/events/pdf' => fn($p) => (new ExportController())->exportEventsPdf($p),
        'GET:export/events/csv' => fn($p) => (new ExportController())->exportEventsCsv($p),

        // ==================== OPPORTUNITY HUB ====================
        'GET:opportunities' => fn($p) => (new OpportunityController())->index($p),
        'POST:opportunities' => fn($p) => (new OpportunityController())->store($p),
        'PUT:opportunities/{id}' => fn($p, $id) => (new OpportunityController())->update($id, $p),
        'DELETE:opportunities/{id}' => fn($p, $id) => (new OpportunityController())->destroy($id),
        'POST:assist/suggestions' => fn($p) => (new SuggestionController())->suggest($p),
        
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
        'GET:chat/my-card' => fn($p) => (new ChatController())->teacherCard(),
        'PUT:chat/my-card' => fn($p) => (new ChatController())->teacherCard($p),
        'GET:chat/teacher-photo/{id}' => fn($p,$id) => (new UploadController())->teacherPhoto($id),
        'GET:chat/family-participants' => fn($p) => (new ChatController())->familyParticipants($p),
        'GET:chat/threads' => fn($p) => (new ChatController())->getThreads(),
        'GET:chat/participants' => fn($p) => (new ChatController())->eligibleParticipants(),
        'GET:chat/threads/{id}/messages' => fn($p, $id) => (new ChatController())->getMessages($id, $p),
        'POST:chat/threads' => fn($p) => (new ChatController())->createThread($p),
        'POST:chat/threads/{id}/messages' => fn($p, $id) => (new ChatController())->sendMessage($id, $p),
        'POST:chat/threads/{id}/academic-report' => fn($p,$id) => (new ChatController())->shareAcademicReport((int)$id,$p),
        
        // ==================== COMMUNICATION ====================
        'GET:templates' => fn($p) => (new CommunicationController())->getTemplates(),
        'GET:templates/placeholders' => fn($p) => (new CommunicationController())->placeholderCatalog(),
        'POST:templates' => fn($p) => (new CommunicationController())->createTemplate($p),
        'GET:templates/{id}' => fn($p, $id) => (new CommunicationController())->getTemplates($id),
        'PUT:templates/{id}' => fn($p, $id) => (new CommunicationController())->updateTemplate($id,$p),
        'DELETE:templates/{id}' => fn($p, $id) => (new CommunicationController())->deleteTemplate($id),
        'GET:communication/recipients/options' => fn($p) => (new CommunicationController())->getRecipientOptions($p),
        'GET:communication/delivery-status' => fn($p) => (new CommunicationController())->deliveryStatus(),
        'POST:messaging/send' => fn($p) => (new CommunicationController())->sendBulkMessage($p),
        'POST:communication/bulk-send' => fn($p) => (new CommunicationController())->sendBulkMessage($p),
        'GET:logs/sms' => fn($p) => (new CommunicationController())->getSmsLogs($p),
        'GET:logs/email' => fn($p) => (new CommunicationController())->getEmailLogs($p),
        
        // ==================== REPORTS & ANALYTICS ====================
        'GET:test/core-verification' => fn($p) => (new CoreReportsController())->verification(),
        'GET:school-groups' => fn($p) => (new SchoolGroupController())->index($p),
        'POST:school-groups' => fn($p) => (new SchoolGroupController())->store($p),
        'PUT:school-groups/{id}' => fn($p, $id) => (new SchoolGroupController())->update($id, $p),
        'DELETE:school-groups/{id}' => fn($p, $id) => (new SchoolGroupController())->destroy($id),
        'GET:subscriptions' => fn($p) => (new SubscriptionController())->index($p),
        'GET:reports/core' => fn($p) => (new CoreReportsController())->summary(),
        'GET:reports/workspace' => function ($p) {
            require_once __DIR__.'/../controllers/WorkspaceReportsController.php';
            return (new WorkspaceReportsController())->report($p);
        },
        'GET:reports' => fn($p) => (new ReportController())->index($p),
        'POST:reports' => fn($p) => (new ReportController())->generateReport($p),
        'GET:reports/stats/{id}' => fn($p, $id) => (new ReportController())->getReportStats($id),
        'GET:dashboard/stats/{id}' => fn($p, $id) => (new ReportController())->getDashboardStats($id),
        'GET:reports/attendance' => fn($p) => (new ReportController())->getAttendanceReport($p),
        'GET:reports/financial' => fn($p) => (new ReportController())->getFinancialReport($p),
        'GET:reports/academic' => fn($p) => (new ReportController())->getAcademicReport($p),
        'GET:analytics/data' => fn($p) => (new CoreReportsController())->summary(),
        'GET:analytics/predictions/{id}' => fn($p, $id) => ApiResponse::error('Predictive analytics are not implemented',501),
        
        // ==================== HIERARCHICAL UPLOADS ====================
        // Hierarchical file uploads - organized by school > entity_type > entity_id > category
        'GET:uploads/operations/{key}' => fn($p, $key) => (new UploadController())->uploadOperationStatus($key),
        'POST:uploads/file' => fn($p) => (new UploadController())->uploadFile($p),
        'POST:uploads/batch' => fn($p) => (new UploadController())->uploadMultiple($p),
        'GET:uploads/entity/{type}/{id}' => fn($p, $type, $id) => (new UploadController())->getEntityFiles(['entity_type' => $type, 'entity_id' => $id] + $p),
        'GET:uploads/user' => fn($p) => (new UploadController())->getUserFiles($p),
        'DELETE:uploads/{id}' => fn($p, $id) => (new UploadController())->deleteFile($id),
        'GET:uploads/download/{id}' => fn($p, $id) => (new UploadController())->downloadFile($id),
        'GET:uploads/quota' => fn($p) => (new UploadController())->getUploadQuota($p),
        'GET:uploads/structure' => fn($p) => (new UploadController())->getDirectoryStructure($p),
        
        // Legacy endpoints (deprecated, kept for backward compatibility)
        'POST:uploads/photo/{type}/{id}' => fn($p, $type, $id) => (new UploadController())->uploadFile(['entity_type' => $type, 'entity_id' => $id, 'file_category' => 'profile'] + $p),
        'POST:uploads/document/{type}/{id}' => fn($p, $type, $id) => (new UploadController())->uploadFile(['entity_type' => $type, 'entity_id' => $id, 'file_category' => 'document'] + $p),
        'POST:uploads/multiple/{type}/{id}' => fn($p, $type, $id) => (new UploadController())->uploadMultiple(['entity_type' => $type, 'entity_id' => $id, 'file_category' => 'document'] + $p),
        'GET:uploads/documents/{type}/{id}' => fn($p, $type, $id) => (new UploadController())->getEntityFiles(['entity_type' => $type, 'entity_id' => $id] + $p),
        'GET:uploads/file/{path}' => fn($p, $path) => (new UploadController())->downloadFile($path),
        
        // ==================== PDF GENERATION ====================
        'GET:pdf/invoice/{id}' => fn($p, $id) => (new InvoiceController())->generatePDF($id),
        'GET:pdf/report-card/{studentId}/{termId}' => fn($p, $sid, $tid) => (new CoreReportsController())->reportCard($sid,$tid,$p),
        'GET:pdf/transcript/{studentId}' => fn($p, $sid) => (new CoreReportsController())->transcript($sid),
        
        // ==================== USER PROFILE MANAGEMENT ====================
        'GET:users/{id}/profile' => fn($p, $id) => (new UserManagementController())->getUserProfile($id),
        'PUT:users/{id}/profile' => fn($p, $id) => (new UserManagementController())->updateUserProfile($id, $p),
        'POST:upload' => fn($p) => (new UploadController())->uploadFile($p),
        'POST:users/{id}/avatar' => fn($p, $id) => (new UploadController())->uploadAvatar($id, $p),
        'GET:users/{id}/avatar/{fileId}' => fn($p, $id, $fileId) => (new UploadController())->downloadAvatar($id, $fileId),
        
        // ==================== TEST & VALIDATION (Developer Only) ====================
        'GET:test/validate-endpoints' => fn($p) => (new TestController())->validateEndpoints(),
        'GET:test/validate-database' => fn($p) => (new TestController())->validateDatabase(),
        'GET:test/button-audit' => fn($p) => (new TestController())->getButtonAudit(),
        'GET:test/role-dashboards' => fn($p) => (new TestController())->getRoleDashboardReport(),
        
        // ==================== DASHBOARD METRICS (Role-specific) ====================
        'GET:dashboard/{role}/metrics' => fn($p, $role) => (new DashboardController())->getMetrics($role),
        'GET:messages/unread' => fn($p) => (new DashboardController())->getUnreadMessages(),
        'GET:dashboard/activity' => fn($p) => (new CoreReportsController())->activity($p),
        'GET:dashboard' => fn($p) => (new CoreReportsController())->summary(),
        'GET:tutorials/progress' => fn($p) => (new TutorialController())->progress(),
        'PUT:tutorials/progress' => fn($p) => (new TutorialController())->save($p),
        
        // ==================== SETTINGS ====================
        'GET:settings' => fn($p) => (new NotificationController())->getSettings($p),
        'GET:settings/school/{id}' => fn($p,$id) => (new CoreSettingsController())->school($id),
        'GET:settings/school/{id}/readiness' => fn($p,$id) => (new CoreSettingsController())->readiness($id),
        'PUT:settings/school/{id}' => fn($p,$id) => (new CoreSettingsController())->school($id,$p),
        'POST:settings/school/{id}/logo' => fn($p,$id) => (new CoreSettingsController())->uploadLogo($id,$p),
        'DELETE:settings/school/{id}/logo' => fn($p,$id) => (new CoreSettingsController())->deleteLogo($id),
        'GET:branding/schools/{id}/logo/{fileId}' => fn($p,$id,$fileId) => (new CoreSettingsController())->logo($id,$fileId),
        'GET:settings/security/{id}' => fn($p,$id) => (new CoreSettingsController())->security($id),
        'PUT:settings/security/{id}' => fn($p,$id) => (new CoreSettingsController())->security($id,$p),
        
        // ==================== ANALYTICS ====================
        'GET:analytics' => fn($p) => (new CoreReportsController())->summary(),
        
        // ==================== NOTIFICATIONS ====================
        'POST:notifications/sync' => fn($p) => (new NotificationController())->sync($p),
        'GET:notifications' => fn($p) => (new NotificationController())->index($p),
        'POST:notifications/{id}/read' => fn($p, $id) => (new NotificationController())->markRead($id),
        'POST:notifications/read-all' => fn($p) => (new NotificationController())->markAllRead(),
        'DELETE:notifications/{id}' => fn($p, $id) => (new NotificationController())->destroy($id),
        'DELETE:notifications' => fn($p) => (new NotificationController())->clearAll(),
        
        // ==================== PAYROLL ====================
        'GET:payroll/records' => fn($p) => (new PayrollController())->getRecords($p),
        'GET:payroll/periods' => fn($p) => (new PayrollController())->getPeriods($p),
        'POST:payroll/periods' => fn($p) => (new PayrollController())->createPeriod($p),
        'GET:payroll/stats' => fn($p) => (new PayrollController())->getStats($p),
        'POST:payroll/run' => fn($p) => (new PayrollController())->runPayroll($p),
        
        // ==================== SETTINGS ====================
        'GET:settings/notifications' => fn($p) => (new NotificationController())->getSettings($p),
        'PUT:settings/notifications' => fn($p) => (new NotificationController())->updateSettings($p),
        'GET:settings/custom-fields/{id}' => fn($p, $id) => (new CoreSettingsController())->customFields($id),
        'POST:settings/custom-fields' => fn($p) => (new CoreSettingsController())->createCustomField($p),
        'PUT:settings/custom-fields/{id}' => fn($p, $id) => (new CoreSettingsController())->updateCustomField($id, $p),
        'DELETE:settings/custom-fields/{id}' => fn($p, $id) => (new CoreSettingsController())->deleteCustomField($id),
        
        // ==================== SETUP/SEED ====================
        'POST:setup/seed' => fn($p) => (new SetupController())->seed($p),
        'POST:setup/direct-seed' => fn($p) => (new SetupController())->directSeed($p),
        'POST:setup/migrate' => fn($p) => (new SetupController())->runMigration($p),
        
        // ==================== SCHOOLS MANAGEMENT ====================
        'GET:schools' => fn($p) => (new SchoolController())->index($p),
        'GET:schools/{code}' => fn($p, $code) => (new SchoolController())->show($code),
        'GET:schools/{code}/stats' => fn($p, $code) => (new SchoolController())->stats($code),
        'POST:schools' => fn($p) => (new SchoolController())->store($p),
        'PUT:schools/{code}' => fn($p, $code) => (new SchoolController())->update($code, $p),
        'DELETE:schools/{code}' => fn($p, $code) => (new SchoolController())->destroy($code),
        
        // ==================== USERS MANAGEMENT ====================
        'GET:users' => fn($p) => (new UserManagementController())->index($p),
        'GET:users/{code}' => fn($p, $code) => (new UserManagementController())->show($code),
        'GET:users/{code}/schools' => fn($p, $code) => (new UserManagementController())->getUserSchools($code),
        'POST:users' => fn($p) => (new UserManagementController())->store($p),
        'PUT:users/{code}' => fn($p, $code) => (new UserManagementController())->update($code, $p),
        'DELETE:users/{code}' => fn($p, $code) => (new UserManagementController())->destroy($code),
        'POST:users/{code}/schools' => fn($p, $code) => (new UserManagementController())->addToSchool($code, $p),
        'DELETE:users/{code}/schools/{school_code}' => fn($p, $code, $sc) => (new UserManagementController())->removeFromSchool($code, $sc),
        'POST:users/{code}/roles' => fn($p, $code) => (new UserManagementController())->assignRole($code, $p),
        'DELETE:users/{code}/roles/{role_id}' => fn($p, $code, $rid) => (new UserManagementController())->removeRole($code, $rid),
        'GET:governance/onboarding' => function ($p) { require_once __DIR__.'/../controllers/GovernanceController.php'; return (new GovernanceController())->onboarding(); },
        'PUT:governance/onboarding' => function ($p) { require_once __DIR__.'/../controllers/GovernanceController.php'; return (new GovernanceController())->onboarding($p); },
        'GET:governance/deletion-requests' => function ($p) { require_once __DIR__.'/../controllers/GovernanceController.php'; return (new GovernanceController())->deletionRequests(); },
        'POST:governance/deletion-requests/{id}/approve' => function ($p,$id) { require_once __DIR__.'/../controllers/GovernanceController.php'; return (new GovernanceController())->approve($id); },
        'POST:governance/deletion-requests/{id}/reject' => function ($p,$id) { require_once __DIR__.'/../controllers/GovernanceController.php'; return (new GovernanceController())->reject($id,$p); },
        'GET:school-governance' => fn($p) => (new SchoolGovernanceController())->handle('index', $p),
        'POST:school-governance/complete' => fn($p) => (new SchoolGovernanceController())->handle('complete', $p),
        'PUT:school-governance/setup-area' => fn($p) => (new SchoolGovernanceController())->handle('setup-area', $p),
        'PUT:school-governance/delegation' => fn($p) => (new SchoolGovernanceController())->handle('delegation', $p),
        'PUT:school-governance/rule' => fn($p) => (new SchoolGovernanceController())->handle('rule', $p),
        'PUT:school-governance/credential' => fn($p) => (new SchoolGovernanceController())->handle('credential', $p),
        'POST:school-governance/decision' => fn($p) => (new SchoolGovernanceController())->handle('decision', $p),
        'GET:role-management/permissions' => fn($p) => (new RoleManagementController())->permissions(),
        'GET:role-management/roles' => fn($p) => (new RoleManagementController())->index(),
        'POST:role-management/roles' => fn($p) => (new RoleManagementController())->store($p),
        'PUT:role-management/roles/{code}' => fn($p,$code) => (new RoleManagementController())->update($code,$p),
        'DELETE:role-management/roles/{code}' => fn($p,$code) => (new RoleManagementController())->archive($code),
        'POST:role-management/users/{code}/roles' => fn($p,$code) => (new RoleManagementController())->assign($code,$p),
        'DELETE:role-management/users/{code}/roles/{role_code}' => fn($p,$code,$roleCode) => (new RoleManagementController())->unassign($code,$roleCode),
        
        // ==================== COMMUNICATIONS SYSTEM ====================
        // Contacts Routes
        'GET:contacts' => fn($p) => (new ContactController())->getContacts($p['school_id'], $p['type'] ?? null, $p['group_id'] ?? null),
        'POST:contacts' => fn($p) => (new ContactController())->createContact($p),
        'PUT:contacts/{id}' => fn($p, $id) => (new ContactController())->updateContact($id, $p),
        'DELETE:contacts/{id}' => fn($p, $id) => (new ContactController())->deleteContact($id),
        'POST:contacts/import' => fn($p) => (new ContactController())->importUpload($p),
        'POST:contacts/{id}/opt-out' => fn($p, $id) => (new ContactController())->optOutContact($id, $p['reason'] ?? null),
        
        // Contact Groups Routes
        'GET:contact-groups' => fn($p) => (new ContactController())->getGroups($p['school_id']),
        'POST:contact-groups' => fn($p) => (new ContactController())->createGroup($p),
        'POST:contact-groups/{group_id}/contacts/{contact_id}' => fn($p, $gid, $cid) => (new ContactController())->addContactToGroup($gid, $cid),
        'DELETE:contact-groups/{group_id}/contacts/{contact_id}' => fn($p, $gid, $cid) => (new ContactController())->removeContactFromGroup($gid, $cid),
        
        // Campaigns Routes
        'POST:campaigns' => fn($p) => (new CampaignController())->createCampaign($p),
        'GET:campaigns' => fn($p) => (new CampaignController())->getCampaigns($p['school_id'], $p['status'] ?? null),
        'GET:campaigns/{id}' => fn($p, $id) => (new CampaignController())->getCampaignDetails($id),
        'POST:campaigns/{id}/prepare-recipients' => fn($p, $id) => (new CampaignController())->prepareRecipients($id),
        'POST:campaigns/{id}/send' => fn($p, $id) => (new CampaignController())->sendCampaign($id, $p['schedule_time'] ?? null),
        'GET:campaigns/{id}/analytics' => fn($p, $id) => (new CampaignController())->getCampaignAnalytics($id),
        'DELETE:campaigns/{id}' => fn($p, $id) => (new CampaignController())->deleteCampaign($id),
        
        // Credits Routes
        'GET:credits/balance' => fn($p) => (new CreditController())->getBalance($p['school_id']),
        'POST:credits/purchase' => fn($p) => (new CreditController())->purchaseCredits($p),
        'POST:credits/deduct' => fn($p) => (new CreditController())->deductCredits($p['school_id'], $p['sms_count'] ?? 0, $p['email_count'] ?? 0, $p['reference_id'] ?? null),
        'GET:credits/transactions' => fn($p) => (new CreditController())->getTransactions($p['school_id'], $p['type'] ?? null, min(100, max(1, (int)($p['limit'] ?? 50)))),
        'GET:credits/usage-report' => fn($p) => (new CreditController())->getUsageReport($p['school_id'], $p['start_date'] ?? null, $p['end_date'] ?? null),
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
            // Convert any code-formatted path parameters to IDs
            foreach ($matches as &$match) {
                if (CodeToIdConverter::isCode($match)) {
                    $coreTables = ['grades'=>'grades','students'=>'students','teachers'=>'teachers','parents'=>'parents','staff'=>'staff','classes'=>'classes','subjects'=>'subjects','exams'=>'exams','assignments'=>'assignments','tasks'=>'tasks','timetable'=>'timetables','attendance'=>'attendance','health-records'=>'health_records','discipline'=>'discipline_records','events'=>'events','alumni'=>'alumni','admissions'=>'admissions','drivers'=>'drivers'];
                    $resource = explode('/', explode(':', $pattern, 2)[1])[0];
                    if(str_contains($pattern,'grades/student/'))$resource='students';
                    if(str_contains($pattern,'grades/class/')||str_contains($pattern,'attendance/class/'))$resource='classes';
                    if (isset($coreTables[$resource])) {
                        $resolved = CodeToIdConverter::convertPathSegment($coreTables[$resource], $match);
                        if ($resolved) $match = $resolved;
                    }
                    // Try to determine the table from route context
                    if (strpos($pattern, 'parents/{id}') !== false) {
                        $id = CodeToIdConverter::convertPathSegment('parents', $match);
                        if ($id) $match = $id;
                    } elseif (strpos($pattern, 'students/{id}') !== false) {
                        $id = CodeToIdConverter::convertPathSegment('students', $match);
                        if ($id) $match = $id;
                    } elseif (strpos($pattern, 'teachers/{id}') !== false) {
                        $id = CodeToIdConverter::convertPathSegment('teachers', $match);
                        if ($id) $match = $id;
                    } elseif (strpos($pattern, 'staff/{id}') !== false) {
                        $id = CodeToIdConverter::convertPathSegment('staff', $match);
                        if ($id) $match = $id;
                    } elseif (strpos($pattern, 'classes/{id}') !== false) {
                        $id = CodeToIdConverter::convertPathSegment('classes', $match);
                        if ($id) $match = $id;
                    } elseif (strpos($pattern, 'subjects/{id}') !== false) {
                        $id = CodeToIdConverter::convertPathSegment('subjects', $match);
                        if ($id) $match = $id;
                    }
                }
            }
            return $handler($params, ...$matches);
        }
    }
    
    http_response_code(404);
    return ['success' => false, 'message' => 'Route not found', 'data' => null];
}
