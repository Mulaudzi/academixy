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
            '/imports/(?:students|teachers|staff|drivers)/operations/[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}',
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
            '/imports/(?:students|teachers|staff|drivers)/(?:preview|commit)',
            '/(?:exams/'.self::RECORD.'/marks|assignments/'.self::RECORD.'/submit|assignments/submissions/'.self::RECORD.'/grade)',
            '/(?:library/return/'.self::RECORD.'|notifications/'.self::RECORD.'/read|drivers/'.self::RECORD.'/incidents)',
            '/(?:admissions/'.self::RECORD.'/enroll|parents/'.self::RECORD.'/link-student)',
            '/(?:school-announcements/'.self::NOTICE.'/acknowledge|guardian-requests/'.self::NOTICE.'/review)',
            '/school-notices/'.self::NOTICE.'/(?:respond|cancel|correct)',
        ],
        'PUT'=>['/(?:tutorials/progress|admissions/'.self::RECORD.'/status)'],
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
        if ($workspace && $role === 'driver') {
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
