<?php

require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/SchoolGovernanceStore.php';
require_once __DIR__ . '/../services/DeletionApprovalService.php';

final class GovernanceController
{
    public function onboarding(?array $data = null): array
    {
        $user = AuthMiddleware::governanceActor(AuthMiddleware::authenticate());
        $schoolId = (int)$user['school_id'];
        header('Cache-Control: no-store');
        if (!in_array($user['role'],['owner','master','admin'],true) || isset($user['school_role_test']) || isset($user['impersonated_by'])) {
            return ApiResponse::error('Current school leadership is required',403);
        }
        if ($data !== null) {
            if ($user['role'] !== 'owner' || ($user['school_access_level'] ?? 'view') === 'view') return ApiResponse::error('Only the school owner can change onboarding governance', 403);
            $role=$data['deletion_approver_role'] ?? SchoolGovernanceStore::config($schoolId)['deletion_approver_role'];
            if (!is_string($role) || !in_array($role,['owner','master','admin'],true) || !$this->roleExists($schoolId,$role)) {
                return ApiResponse::error('Choose an active deletion approver in this school',422);
            }
            try {
                SchoolGovernanceStore::saveConfig($schoolId, $data);
            } catch (InvalidArgumentException $error) {
                return ApiResponse::error($error->getMessage(), 422);
            }
        }
        return ApiResponse::success($this->onboardingState($schoolId, (string)$user['role']));
    }

    public function deletionRequests(): array
    {
        header('Cache-Control: no-store');
        $user=AuthMiddleware::governanceActor(AuthMiddleware::authenticate());
        if (isset($user['school_role_test']) || isset($user['impersonated_by'])) return ApiResponse::error('Current school membership is required',403);
        return ApiResponse::success(DeletionApprovalService::visibleRequests($user));
    }

    public function approve(string $id): array
    {
        $user = AuthMiddleware::governanceActor(AuthMiddleware::authenticate());
        $request = DeletionApprovalService::decide($user, $id, 'approved');
        if (!$request) return ApiResponse::error('Deletion request not found or approval is not permitted', 403);
        if (($request['status'] ?? '') !== 'approved') return ApiResponse::error('Deletion request is no longer pending', 409);
        return ApiResponse::success($request, 'Deletion approved. The record can now be removed.');
    }

    public function reject(string $id, array $data): array
    {
        $user = AuthMiddleware::governanceActor(AuthMiddleware::authenticate());
        $request = DeletionApprovalService::decide($user, $id, 'rejected', isset($data['reason']) ? (string)$data['reason'] : null);
        if (!$request) return ApiResponse::error('Deletion request not found or rejection is not permitted', 403);
        if (($request['status'] ?? '') !== 'rejected') return ApiResponse::error('Deletion request is no longer pending', 409);
        return ApiResponse::success($request, 'Deletion request rejected');
    }

    private function onboardingState(int $schoolId, string $role): array
    {
        $db = getDB();
        $config = SchoolGovernanceStore::config($schoolId);
        $schoolQuery = $db->prepare('SELECT name,email,phone,address,city,province FROM schools WHERE id=?');
        $schoolQuery->execute([$schoolId]);
        $school = $schoolQuery->fetch(PDO::FETCH_ASSOC) ?: [];
        $profileComplete = true;
        foreach (['name', 'email', 'phone', 'address', 'city', 'province'] as $field) {
            if (trim((string)($school[$field] ?? '')) === '') $profileComplete = false;
        }
        $approverAvailable = $config['policy_revision'] && $this->roleExists($schoolId,$config['deletion_approver_role']);
        $items = [
            ['id' => 'school_profile', 'label' => 'Complete the school profile', 'complete' => $profileComplete, 'href' => '/dashboard/settings?tab=school'],
            ['id' => 'deletion_officer', 'label' => 'Choose the final deletion approver', 'complete' => $approverAvailable, 'href' => '/dashboard/settings?tab=approvals'],
            ['id' => 'permissions', 'label' => 'Review role permissions', 'complete' => !empty($config['permissions_reviewed_at']), 'href' => '/dashboard/settings?tab=approvals'],
            ['id' => 'teacher', 'label' => 'Add at least one teacher', 'complete' => $this->count($schoolId, 'teachers') > 0, 'href' => '/dashboard/teachers'],
            ['id' => 'class', 'label' => 'Create at least one class', 'complete' => $this->count($schoolId, 'classes') > 0, 'href' => '/dashboard/classes'],
            ['id' => 'learner', 'label' => 'Enroll at least one learner', 'complete' => $this->count($schoolId, 'students') > 0, 'href' => '/dashboard/students'],
            ['id' => 'subject', 'label' => 'Create at least one subject', 'complete' => $this->count($schoolId, 'subjects') > 0, 'href' => '/dashboard/subjects'],
            ['id' => 'timetable', 'label' => 'Publish the first timetable entry', 'complete' => $this->count($schoolId, 'timetables') > 0, 'href' => '/dashboard/timetable'],
        ];
        $done = count(array_filter($items, static fn($item) => $item['complete']));
        return [
            'complete' => $done === count($items),
            'completed_count' => $done,
            'required_count' => count($items),
            'items' => $items,
            'config' => $config,
            'can_edit' => $role === 'owner',
        ];
    }

    private function count(int $schoolId, string $table): int
    {
        if (!in_array($table, ['teachers', 'classes', 'students', 'subjects', 'timetables'], true)) return 0;
        $query = getDB()->prepare("SELECT COUNT(*) FROM `{$table}` WHERE school_id=?");
        $query->execute([$schoolId]);
        return (int)$query->fetchColumn();
    }

    private function roleExists(int $schoolId, string $role): bool
    {
        $query = getDB()->prepare("SELECT COUNT(*) FROM users u WHERE u.status='active' AND (
            (u.school_id=? AND EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.role_name=?))
            OR (u.school_id<>? AND EXISTS(SELECT 1 FROM user_school_access m WHERE m.user_id=u.id AND m.school_id=?
              AND m.role_in_school=? AND (?='owner' OR m.access_level IN ('edit','full')) AND (m.access_expires_at IS NULL OR m.access_expires_at>NOW())))
        )");
        $query->execute([$schoolId,$role,$schoolId,$schoolId,$role,$role]);
        return (int)$query->fetchColumn() > 0;
    }
}
