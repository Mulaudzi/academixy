<?php
declare(strict_types=1);

require_once __DIR__.'/../middleware/RBACMiddleware.php';
require_once __DIR__.'/../controllers/WorkspaceReportsController.php';
require_once __DIR__.'/ProviderDisableGuard.php';
require_once __DIR__.'/SchoolRoleTest.php';

/**
 * Maps workspace destinations to the policies of their entry APIs.
 * Record ownership, tenant scope and operation validation remain in dispatch.
 */
final class WorkspaceNavigation
{
    private const DIRECTORIES = [
        'students', 'teachers', 'parents', 'staff', 'drivers',
    ];

    private const RESOURCES = [
        'classes'=>'classes', 'subjects'=>'subjects', 'grades'=>'grades',
        'exams'=>'exams', 'assignments'=>'assignments', 'timetable'=>'timetable',
        'attendance'=>'attendance', 'events'=>'events', 'alumni'=>'alumni',
        'opportunities'=>'opportunities', 'tasks'=>'tasks',
        'health'=>'health-records', 'discipline'=>'discipline',
        'library'=>'library/books', 'transport'=>'transport/routes',
    ];

    public static function forSession(PDO $db, array $actor, array $profile): array
    {
        $role = (string)$actor['role'];
        $school = (int)$actor['school_id'];
        $test = isset($actor['school_role_test']);
        $ownSession = !$test && !isset($actor['impersonated_by']) && !isset($actor['impersonation']);
        $writable = !$test && ($actor['school_access_level'] ?? 'view') !== 'view';
        $custom = RBACMiddleware::schoolCustomPermissions($actor);
        $permission = fn(string $key): bool => RBACMiddleware::allowsPermission($actor, $key, $custom);
        $read = static function (string $path, ?string $key = null) use ($permission, $role, $test, $profile): bool {
            if ($test && !SchoolRoleTest::allowsEndpoint($role, 'GET', $path)) return false;
            $blocked = ProviderDisableGuard::blockedModule($path);
            if ($blocked !== null && !ProviderDisableGuard::allowsLocalCommunication('GET', trim($path, '/'))
                && !($blocked === 'finance' && ($profile['finance_pilot'] ?? false)
                    && ProviderDisableGuard::isPilotFinanceRoute('GET', trim($path, '/')))) return false;
            return $key === null || $permission($key);
        };
        $leader = RBACMiddleware::allowsRole($actor, [ROLE_MASTER, ROLE_ADMIN, ROLE_DEVELOPER]);
        $business = RBACMiddleware::allowsRole($actor, [ROLE_MASTER, ROLE_DEVELOPER]);
        $tertiary = in_array($profile['school_type'] ?? null, ['college', 'university'], true);
        $capabilities = array_replace([
            'parents'=>!$tertiary, 'health'=>!$tertiary, 'discipline'=>!$tertiary, 'transport'=>true, 'alumni'=>true,
        ], (array)($profile['capabilities'] ?? []));
        $enabled = fn(string $key): bool => !array_key_exists($key, $capabilities) || $capabilities[$key] === true;
        $pages = ['/dashboard', '/help-center'];
        $actions = [];
        $allow = static function (string $page, bool $condition) use (&$pages): void {
            if ($condition) $pages[] = $page;
        };
        $action = static function (string $key, bool $condition) use (&$actions): void {
            if ($condition) $actions[] = $key;
        };

        // The preview only grants the matching fixture's own concrete detail URL.
        $entity = SchoolRoleTest::profileEntity($role);
        $ownId = null;
        if ($entity !== null && $enabled($entity) && $read('/'.$entity, $entity.'.view')) {
            $query = $db->prepare("SELECT id FROM `$entity` WHERE user_id=? AND school_id=? ORDER BY id LIMIT 1");
            $query->execute([$actor['user_id'], $school]);
            $ownId = $query->fetchColumn();
            $allow("/dashboard/$role-profile", (bool)$ownId);
        }

        $resources = self::RESOURCES;
        foreach (self::DIRECTORIES as $directory) {
            $resources[$directory] = $directory;
        }
        $resources['admissions'] = 'admissions';
        $resources['transport-vehicles'] = 'transport/vehicles';
        foreach ($resources as $page => $endpoint) {
            $key = match ($page) {
                'health' => 'health',
                'transport-vehicles' => 'transport',
                default => $page,
            };
            $visible = $enabled($key) && $read('/'.$endpoint, $key.'.view') && ($page !== 'admissions' || $leader);
            if (!$visible) continue;
            if ($page !== 'transport-vehicles') $pages[] = '/dashboard/'.$page;
            $action('read:/'.$endpoint, true);
            foreach (['create', 'update', 'delete'] as $operation) {
                $action($operation.':/'.$endpoint, $writable && $permission($key.'.'.$operation) && !($page === 'admissions' && $operation === 'update'));
            }
            if (!in_array($page, self::DIRECTORIES, true)) continue;
            if (!$test) $pages[] = "/dashboard/$page/:id";
            elseif ($entity === $page && $ownId && $read("/$page/$ownId", $key.'.view')) {
                $pages[] = "/dashboard/$page/$ownId";
            }
        }
        // Export is a protected read with additional role and data permissions.
        foreach (['grades'=>'grades', 'attendance'=>'attendance', 'students'=>'students', 'teachers'=>'teachers',
            'parents'=>'parents', 'staff'=>'staff', 'classes'=>'classes', 'subjects'=>'subjects', 'exams'=>'exams',
            'assignments'=>'assignments', 'library'=>'library', 'events'=>'events', 'transport'=>'transport',
            'health-records'=>'health', 'discipline'=>'discipline', 'alumni'=>'alumni', 'invoices'=>'invoices'] as $endpoint => $key) {
            foreach (['csv', 'pdf'] as $format) {
                $action("export:$endpoint:$format", ($leader || $endpoint === 'invoices')
                    && $read("/export/$endpoint/$format", $key.'.view')
                    && ($endpoint !== 'invoices' || $read('/invoices', 'invoices.view')));
            }
        }

        $allow('/dashboard/schools', $leader && $read('/schools', 'schools.view'));
        $action('create:/schools', $writable && $permission('schools.create') && in_array($role, ['master','developer'], true));
        $action('update:/schools', $writable && $business && $permission('schools.update'));
        $action('delete:/schools', $writable && $role === 'developer' && $permission('schools.delete'));
        $action('admissions:review', $writable && $leader && $permission('admissions.update'));
        $action('exams:mark', $writable && $permission('grades.create') && $permission('exams.create'));
        $allow('/dashboard/school-groups', $business && $read('/school-groups'));
        $action('create:/school-groups', $writable && $business);
        $action('update:/school-groups', $writable && $business);
        $action('delete:/school-groups', $writable && $role === 'developer');
        foreach (['reports'=>'school', 'subscriptions'=>'plans', 'customers'=>'customers',
            'analytics'=>'growth', 'analytics/revenue'=>'revenue', 'analytics/growth'=>'growth', 'analytics/health'=>'health'] as $page => $kind) {
            $allowed = $ownSession && $read('/reports/workspace') && WorkspaceReportsController::allowsReportRole($role, $kind);
            $allow('/dashboard/'.$page, $allowed);
            $action('report-export:'.$kind, $allowed);
        }
        $allow('/dashboard/activity/full', $read('/dashboard/activity'));
        $allow('/dashboard/settings', !$test);
        $action('settings:school', !$test && $leader && $permission('settings.view'));
        $action('settings:users', !$test && $leader && $permission('users.view'));
        $action('settings:roles', !$test && $leader && $permission('users.view'));
        $action('settings:security', !$test && $leader && $permission('settings.view'));
        $action('settings:write', $writable && $permission('settings.update'));
        $action('settings:users-create', $writable && $leader && $permission('users.create'));
        $action('settings:roles-write', $writable && $leader && $permission('users.edit'));
        $allow('/dashboard/people-import', $writable && $leader && $permission('settings.update'));
        $allow('/dashboard/roster-onboarding', $writable && in_array($role, ['owner','master','admin'], true)
            && $permission('settings.update') && $permission('students.create') && $permission('students.update')
            && $permission('parents.create') && $permission('parents.update') && $permission('classes.create')
            && $permission('classes.update') && getenv('ROSTER_IMPORT_ENABLED') === '1'
            && (getenv('APP_ENV') !== 'production' || in_array(getenv('ROSTER_IMPORT_REGION'), ['af-south-1', 'southafricanorth', 'southafricawest'], true)));

        $allow('/dashboard/school-inbox', $read('/school-announcements'));
        $allow('/dashboard/notifications', $read('/notifications'));
        $allow('/communications/onboarding', $read('/tutorials/progress'));
        $action('notifications:write', $writable);
        $action('tutorials:write', !$test);
        $action('chat:read', $read('/chat/threads', 'chat.view'));
        $action('chat:send', $writable && $permission('chat.send'));
        $action('dashboard:summary', $read('/reports/core', 'reports.view'));
        $action('library:loans', $read('/library/issues', 'library.view'));
        $action('library:issue', $writable && $permission('library.issue') && $permission('library.create'));
        $action('library:return', $writable && $permission('library.return') && $permission('library.create'));
        $action('assignment:details', !$test && $permission('assignments.view'));
        $action('assignment:submit', $writable && $permission('assignments.submit'));
        $action('assignment:grade', $writable && $permission('assignments.grade'));
        $action('inbox:guardian', ($role === 'parent' || (!$test && in_array($role, ['owner','master','admin'], true)))
            && $read('/guardian-requests'));
        $action('inbox:slips', !$test && in_array($role, ['owner','master','admin','teacher','parent'], true));

        $delivery = $read('/communication/delivery-status', 'communication.view');
        $allow('/communications', $delivery);
        $allow('/communications/contacts', $read('/contacts', 'contacts.view'));
        $allow('/communications/campaigns', $delivery && $read('/campaigns', 'campaigns.view') && $read('/contact-groups', 'contacts.view'));
        $canReadUploads = $read('/uploads/user', 'uploads.view');
        $allow('/communications/files', $canReadUploads);
        $action('uploads:read', $canReadUploads);
        $allow('/communications/credits', $read('/credits/balance', 'credits.view'));
        $allow('/communications/profile-setup', !$test && $leader && $permission('settings.view'));
        $allow('/dashboard/templates', $read('/templates', 'templates.view'));
        $allow('/dashboard/bulk-messaging', $delivery);
        $allow('/dashboard/notification-logs', $read('/logs/sms', 'communication.view') && $read('/logs/email', 'communication.view'));
        foreach (['contacts.manage', 'campaigns.manage', 'campaigns.send', 'templates.create', 'templates.update',
            'templates.delete', 'uploads.create', 'uploads.delete', 'credits.settle'] as $key) {
            $action($key, $writable && $permission($key));
        }
        $learning = $ownSession && $permission('rooms.view');
        $allow('/dashboard/classroom', $learning);
        $allow('/communications/library', $learning && $read('/learning/library'));

        foreach (['invoices'=>'invoices', 'payments'=>'payments', 'fees'=>'fee-structures', 'payroll'=>'payroll/records',
            'accounting'=>'reports/financial'] as $page => $endpoint) {
            $key = $page === 'fees' ? 'finance' : $page;
            $allow('/dashboard/'.$page, $read('/'.$endpoint, $key.'.view'));
            $action($key.'.create', $writable && $permission($key.'.create') && $read('/'.$endpoint, $key.'.view'));
        }
        $developer = !$test && $role === 'developer' && $permission('developer.access');
        foreach (['', '/test-agent', '/schema', '/api-tester', '/seed', '/automated-tests', '/backups'] as $page) {
            $allow('/dashboard/developer'.$page, $developer);
        }

        return ['version'=>1, 'school_id'=>$school, 'role'=>$role, 'test_role'=>$test, 'pages'=>$pages, 'actions'=>$actions];
    }
}
