<?php
declare(strict_types=1);

final class SchoolRoleTest
{
    private const SCHOOL = 'cdb8e45382e08';
    private const ROLES = ['owner', 'master', 'admin', 'developer', 'teacher', 'staff', 'driver', 'student', 'parent'];
    private const READS = [
        '/auth/me','/auth/schools','/auth/profile-entity','/reports/core','/tasks','/drivers','/students','/teachers','/parents',
        '/staff','/classes','/subjects','/timetable','/grades','/exams','/attendance','/assignments',
        '/library/books','/events','/transport/routes','/notifications','/tutorials/progress','/school-announcements'
    ];

    // These routes still run the regular role, school and record checks.
    private const WORKSPACE_RESOURCES = 'students|teachers|parents|staff|drivers|classes|subjects|grades|exams|assignments|timetable|attendance|library/books|events|transport/routes|transport/vehicles|tasks|admissions|health-records|discipline|opportunities|alumni';
    private const RECORD = '(?:[1-9][0-9]{0,9}|[A-Za-z0-9]{13})';
    private const NOTICE = '[a-f0-9]{32}';
    private const WORKSPACE_ENDPOINTS = [
        'GET'=>[
            '/(?:tasks/assignees|guardian-requests|school-notices|library/(?:issues|borrowers)|dashboard/activity)',
            '/export/(?:students|teachers|parents|staff|classes|subjects|grades|exams|assignments|attendance|library|events|transport|health-records|discipline|alumni)/(?:csv|pdf)',
            '/(?:students/'.self::RECORD.'/parents|parents/'.self::RECORD.'/associations|events/'.self::RECORD.'/associations)',
            '/attendance/class/'.self::RECORD,
            '/assignments/'.self::RECORD.'/(?:submissions|submission-document/'.self::RECORD.')',
            '/drivers/'.self::RECORD.'/(?:documents|incidents|performance|schedule)',
            '/school-announcements/'.self::NOTICE.'/(?:attachment|acknowledgements)',
            '/school-notices/'.self::NOTICE.'/(?:roster|history)',
        ],
        'POST'=>[
            '/(?:attendance/bulk|transport/assign|library/issue|notifications/read-all|school-notices|school-announcements|guardian-requests)',
            '/(?:exams/'.self::RECORD.'/marks|assignments/'.self::RECORD.'/submit|assignments/submissions/'.self::RECORD.'/grade)',
            '/(?:library/return/'.self::RECORD.'|notifications/'.self::RECORD.'/read|drivers/'.self::RECORD.'/incidents)',
            '/(?:admissions/'.self::RECORD.'/enroll|parents/'.self::RECORD.'/link-student)',
            '/(?:school-announcements/'.self::NOTICE.'/acknowledge|guardian-requests/'.self::NOTICE.'/review)',
            '/school-notices/'.self::NOTICE.'/(?:respond|cancel|correct)',
        ],
        'PUT'=>['/events/'.self::RECORD.'/answer','/(?:tutorials/progress|admissions/'.self::RECORD.'/status)'],
        'DELETE'=>['/(?:notifications(?:/'.self::RECORD.')?|parents/'.self::RECORD.'/unlink-student/'.self::RECORD.')'],
    ];

    public static function workspaceEnabled(): bool
    {
        return getenv('ACADEMIXY_SCHOOL_ROLE_TEST_WRITE_ENABLED') === 'true';
    }

    public static function workspaceMode(array $actor): bool
    {
        return self::workspaceEnabled() && ($actor['school_role_test']['workspace'] ?? false) === true;
    }

    public static function liveClassroomMode(array $actor): bool
    {
        return self::workspaceMode($actor) && in_array($actor['role'], ['teacher','student'], true);
    }

    public static function liveClassroomClass(array $actor): ?int
    {
        if (!self::liveClassroomMode($actor)) return null;
        $profiles = self::profiles();
        $school = (int)$actor['school_id'];
        $teacher = self::profile($profiles['teacher'] ?? '', $school, 'teacher');
        $learner = self::profile($profiles['student'] ?? '', $school, 'student');
        if (!$teacher || !$learner) return null;
        // Resolve the shared class of the two configured synthetic profiles. Never
        // list every class the Test Teacher can access through their other assignments.
        $query = getDB()->prepare("SELECT DISTINCT c.id FROM classes c
            JOIN schools sch ON sch.id=c.school_id AND sch.status='active' AND BINARY sch.school_code=?
            JOIN students s ON s.school_id=c.school_id AND s.class_id=c.id
            JOIN teachers t ON t.school_id=c.school_id
            LEFT JOIN teacher_classes tc ON tc.teacher_id=t.id AND tc.class_id=c.id
            WHERE c.school_id=? AND c.status='active' AND c.class_code IS NOT NULL
            AND s.user_id=? AND s.status='active' AND t.user_id=? AND t.status='active'
            AND (t.id=c.class_teacher_id OR tc.class_id IS NOT NULL) LIMIT 2");
        $query->execute([self::SCHOOL, $school, $learner['id'], $teacher['id']]);
        $classes = $query->fetchAll(PDO::FETCH_COLUMN);
        return count($classes) === 1 ? (int)$classes[0] : null;
    }

    public static function roles(array $actor): array
    {
        if (isset($actor['impersonated_by']) || isset($actor['impersonation'])) return [];
        if (isset($actor['school_role_test'])) return array_keys(self::profiles());
        return self::owner((int)$actor['user_id'], (int)$actor['school_id'], $actor['central_login'] ?? [])
            ? array_keys(self::profiles()) : [];
    }

    public static function start(array $actor, string $role, string $bearer): ?string
    {
        $code = self::profiles()[$role] ?? null;
        $schoolId = (int)$actor['school_id'];
        $owner = (int)$actor['user_id'];
        if (!$code || isset($actor['school_role_test']) || isset($actor['impersonated_by']) || isset($actor['impersonation'])
            || !self::owner($owner, $schoolId, $actor['central_login'] ?? [])) return null;
        $profile = self::profile($code, $schoolId, $role);
        if (!$profile || (int)$profile['id'] === $owner) return null;
        return AuthMiddleware::generateToken((int)$profile['id'], $profile['email'], $role, $schoolId, null, [
            'owner'=>$owner, 'owner_session'=>(int)$actor['session_version'], 'proof'=>$actor['central_login'],
            'expiry'=>min((int)$actor['exp'], time()+900), 'source_hash'=>hash('sha256', $bearer),
            'workspace'=>self::workspaceEnabled(),
        ]);
    }

    private const PROFILE_ENTITIES = [
        'parent'=>'parents', 'student'=>'students', 'teacher'=>'teachers', 'staff'=>'staff', 'driver'=>'drivers',
    ];

    public static function profileEntity(string $role): ?string
    {
        return self::PROFILE_ENTITIES[$role] ?? null;
    }

    public static function allowsEndpoint(string $role, string $method, string $path, bool $workspace = false): bool
    {
        if ($method==='GET' && $path==='/home/'.$role) return true;
        if ($workspace && in_array($role,['teacher','admin','master','staff','driver','parent','student'],true)) {
            if ($path==='/operations/teaching' && $method==='GET' && $role==='teacher') return true;
            if ($path==='/operations/meetings' && in_array($method,['GET','POST'],true)) return true;
            if ($path==='/operations/work' && !in_array($role,['parent','student'],true) && in_array($method,['GET','POST','PUT'],true)) return true;
        }
        if (!in_array($role,['student','driver'],true) && in_array($method,['GET','POST'],true)
            && $path==='/help/assistant') return true;
        if ($workspace && $role==='student' && $path==='/learner-sharing' && in_array($method,['GET','POST'],true)) return true;
        if ($role==='developer' && $method==='GET' && $path==='/health/detailed') return true;
        if ($workspace && in_array($role,['admin','parent','student','teacher','driver','staff'],true)
            && in_array($method,['GET','POST'],true) && $path==='/learner-care') return true;
        if ($workspace && in_array($role,['admin','teacher','master'],true) && $method==='POST' && $path==='/school-announcements/tools') return true;
        if ($workspace && $role==='student' && $method==='POST' && $path==='/notifications/sync') return true;
        if ($workspace && $role==='teacher' && $method==='POST' && preg_match('~^/academics/courses/[A-Za-z0-9]{13}/time$~D',$path)) return true;
        if ($workspace && $role==='parent' && $method==='GET'
            && preg_match('~\A/academics/courses(?:/[A-Za-z0-9]{13}(?:/materials)?)?\z~D',$path)) return true;
        if ($workspace && in_array($role, ['teacher','student'], true)) {
            if (($method==='GET' || ($method==='POST' && $role==='teacher'))
                && preg_match('~^/academics/courses/[A-Za-z0-9]{13}/materials$~D',$path)) return true;
            if (($method==='GET' || ($method==='PUT' && $role==='teacher'))
                && preg_match('~^/academics/courses/[A-Za-z0-9]{13}/guide$~D',$path)) return true;
            if ($method === 'GET' && preg_match('~\A/academics/(?:courses(?:/[A-Za-z0-9]{13})?|recordings/[a-f0-9]{32}|quizzes(?:/[a-f0-9]{32})?)\z~D',$path)) return true;
            if ($role === 'student' && $method === 'POST'
                && preg_match('~\A/academics/quizzes/[a-f0-9]{32}/(?:attempt|suggest)\z~D',$path)) return true;
            if ($role === 'teacher') {
                $academic = match ($method) {
                    'GET' => '(?:courses/[A-Za-z0-9]{13}/cover-search|quizzes/[a-f0-9]{32}/review)',
                    'POST' => '(?:courses/[A-Za-z0-9]{13}/recording|quizzes(?:/import|/[a-f0-9]{32}/(?:publish|review))?)',
                    'PUT' => '(?:courses/[A-Za-z0-9]{13}/cover|quizzes/[a-f0-9]{32})',
                    default => null,
                };
                if ($academic && preg_match('~\A/academics/'.$academic.'\z~D',$path)) return true;
            }
            if ($method === 'GET' && in_array($path, ['/learning/library','/learning/classrooms'], true)) return true;
            if ($method === 'POST' && preg_match('~\A/learning/classrooms/ac[qr]-[a-f0-9]{32}/join\z~', $path)) return true;
            if ($method === 'GET' && preg_match('~\A/learning/classrooms/ac[qr]-[a-f0-9]{32}/status\z~', $path)) return true;
            if ($role === 'teacher') {
                if ($method === 'POST' && ($path === '/learning/classrooms'
                    || preg_match('~\A/learning/classrooms/ac[qr]-[a-f0-9]{32}/(?:remove|end)\z~', $path))) return true;
                if ($method === 'GET' && preg_match('~\A/learning/classrooms/ac[qr]-[a-f0-9]{32}/roster\z~', $path)) return true;
            }
        }
        if ($workspace && in_array($role, ['owner','admin','master'], true)
            && $method === 'GET' && $path === '/dashboard/activity') return true;
        if ($workspace && $role === 'admin') {
            if ($method === 'GET' && (in_array($path, ['/reports/workspace','/communication/delivery-status',
                '/communication/recipients/options','/templates','/templates/placeholders','/contacts',
                '/contact-groups','/campaigns'], true)
                || preg_match('~\A/settings/school/[1-9][0-9]{0,9}(?:/readiness)?\z~D', $path))) return true;
            if ($method === 'POST' && preg_match('~\A/imports/(?:teachers|staff|parents|drivers|students|classes|subjects|admissions|workbook)/preview\z~D', $path)) return true;
        }
        if ($role === 'driver' && $method === 'GET' && $path === '/transport/passengers') return true;
        if ($workspace && in_array($role,['master','teacher'],true) && $method === 'GET' && $path === '/reports/workspace') return true;
        if ($workspace && $role === 'driver') {
            if ($method === 'POST' && $path === '/transport/trips') return true;
            if ($method === 'POST' && ($path === '/uploads/file' || preg_match('~\A/drivers/[1-9][0-9]{0,9}/documents\z~', $path))) return true;
            if ($method === 'GET' && ($path === '/uploads/user'
                || preg_match('~\A/uploads/(?:entity/driver|download)/[1-9][0-9]{0,9}\z~', $path)
                || preg_match('~\A/uploads/operations/[a-f0-9-]{36}\z~i', $path))) return true;
        }
        if ($workspace && self::allowsWorkspaceEndpoint($method, $path)) return true;
        if ($method !== 'GET') return false;
        if (in_array($path, self::READS, true)) return true;
        if ($role === 'owner' && in_array($path, ['/export/grades/csv','/export/grades/pdf'], true)) return true;
        if ($role === 'parent' && $path === '/guardian-requests') return true;
        $entity = self::profileEntity($role);
        return $entity !== null && preg_match('~\A/'.$entity.'/[1-9][0-9]{0,9}\z~', $path) === 1;
    }

    private static function allowsWorkspaceEndpoint(string $method, string $path): bool
    {
        $resource = '/(?:'.self::WORKSPACE_RESOURCES.')';
        $record = '/'.self::RECORD;
        $pattern = match ($method) {
            'GET' => $resource.'(?:'.$record.')?',
            'POST' => $resource,
            'PUT', 'DELETE' => $resource.$record,
            default => null,
        };
        foreach (array_filter([$pattern, ...(self::WORKSPACE_ENDPOINTS[$method] ?? [])]) as $candidate) {
            if (preg_match('~\A'.$candidate.'\z~D', $path) === 1) return true;
        }
        return false;
    }

    public static function allows(array $payload, string $method, string $path): bool
    {
        $test = $payload['school_role_test'] ?? [];
        $schoolId = (int)$payload['school_id'];
        $role = (string)$payload['role'];
        $workspace = self::workspaceMode($payload);
        if (($test['expiry'] ?? 0) <= time() || !self::allowsEndpoint($role, $method, $path, $workspace)) return false;
        $entity = self::profileEntity($role);
        $profileRead = $entity !== null && preg_match('~\A/'.$entity.'/([1-9][0-9]{0,9})\z~', $path, $record);
        $code = self::profiles()[$role] ?? null;
        if (!$code || !self::owner((int)$test['owner'], $schoolId, $test['proof'], (int)$test['owner_session'])) return false;
        $revoked = getDB()->prepare('SELECT 1 FROM revoked_access_tokens WHERE token_hash=? AND expires_at>NOW()');
        $revoked->execute([$test['source_hash']]);
        if ($revoked->fetchColumn()) return false;
        $profile = self::profile($code, $schoolId, $role);
        if (!$profile || (int)$profile['id'] !== (int)$payload['user_id']) return false;
        if ($workspace || !$profileRead) return true;
        $owned = getDB()->prepare("SELECT 1 FROM $entity WHERE id=? AND user_id=? AND school_id=?");
        $owned->execute([(int)$record[1], (int)$profile['id'], $schoolId]);
        return (bool)$owned->fetchColumn();
    }

    private static function profiles(): array
    {
        if (getenv('ACADEMIXY_SCHOOL_ROLE_TEST_ENABLED') !== 'true') return [];
        $profiles = json_decode((string)getenv('ACADEMIXY_SCHOOL_ROLE_TEST_PROFILES'), true);
        if (!is_array($profiles) || count($profiles) !== count(self::ROLES)) return [];
        foreach (self::ROLES as $role) {
            if (!is_string($profiles[$role] ?? null) || !preg_match('/\A[A-Za-z0-9]{13}\z/', $profiles[$role])) return [];
        }
        return count(array_unique($profiles)) === count(self::ROLES) ? array_replace(array_fill_keys(self::ROLES, ''), $profiles) : [];
    }

    private static function owner(int $owner, int $schoolId, array $proof, ?int $session = null): bool
    {
        if (self::profiles() === [] || !is_string($proof['sub'] ?? null) || !is_string($proof['issuer'] ?? null)) return false;
        $production = getenv('APP_ENV') !== 'local';
        $subject = (string)getenv('ACADEMIXY_SCHOOL_ROLE_TEST_OWNER_SUB');
        if ($production && ($subject === '' || !hash_equals($subject, $proof['sub']) || $proof['issuer'] !== 'https://auth.ieosuia.com')) return false;
        $query = getDB()->prepare("SELECT u.session_version FROM users u JOIN schools s ON s.id=u.school_id
            WHERE u.id=? AND u.school_id=? AND BINARY s.school_code=? AND s.status='active'
            AND u.status='active' AND u.email_verified_at IS NOT NULL
            AND BINARY u.email=? AND BINARY u.identity_issuer=? AND BINARY u.identity_subject=?");
        $query->execute([$owner, $schoolId, self::SCHOOL, $production ? 'vendaboy.lm@gmail.com' : 'admin@academy.test', $proof['issuer'], $proof['sub']]);
        $version = $query->fetchColumn();
        if ($version === false || ($session !== null && (int)$version !== $session)) return false;
        return in_array(AuthMiddleware::schoolAuthority($owner, $schoolId)['role'] ?? '', ['owner','admin','master'], true);
    }

    private static function profile(string $code, int $schoolId, string $role): ?array
    {
        $query = getDB()->prepare("SELECT u.id,u.email FROM users u
            WHERE BINARY u.user_code=? AND u.school_id=? AND u.status='active' AND u.email_verified_at IS NULL
            AND u.identity_issuer IS NULL AND u.identity_subject IS NULL AND BINARY u.password='!qa-disabled!'
            AND BINARY u.email=?
            AND NOT EXISTS (SELECT 1 FROM user_school_access m WHERE m.user_id=u.id AND m.school_id<>u.school_id)");
        $query->execute([$code, $schoolId, "qa-$role@academixy.invalid"]);
        $profile = $query->fetch(PDO::FETCH_ASSOC);
        return $profile && (AuthMiddleware::schoolAuthority((int)$profile['id'], $schoolId)['role'] ?? '') === $role ? $profile : null;
    }
}
