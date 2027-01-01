<?php
declare(strict_types=1);

require_once __DIR__.'/../middleware/AuthMiddleware.php';

final class SchoolGovernance
{
    public const ACTIONS = [
        'attendance.delete' => 'Delete an attendance record',
        'roles.archive' => 'Archive a custom school role',
    ];
    public const LEVEL = ['student'=>1, 'parent'=>1, 'driver'=>1, 'staff'=>2, 'teacher'=>2,
        'admin'=>3, 'master'=>4, 'owner'=>5];

    public function __construct(private PDO $db) {}

    public function schoolLock(int $school): void
    {
        $stmt = $this->db->prepare("SELECT id FROM schools WHERE id=? AND status='active' FOR UPDATE");
        $stmt->execute([$school]);
        if (!$stmt->fetchColumn()) throw new DomainException('Select an active school.', 403);
    }

    public function rule(int $school, string $action): ?array
    {
        $stmt = $this->db->prepare('SELECT minimum_role,revision FROM school_governance_rules WHERE school_id=? AND action_key=? FOR UPDATE');
        $stmt->execute([$school,$action]);
        return $stmt->fetch(PDO::FETCH_ASSOC) ?: null;
    }

    public function isDelegate(int $school, int $user): bool
    {
        $stmt = $this->db->prepare('SELECT 1 FROM school_governance_delegates WHERE school_id=? AND user_id=?');
        $stmt->execute([$school,$user]);
        return (bool)$stmt->fetchColumn();
    }

    public static function actor(array $session): array
    {
        if (isset($session['school_role_test']) || !empty($session['impersonated_by'])) {
            throw new DomainException('Use your own school account to manage approvals.', 403);
        }
        $user = (int)($session['user_id'] ?? 0);
        $school = (int)($session['school_id'] ?? 0);
        $current = $school && $user ? AuthMiddleware::actorSchoolAuthority($session) : null;
        if (!$current || $current['role'] !== ($session['role'] ?? '') || $current['access_level']==='view'
            || !isset(self::LEVEL[$current['role']])) {
            throw new DomainException('Current school membership is required.', 403);
        }
        return $session;
    }

    public static function canApprove(string $approver, string $requester, string $required): bool
    {
        return isset(self::LEVEL[$approver],self::LEVEL[$requester],self::LEVEL[$required])
            && self::LEVEL[$approver] > self::LEVEL[$requester] && self::LEVEL[$approver] >= self::LEVEL[$required];
    }

    /** Called in the same transaction as the protected change. A pending request commits without modifying the target. */
    public function authorize(array $session, string $action, int $targetId, array $target): bool
    {
        // No approval is required for an ordinary school action until a school configures a rule.
        $school = (int)$session['school_id'];
        $user = (int)$session['user_id'];
        $this->schoolLock($school);
        $rule = $this->rule($school,$action);
        if (!$rule || $rule['minimum_role'] === null) return true;
        $session = self::actor(AuthMiddleware::governanceActor($session,true));
        if ($session['role'] === 'owner') {
            $this->db->prepare("UPDATE school_approval_requests SET status='expired'
                WHERE school_id=? AND action_key=? AND target_id=? AND status IN ('pending','approved')")
                ->execute([$school,$action,$targetId]);
            return true;
        }
        $digest = hash('sha256',json_encode($target,JSON_THROW_ON_ERROR));
        $find = $this->db->prepare("SELECT * FROM school_approval_requests
            WHERE school_id=? AND requester_id=? AND action_key=? AND target_id=? AND target_digest=?
            AND requester_role=? AND rule_revision=? AND expires_at>UTC_TIMESTAMP()
            AND status IN ('pending','approved') ORDER BY requested_at DESC,request_code DESC LIMIT 1 FOR UPDATE");
        $find->execute([$school,$user,$action,$targetId,$digest,$session['role'],$rule['revision']]);
        $request = $find->fetch(PDO::FETCH_ASSOC);
        if ($request && $request['status']==='approved') {
            $current = AuthMiddleware::schoolAuthority((int)$request['decided_by'],$school,true);
            $version = $this->db->prepare('SELECT session_version FROM users WHERE id=? FOR UPDATE');
            $version->execute([$request['decided_by']]);
            if ($current && $current['access_level']!=='view' && (int)$request['decided_by']!==$user
                && (int)$version->fetchColumn()===(int)$request['decided_session_version']
                && self::canApprove($current['role'],$session['role'],$rule['minimum_role'])) {
                $this->db->prepare("UPDATE school_approval_requests SET status='used',consumed_at=UTC_TIMESTAMP() WHERE request_code=?")
                    ->execute([$request['request_code']]);
                return true;
            }
            $this->db->prepare("UPDATE school_approval_requests SET status='expired' WHERE request_code=?")
                ->execute([$request['request_code']]);
            $request = null;
        }
        if (!$request) {
            $label = $action==='roles.archive' ? (string)$target['name']
                : 'Attendance #'.$targetId.' · '.$target['date'].' · '.$target['status'];
            $this->db->prepare("INSERT INTO school_approval_requests
                (request_code,school_id,action_key,target_id,target_label,target_digest,requester_id,requester_role,rule_revision,requested_at,expires_at)
                VALUES (?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(),DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY))")
                ->execute([bin2hex(random_bytes(16)),$school,$action,$targetId,$label,$digest,$user,$session['role'],$rule['revision']]);
        }
        return false;
    }
}
