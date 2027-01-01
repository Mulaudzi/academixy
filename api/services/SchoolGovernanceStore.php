<?php

if (!function_exists('getDB')) require_once __DIR__ . '/../config/db.php';

final class SchoolGovernanceStore
{
    private const CONFIG_KEY = 'school_governance';
    private const REQUESTS_KEY = 'governance_deletion_requests';
    private const ROLES = ['master', 'admin', 'teacher', 'staff'];
    private const CATEGORIES = [
        'people', 'academics', 'operations', 'communications',
        'finance', 'settings', 'deletion_requests',
    ];

    public static function defaults(): array
    {
        return [
            'deletion_approver_role' => 'owner',
            'permissions_reviewed_at' => null,
            'policy_revision' => null,
            'role_permissions' => [
                'master' => array_fill_keys(self::CATEGORIES, true),
                'admin' => array_fill_keys(self::CATEGORIES, true),
                'teacher' => [
                    'people' => false, 'academics' => true, 'operations' => true,
                    'communications' => true, 'finance' => false, 'settings' => false,
                    'deletion_requests' => false,
                ],
                'staff' => [
                    'people' => false, 'academics' => false, 'operations' => true,
                    'communications' => false, 'finance' => false, 'settings' => false,
                    'deletion_requests' => false,
                ],
            ],
        ];
    }

    public static function config(int $schoolId): array
    {
        $saved = self::readSetting($schoolId, self::CONFIG_KEY);
        $config = self::defaults();
        // Recommend working teacher rosters and staff channels only at first review
        // in the school operations pilot. This is a ceiling on existing access.
        // Saved owner decisions (including explicit denials) always take precedence.
        if ($saved===null && getenv('ACADEMIXY_SCHOOL_OPERATIONS_CODES')) {
            require_once __DIR__.'/SchoolOperations.php';
            if (SchoolOperations::workspaceEnabled(getDB(),$schoolId)) {
                $config['role_permissions']['teacher']['people']=true;
                $config['role_permissions']['staff']['people']=true;
                $config['role_permissions']['staff']['communications']=true;
            }
        }
        if (is_array($saved)) {
            if (in_array($saved['deletion_approver_role'] ?? '', ['owner', 'master', 'admin'], true)) {
                $config['deletion_approver_role'] = $saved['deletion_approver_role'];
            }
            if (is_string($saved['permissions_reviewed_at'] ?? null)) {
                $config['permissions_reviewed_at'] = $saved['permissions_reviewed_at'];
                if (is_string($saved['policy_revision'] ?? null) && preg_match('/\A[a-f0-9]{32}\z/D', $saved['policy_revision'])) {
                    $config['policy_revision'] = $saved['policy_revision'];
                }
            }
            foreach (self::ROLES as $role) {
                foreach (self::CATEGORIES as $category) {
                    if (is_array($saved['role_permissions'][$role] ?? null) && array_key_exists($category, $saved['role_permissions'][$role])) {
                        if (is_array($saved['role_permissions'][$role]) && is_bool($saved['role_permissions'][$role][$category])) {
                            $config['role_permissions'][$role][$category] = $saved['role_permissions'][$role][$category];
                        }
                    }
                }
            }
        }
        if (in_array($config['deletion_approver_role'], self::ROLES, true)) {
            $config['role_permissions'][$config['deletion_approver_role']]['deletion_requests'] = true;
        }
        return $config;
    }

    public static function saveConfig(int $schoolId, array $input): array
    {
        $current = self::config($schoolId);
        $config = $current;
        $approver = $input['deletion_approver_role'] ?? $config['deletion_approver_role'];
        if (!in_array($approver, ['owner', 'master', 'admin'], true)) {
            throw new InvalidArgumentException('Deletion approver must be Owner, Master or Admin');
        }
        $config['deletion_approver_role'] = $approver;
        if (isset($input['role_permissions']) && !is_array($input['role_permissions'])) {
            throw new InvalidArgumentException('Role permissions must be an object');
        }
        foreach (self::ROLES as $role) {
            $values = $input['role_permissions'][$role] ?? [];
            if (!is_array($values)) continue;
            foreach (self::CATEGORIES as $category) {
                if (array_key_exists($category, $values)) {
                    if (!is_bool($values[$category])) throw new InvalidArgumentException('Role permission values must be true or false');
                    $config['role_permissions'][$role][$category] = $values[$category];
                }
            }
        }
        if (in_array($approver, self::ROLES, true)) {
            $config['role_permissions'][$approver]['deletion_requests'] = true;
        }
        if (!$config['policy_revision'] || $config['deletion_approver_role'] !== $current['deletion_approver_role']
            || $config['role_permissions'] !== $current['role_permissions']) {
            $config['policy_revision'] = bin2hex(random_bytes(16));
        }
        $config['permissions_reviewed_at'] = gmdate('c');
        self::writeSetting($schoolId, self::CONFIG_KEY, $config);
        return $config;
    }

    public static function permissionCategory(string $permission): ?string
    {
        $prefix = explode('.', $permission, 2)[0];
        if (in_array($prefix, ['students', 'teachers', 'parents', 'staff', 'drivers', 'users'], true)) return 'people';
        if (in_array($prefix, ['classes', 'subjects', 'exams', 'grades', 'assignments', 'timetable'], true)) return 'academics';
        if (in_array($prefix, ['attendance', 'library', 'transport', 'events', 'tasks', 'admissions', 'discipline', 'health', 'alumni', 'rooms'], true)) return 'operations';
        if (in_array($prefix, ['communication', 'templates', 'contacts', 'campaigns', 'credits', 'chat'], true)) return 'communications';
        if (in_array($prefix, ['finance', 'invoices', 'payments', 'accounting', 'payroll', 'reports'], true)) return 'finance';
        if (in_array($prefix, ['settings', 'schools'], true)) return 'settings';
        return null;
    }

    public static function roleCategoryEnabled(int $schoolId, string $role, string $category): bool
    {
        $config = self::config($schoolId);
        if (!$config['policy_revision']) return true;
        return (bool)($config['role_permissions'][$role][$category] ?? true);
    }

    public static function requests(int $schoolId): array
    {
        $requests = self::readSetting($schoolId, self::REQUESTS_KEY);
        return is_array($requests) ? array_values($requests) : [];
    }

    public static function mutateRequests(int $schoolId, callable $mutator): array
    {
        $db = getDB();
        $ownsTransaction = !$db->inTransaction();
        if ($ownsTransaction) $db->beginTransaction();
        try {
            $db->prepare("INSERT INTO system_settings(school_id,setting_key,setting_value,setting_type) VALUES(?,?,?,'json') ON DUPLICATE KEY UPDATE setting_key=VALUES(setting_key)")
                ->execute([$schoolId, self::REQUESTS_KEY, '[]']);
            $query = $db->prepare('SELECT setting_value FROM system_settings WHERE school_id=? AND setting_key=? FOR UPDATE');
            $query->execute([$schoolId, self::REQUESTS_KEY]);
            $requests = json_decode((string)$query->fetchColumn(), true);
            if (!is_array($requests)) $requests = [];
            $requests = $mutator(array_values($requests));
            if (!is_array($requests)) throw new RuntimeException('Invalid deletion request update');
            $requests = self::pruneRequests($requests);
            $db->prepare("UPDATE system_settings SET setting_value=?,setting_type='json' WHERE school_id=? AND setting_key=?")
                ->execute([json_encode(array_values($requests), JSON_UNESCAPED_SLASHES), $schoolId, self::REQUESTS_KEY]);
            if ($ownsTransaction) $db->commit();
            return array_values($requests);
        } catch (Throwable $error) {
            if ($ownsTransaction && $db->inTransaction()) $db->rollBack();
            throw $error;
        }
    }

    private static function pruneRequests(array $requests): array
    {
        $cutoff = time() - 30 * 86400;
        $requests = array_values(array_filter($requests, static function ($request) use ($cutoff) {
            if (!is_array($request)) return false;
            if (($request['status'] ?? '') === 'pending' || ($request['status'] ?? '') === 'approved') return true;
            return strtotime((string)($request['updated_at'] ?? $request['requested_at'] ?? '')) >= $cutoff;
        }));
        $active = [];
        $history = [];
        foreach ($requests as $request) {
            if (($request['status'] ?? '') === 'processing' || DeletionApprovalService::isCurrent($request)) $active[] = $request;
            else $history[] = $request;
        }
        return array_merge(array_slice($history,-80),$active);
    }

    private static function readSetting(int $schoolId, string $key): ?array
    {
        $query = getDB()->prepare('SELECT setting_value FROM system_settings WHERE school_id=? AND setting_key=? LIMIT 1');
        $query->execute([$schoolId, $key]);
        $value = $query->fetchColumn();
        if ($value === false) return null;
        $decoded = json_decode((string)$value, true);
        return is_array($decoded) ? $decoded : null;
    }

    private static function writeSetting(int $schoolId, string $key, array $value): void
    {
        getDB()->prepare("INSERT INTO system_settings(school_id,setting_key,setting_value,setting_type) VALUES(?,?,?,'json') ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value),setting_type='json'")
            ->execute([$schoolId, $key, json_encode($value, JSON_UNESCAPED_SLASHES)]);
    }
}
