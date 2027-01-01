<?php

require_once __DIR__ . '/SchoolGovernanceStore.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/ApiResponse.php';

final class DeletionApprovalService
{
    private const PERMISSIONS = [
        'students' => 'students.delete', 'parents' => 'parents.delete', 'teachers' => 'teachers.delete',
        'staff' => 'staff.delete', 'drivers' => 'drivers.delete', 'classes' => 'classes.delete', 'rooms' => 'rooms.delete',
        'subjects' => 'subjects.delete', 'exams' => 'exams.delete', 'grades' => 'grades.delete',
        'assignments' => 'assignments.delete', 'attendance' => 'attendance.delete',
        'timetable' => 'timetable.delete', 'tasks' => 'tasks.delete', 'admissions' => 'admissions.delete',
        'alumni' => 'alumni.delete', 'events' => 'events.delete', 'discipline' => 'discipline.delete',
        'health-records' => 'health.delete', 'library' => 'library.delete', 'transport' => 'transport.delete',
        'templates' => 'templates.delete', 'contacts' => 'contacts.manage', 'campaigns' => 'campaigns.manage',
        'invoices' => 'invoices.delete', 'payments' => 'finance.delete', 'fee-structures' => 'finance.delete',
        'schools' => 'schools.delete', 'school-groups' => 'schools.delete', 'users' => 'users.delete',
    ];

    private const RANK = ['driver'=>1, 'student'=>1, 'parent'=>1, 'staff'=>2, 'teacher'=>2, 'admin'=>3, 'master'=>4, 'owner'=>5];
    private static ?array $claim = null;

    public static function intercept(string $method, string $uri): ?array
    {
        if ($method !== 'DELETE') return null;
        $path = '/' . trim($uri, '/');
        $resource = explode('/', trim($path, '/'))[0] ?? '';
        $permission = self::PERMISSIONS[$resource] ?? null;
        if (!$permission || !self::isGovernedRecordPath($path)) return null;

        return self::authorize(AuthMiddleware::authenticate(), $path, $resource, $permission);
    }

    public static function authorizeRoleArchive(array $user, string $roleCode): ?array
    {
        return self::authorize($user, '/role-management/roles/'.$roleCode, 'roles', 'users.edit');
    }

    private static function authorize(array $user, string $path, string $resource, string $permission): ?array
    {
        $user = AuthMiddleware::governanceActor($user);
        $schoolId = (int)$user['school_id'];
        $role = (string)$user['role'];
        $config = SchoolGovernanceStore::config($schoolId);
        $approvalId = self::header('X-Deletion-Approval-ID');
        if (!$config['policy_revision']) {
            return $approvalId === '' ? null : ApiResponse::error('Deletion approval is no longer current', 403);
        }
        if (SchoolRoleTest::workspaceMode($user)) {
            // A test session can exercise ordinary direct deletion rights. An
            // approval request or decision must come from the real account.
            if ($approvalId === '' && self::canDeleteDirectly($role, $config)) return null;
            return ApiResponse::error('Use your own school account to request or execute deletion approval',403);
        }
        if ($role === 'developer' && $approvalId === '') return null;
        if (!self::currentMember($user)) return ApiResponse::error('Use your current school membership to manage deletions',403);
        if (!RBACMiddleware::hasPermission($role, $permission)) return ApiResponse::error('Insufficient permissions for this deletion',403);

        require_once __DIR__.'/../middleware/CoreScope.php';
        if (!CoreScope::ownsDeletionTarget(getDB(),$schoolId,$path)) {
            return ApiResponse::error('Access denied',403);
        }
        if ($approvalId !== '') {
            $claimed = self::claim($user,$approvalId,$path);
            if (!$claimed) return ApiResponse::error('Deletion approval is invalid, expired or already used',403);
            self::$claim = ['school_id'=>$schoolId,'id'=>$approvalId];
            return null;
        }

        if ($role === 'owner' || $role === $config['deletion_approver_role']) return null;
        $category = SchoolGovernanceStore::permissionCategory($permission);
        if (($category && !SchoolGovernanceStore::roleCategoryEnabled($schoolId,$role,$category))
            || !SchoolGovernanceStore::roleCategoryEnabled($schoolId,$role,'deletion_requests')) {
            return ApiResponse::error('Your school permissions do not allow this deletion request',403);
        }
        if (!isset(self::RANK[$role])) return ApiResponse::error('Current school membership is required',403);
        $approverRole = self::RANK[$config['deletion_approver_role']] > self::RANK[$role] ? $config['deletion_approver_role'] : 'owner';
        try {
            $request = self::submit($user,$path,$resource,$approverRole,$config['policy_revision']);
        } catch (DomainException $error) {
            return ApiResponse::error($error->getMessage(),409);
        }
        http_response_code(409);
        return [
            'success' => false,
            'code' => 'DELETION_APPROVAL_PENDING',
            'message' => 'Deletion request submitted to ' . ucfirst($approverRole) . ' for approval',
            'data' => ['deletion_request' => $request],
        ];
    }

    // A second, target-specific rule can defer execution. Keep the first
    // approval usable by the same reviewer while the second is pending.
    public static function deferClaim(): void
    {
        if (!self::$claim) return;
        $claim = self::$claim;
        self::update((int)$claim['school_id'],$claim['id'],static function (array $request): array {
            if ($request['status'] === 'processing') $request['status'] = 'approved';
            return $request;
        });
        self::$claim = null;
    }

    public static function finalizeExecuted(array $response): void
    {
        if (!self::$claim) return;
        $claim = self::$claim;
        self::$claim = null;
        if (($response['success'] ?? false) !== true) return;
        self::update((int)$claim['school_id'],$claim['id'],static function (array $request): array {
            if (($request['status'] ?? null) === 'processing') {
                $request['status'] = 'executed';
                $request['executed_at'] = $request['updated_at'] = gmdate('c');
            }
            return $request;
        });
    }

    public static function isCurrent(array $request): bool
    {
        return in_array($request['status'] ?? null,['pending','approved'],true) && (int)($request['expires_at'] ?? 0) > time();
    }

    public static function canDeleteDirectly(string $role, array $config): bool
    {
        return !$config['policy_revision'] || in_array($role, ['owner','developer',$config['deletion_approver_role']], true);
    }

    private static function currentMember(array $user): bool
    {
        if (isset($user['school_role_test']) || isset($user['impersonated_by']) || isset($user['impersonation'])) return false;
        $authority = AuthMiddleware::schoolAuthority((int)$user['user_id'],(int)$user['school_id']);
        return $authority && $authority['role'] === $user['role'] && $authority['access_level'] !== 'view';
    }

    private static function canDecide(array $user, array $request, array $config): bool
    {
        $role = $user['role'];
        $requester = AuthMiddleware::schoolAuthority((int)($request['requester_user_id'] ?? 0),(int)$user['school_id']);
        return !SchoolRolePolicy::blocked($user,'deletion.approve') && self::currentMember($user) && $requester && $requester['access_level'] !== 'view'
            && (int)$user['user_id'] !== (int)$request['requester_user_id']
            && $config['policy_revision'] && $config['policy_revision'] === ($request['policy_revision'] ?? null)
            && $requester['role'] === ($request['requester_role'] ?? null)
            && (self::RANK[$role] ?? 0) > (self::RANK[$requester['role']] ?? PHP_INT_MAX)
            && ($role === 'owner' || ($role === $config['deletion_approver_role'] && $role === ($request['approver_role'] ?? null)));
    }

    public static function visibleRequests(array $user): array
    {
        $school = (int)$user['school_id'];
        $config = SchoolGovernanceStore::config($school);
        $canReview = self::currentMember($user) && ($user['role'] === 'owner' || $user['role'] === $config['deletion_approver_role']);
        $requests = [];
        foreach (SchoolGovernanceStore::requests($school) as $request) {
            if (($request['policy_revision'] ?? null) !== $config['policy_revision']) continue;
            if (!self::isCurrent($request) && !in_array($request['status'] ?? null,['processing','executed','rejected'],true)) continue;
            $own = (int)$request['requester_user_id'] === (int)$user['user_id'];
            if (!$own && (!$canReview || !self::canDecide($user,$request,$config))) continue;
            $request['can_decide'] = $canReview && self::canDecide($user,$request,$config);
            $request['can_execute'] = $request['can_decide'] && (int)($request['reviewed_by'] ?? 0) === (int)$user['user_id'];
            $requests[] = $request;
        }
        usort($requests,static fn($left,$right) => strcmp((string)$right['requested_at'],(string)$left['requested_at']));
        return ['can_review'=>$canReview,'requests'=>$requests];
    }

    public static function decide(array $user, string $id, string $decision, ?string $reason = null): ?array
    {
        if (!preg_match('/\A[a-f0-9]{24}\z/D',$id) || !in_array($decision,['approved','rejected'],true)
            || !self::currentMember($user)) return null;
        $school = (int)$user['school_id'];
        return self::update($school,$id,static function (array $request) use ($user,$decision,$reason,$school): ?array {
            $config = SchoolGovernanceStore::config($school);
            if (!self::isCurrent($request) || !self::canDecide($user,$request,$config)) return null;
            if ($request['status'] !== 'pending') return $request;
            $request['status'] = $decision;
            $request['reviewed_by'] = (int)$user['user_id'];
            $request['reviewed_at'] = $request['updated_at'] = gmdate('c');
            if ($reason !== null) $request['review_reason'] = mb_substr(trim($reason),0,500);
            return $request;
        });
    }

    private static function submit(array $user, string $path, string $resource, string $approverRole, string $revision): array
    {
        $created = null;
        SchoolGovernanceStore::mutateRequests((int)$user['school_id'], static function (array $requests) use ($user, $path, $resource, $approverRole, $revision, &$created): array {
            $outstanding = 0;
            foreach ($requests as $request) {
                if (!self::isCurrent($request) || ($request['policy_revision'] ?? null) !== $revision) continue;
                $outstanding++;
                if ( ($request['resource_path'] ?? '') === $path && (int)($request['requester_user_id'] ?? 0) === (int)$user['user_id']) {
                    $created = $request;
                    return $requests;
                }
            }
            if ($outstanding >= 80) throw new DomainException('Review outstanding deletion requests before submitting another');
            $now = gmdate('c');
            $created = [
                'id' => bin2hex(random_bytes(12)),
                'status' => 'pending',
                'resource_type' => $resource,
                'resource_path' => $path,
                'resource_label' => self::label($path),
                'requester_user_id' => (int)$user['user_id'],
                'requester_role' => (string)$user['role'],
                'approver_role' => $approverRole,
                'policy_revision' => $revision,
                'expires_at' => time() + 86400,
                'requested_at' => $now,
                'updated_at' => $now,
            ];
            $requests[] = $created;
            return $requests;
        });
        return $created;
    }

    private static function claim(array $user, string $id, string $path): ?array
    {
        if (!preg_match('/\A[a-f0-9]{24}\z/D',$id)) return null;
        $school = (int)$user['school_id'];
        return self::update($school,$id,static function (array $request) use ($user,$path,$school): ?array {
            if ($request['status'] !== 'approved' || !self::isCurrent($request) || $request['resource_path'] !== $path
                || (int)$request['reviewed_by'] !== (int)$user['user_id']
                || !self::canDecide($user,$request,SchoolGovernanceStore::config($school))) return null;
            $request['status'] = 'processing';
            $request['updated_at'] = gmdate('c');
            return $request;
        });
    }

    private static function update(int $schoolId, string $id, callable $mutator): ?array
    {
        $updated = null;
        SchoolGovernanceStore::mutateRequests($schoolId, static function (array $requests) use ($id, $mutator, &$updated): array {
            foreach ($requests as $index => $request) {
                if (($request['id'] ?? '') !== $id) continue;
                $updated = $mutator($request);
                if (is_array($updated)) $requests[$index] = $updated;
                break;
            }
            return $requests;
        });
        return $updated;
    }

    private static function isGovernedRecordPath(string $path): bool
    {
        if (preg_match('#/(?:unlink-student|roles|schools)/#', $path)) return false;
        return (bool)preg_match('#^/(?:(?:library/books|transport/(?:routes|vehicles))|[a-z][a-z0-9-]*)/[A-Za-z0-9_-]{1,64}$#D',$path);
    }

    private static function label(string $path): string
    {
        $parts = explode('/', trim($path, '/'));
        $identifier = end($parts);
        $type = str_replace('-', ' ', $parts[0] ?? 'record');
        return ucfirst($type) . ' ' . $identifier;
    }

    private static function header(string $name): string
    {
        foreach (getallheaders() as $header => $value) {
            if (strcasecmp($header, $name) === 0) return trim((string)$value);
        }
        return '';
    }
}
