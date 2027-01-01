<?php
declare(strict_types=1);

require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../services/SchoolGovernance.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../services/OwnerSetupPlan.php';

final class SchoolGovernanceController
{
    public function handle(string $action, array $input=[]): array
    {
        header('Cache-Control: no-store');
        $db = getDB();
        try {
            $actor = SchoolGovernance::actor(AuthMiddleware::governanceActor(AuthMiddleware::authenticate()));
            if ($action==='index') return ApiResponse::success($this->index($db,$actor));
            $secretHash = $action==='credential' ? $this->prepareCredential($db,$actor,$input) : null;
            $db->beginTransaction();
            $governance = new SchoolGovernance($db);
            $school = (int)$actor['school_id'];
            $governance->schoolLock($school);
            $current = AuthMiddleware::actorSchoolAuthority($actor,true);
            if (!$current || $current['role']!==$actor['role'] || $current['access_level']==='view') {
                throw new DomainException('School authority changed. Sign in again.',403);
            }
            $response = match ($action) {
                'complete' => $this->complete($db,$actor),
                'setup-area' => $this->setupArea($db,$actor,$input),
                'delegation' => $this->delegation($db,$actor,$input),
                'rule' => $this->saveRule($db,$governance,$actor,$input),
                'credential' => $this->saveCredential($db,$actor,$secretHash),
                'decision' => $this->decide($db,$governance,$actor,$input),
            };
            $db->commit();
            return $response;
        } catch (DomainException $error) {
            if ($db->inTransaction()) $db->rollBack();
            return ApiResponse::error($error->getMessage(),$error->getCode());
        } catch (Throwable $error) {
            if ($db->inTransaction()) $db->rollBack();
            throw $error;
        }
    }

    private function index(PDO $db,array $actor): array
    {
        $school = $actor['school_id'];
        $user = $actor['user_id'];
        $owner = $actor['role']==='owner';
        $delegated = (new SchoolGovernance($db))->isDelegate((int)$school,(int)$user);
        $read = $db->prepare('SELECT selected_areas,completed_areas,completed_at FROM school_governance_setup WHERE school_id=?');
        $read->execute([$school]);
        $setup = $read->fetch(PDO::FETCH_ASSOC) ?: [];
        try {
            $selectedAreas = OwnerSetupPlan::selected(OwnerSetupPlan::fromJson($setup['selected_areas']??null,OwnerSetupPlan::AREAS));
        } catch (DomainException) {
            $selectedAreas = OwnerSetupPlan::AREAS;
        }
        $completedAreas = OwnerSetupPlan::completed(OwnerSetupPlan::fromJson($setup['completed_areas']??null,[]),$selectedAreas);
        $completed = !empty($setup['completed_at']) && count($completedAreas)===count($selectedAreas);
        $read = $db->prepare('SELECT 1 FROM school_approval_credentials WHERE school_id=? AND user_id=?');
        $read->execute([$school,$user]);
        $credential = (bool)$read->fetchColumn();
        $rules = [];
        if ($owner || $delegated) {
            $read = $db->prepare('SELECT action_key,minimum_role FROM school_governance_rules WHERE school_id=? AND minimum_role IS NOT NULL');
            $read->execute([$school]);
            $rules = $read->fetchAll(PDO::FETCH_KEY_PAIR);
        }
        $read = $db->prepare("SELECT q.request_code,q.action_key,q.target_id,q.target_label,q.requester_id,q.requester_role,q.status,
            q.requested_at,q.decided_at,r.minimum_role
            FROM school_approval_requests q
            INNER JOIN school_governance_rules r ON r.school_id=q.school_id AND r.action_key=q.action_key AND r.revision=q.rule_revision
            WHERE q.school_id=? AND q.expires_at>UTC_TIMESTAMP() AND r.minimum_role IS NOT NULL
              AND (q.requester_id=? OR (q.status='pending' AND r.minimum_role IN ('admin','master','owner')
                   AND (CASE q.requester_role WHEN 'owner' THEN 5 WHEN 'master' THEN 4 WHEN 'admin' THEN 3
                     WHEN 'teacher' THEN 2 WHEN 'staff' THEN 2 ELSE 1 END) < ?
                   AND (CASE r.minimum_role WHEN 'owner' THEN 5 WHEN 'master' THEN 4 ELSE 3 END) <= ?))
            ORDER BY q.requested_at DESC LIMIT 100");
        $rank = SchoolGovernance::LEVEL[$actor['role']];
        $read->execute([$school,$user,$rank,$rank]);
        $requests = [];
        foreach ($read->fetchAll(PDO::FETCH_ASSOC) as $request) {
            $own = (int)$request['requester_id']===(int)$user;
            unset($request['requester_id']);
            $request['own'] = $own;
            $request['can_decide'] = !$own && $request['status']==='pending'
                && SchoolGovernance::canApprove($actor['role'],$request['requester_role'],$request['minimum_role']);
            $requests[] = $request;
        }
        $delegates = [];
        if ($owner) {
            $read = $db->prepare('SELECT u.user_code,u.first_name,u.last_name FROM school_governance_delegates d
                JOIN users u ON u.id=d.user_id WHERE d.school_id=? ORDER BY u.last_name,u.first_name');
            $read->execute([$school]);
            $delegates = $read->fetchAll(PDO::FETCH_ASSOC);
        }
        return ['owner'=>$owner,'completed'=>$completed,'setup_areas'=>$selectedAreas,'completed_setup_areas'=>$completedAreas,
            'has_approval_password'=>$credential,
            'can_configure'=>$owner||$delegated,'actions'=>SchoolGovernance::ACTIONS,'rules'=>$rules,
            'requests'=>$requests,'delegates'=>$delegates];
    }

    private function owner(array $actor): void
    {
        if ($actor['role']!=='owner') throw new DomainException('Only this school’s owner can do that.',403);
    }

    private function complete(PDO $db,array $actor): array
    {
        $this->owner($actor);
        $read=$db->prepare('SELECT selected_areas,completed_areas FROM school_governance_setup WHERE school_id=? FOR UPDATE');
        $read->execute([$actor['school_id']]);$setup=$read->fetch(PDO::FETCH_ASSOC);
        if(!$setup)throw new DomainException('Complete the setup checklist before finishing school setup.',422);
        $selected=OwnerSetupPlan::selected(OwnerSetupPlan::fromJson($setup['selected_areas'],OwnerSetupPlan::AREAS));
        $completed=OwnerSetupPlan::completed(OwnerSetupPlan::fromJson($setup['completed_areas'],[]),$selected);
        if(count($completed)!==count($selected))throw new DomainException('Complete every selected setup area before finishing school setup.',422);
        $db->prepare('UPDATE school_governance_setup SET completed_by=?,completed_at=UTC_TIMESTAMP() WHERE school_id=?')
            ->execute([$actor['user_id'],$actor['school_id']]);
        $db->prepare('UPDATE registration_metadata SET completed_setup=1 WHERE school_id=?')->execute([$actor['school_id']]);
        return ApiResponse::success(null,'School setup completed.');
    }

    private function setupArea(PDO $db,array $actor,array $input): array
    {
        $this->owner($actor);
        $area=$input['area']??null;$done=$input['completed']??null;
        if(!is_string($area)||!in_array($area,OwnerSetupPlan::AREAS,true)||!is_bool($done)){
            throw new DomainException('Choose an available setup area and completion state.',422);
        }
        $read=$db->prepare('SELECT selected_areas,completed_areas FROM school_governance_setup WHERE school_id=? FOR UPDATE');
        $read->execute([$actor['school_id']]);$setup=$read->fetch(PDO::FETCH_ASSOC);
        if(!$setup){
            $selected=OwnerSetupPlan::AREAS;$completed=[];
            $db->prepare('INSERT INTO school_governance_setup(school_id,selected_areas,completed_areas,completed_by,completed_at) VALUES(?,?,?,NULL,NULL)')
                ->execute([$actor['school_id'],json_encode($selected,JSON_THROW_ON_ERROR),json_encode([],JSON_THROW_ON_ERROR)]);
        }else{
            $selected=OwnerSetupPlan::selected(OwnerSetupPlan::fromJson($setup['selected_areas'],OwnerSetupPlan::AREAS));
            $completed=OwnerSetupPlan::completed(OwnerSetupPlan::fromJson($setup['completed_areas'],[]),$selected);
        }
        if(!in_array($area,$selected,true))throw new DomainException('That area is not part of this school’s setup plan.',422);
        if($done&&!in_array($area,$completed,true))$completed[]=$area;
        if(!$done)$completed=array_values(array_filter($completed,static fn(string $id):bool=>$id!==$area));
        $completed=OwnerSetupPlan::completed($completed,$selected);
        $db->prepare('UPDATE school_governance_setup SET completed_areas=?,completed_by=NULL,completed_at=NULL WHERE school_id=?')
            ->execute([json_encode($completed,JSON_THROW_ON_ERROR),$actor['school_id']]);
        $db->prepare('UPDATE registration_metadata SET completed_setup=0 WHERE school_id=?')->execute([$actor['school_id']]);
        return ApiResponse::success(['completed_setup_areas'=>$completed],$done?'Setup area completed.':'Setup area reopened.');
    }

    private function delegation(PDO $db,array $actor,array $input): array
    {
        $this->owner($actor);
        $code = $input['delegate_code'] ?? '';
        $enabled = $input['enabled'] ?? null;
        if (!is_string($code) || !preg_match('/\A[A-Za-z0-9]{13}\z/D',$code) || !is_bool($enabled)) {
            throw new DomainException('Enter a valid user code and delegation setting.',422);
        }
        $find = $db->prepare('SELECT id FROM users WHERE BINARY user_code=?');
        $find->execute([$code]);
        $target = (int)$find->fetchColumn();
        if (!$target || $target===(int)$actor['user_id']) throw new DomainException('School user not found.',404);
        if ($enabled) {
            $authority = AuthMiddleware::schoolAuthority($target,(int)$actor['school_id'],true);
            if (!$authority || $authority['access_level']==='view' || !in_array($authority['role'],['admin','master'],true)) {
                throw new DomainException('Select a current school administrator or master with write access.',422);
            }
            $db->prepare("INSERT INTO school_governance_delegates(school_id,user_id,granted_by,granted_at)
                VALUES (?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE granted_by=VALUES(granted_by),granted_at=VALUES(granted_at)")
                ->execute([$actor['school_id'],$target,$actor['user_id']]);
        } else {
            $db->prepare('DELETE FROM school_governance_delegates WHERE school_id=? AND user_id=?')
                ->execute([$actor['school_id'],$target]);
        }
        return ApiResponse::success(null,'Approval-rule delegation updated.');
    }

    private function saveRule(PDO $db,SchoolGovernance $governance,array $actor,array $input): array
    {
        $action = $input['action'] ?? null;
        $minimum = $input['minimum_role'] ?? null;
        if (!is_string($action) || !isset(SchoolGovernance::ACTIONS[$action]) || !array_key_exists('minimum_role',$input)
            || ($minimum!==null && !in_array($minimum,['admin','master','owner'],true))) {
            throw new DomainException('Choose an available decision and approver role.',422);
        }
        $existing = $governance->rule((int)$actor['school_id'],$action);
        if ($actor['role']!=='owner') {
            if (!in_array($actor['role'],['admin','master'],true)
                || !$governance->isDelegate((int)$actor['school_id'],(int)$actor['user_id']) || $minimum===null
                || SchoolGovernance::LEVEL[$minimum]<=SchoolGovernance::LEVEL[$actor['role']]
                || (!empty($existing['minimum_role']) && SchoolGovernance::LEVEL[$minimum]<SchoolGovernance::LEVEL[$existing['minimum_role']])) {
                throw new DomainException('The owner must delegate this ability. Delegates can only require approval above their own role and cannot weaken a rule.',403);
            }
        }
        if ($existing && $existing['minimum_role']===$minimum) return ApiResponse::success(null,'Approval rule saved.');
        $db->prepare("INSERT INTO school_governance_rules(school_id,action_key,minimum_role,changed_by,changed_at)
            VALUES (?,?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE minimum_role=VALUES(minimum_role),
            revision=revision+1,changed_by=VALUES(changed_by),changed_at=VALUES(changed_at)")
            ->execute([$actor['school_id'],$action,$minimum,$actor['user_id']]);
        return ApiResponse::success(null,'Approval rule saved.');
    }

    private function prepareCredential(PDO $db,array $actor,array $input): string
    {
        $proof = $actor['central_login'] ?? null;
        $read = $db->prepare('SELECT identity_issuer,identity_subject FROM users WHERE id=?');
        $read->execute([$actor['user_id']]);
        $identity = $read->fetch(PDO::FETCH_ASSOC);
        if (!is_array($proof) || !$identity || !is_int($proof['at']??null)
            || $proof['at']>time() || $proof['at']<=time()-300
            || !is_string($proof['issuer']??null) || $proof['issuer']==='' || $proof['issuer']!==$identity['identity_issuer']
            || !is_string($proof['sub']??null) || $proof['sub']==='' || $proof['sub']!==$identity['identity_subject']) {
            throw new DomainException('Sign in through IEOSUIA again before setting your approval password.',403);
        }
        $password = $input['password'] ?? null;
        if (!is_string($password) || strlen($password)<12 || strlen($password)>72 || preg_match('/[\x00-\x1f\x7f]/',$password)) {
            throw new DomainException('Use an approval password of 12 to 72 bytes with no control characters.',422);
        }
        return password_hash($password,PASSWORD_DEFAULT);
    }

    private function saveCredential(PDO $db,array $actor,string $hash): array
    {
        $db->prepare('INSERT INTO school_approval_credentials(school_id,user_id,password_hash) VALUES (?,?,?)
            ON DUPLICATE KEY UPDATE password_hash=VALUES(password_hash),failed_attempts=0,locked_until=NULL')
            ->execute([$actor['school_id'],$actor['user_id'],$hash]);
        $db->prepare("UPDATE school_approval_requests SET status='expired' WHERE school_id=? AND decided_by=? AND status='approved'")
            ->execute([$actor['school_id'],$actor['user_id']]);
        return ApiResponse::success(null,'Your approval password was saved.');
    }

    private function decide(PDO $db,SchoolGovernance $governance,array $actor,array $input): array
    {
        $code = $input['request_code'] ?? '';
        $decision = $input['decision'] ?? '';
        if (!is_string($code) || !preg_match('/\A[a-f0-9]{32}\z/D',$code) || !in_array($decision,['approved','declined'],true)) {
            throw new DomainException('Choose a valid request and decision.',422);
        }
        $find = $db->prepare("SELECT * FROM school_approval_requests WHERE school_id=? AND request_code=?
            AND status='pending' AND expires_at>UTC_TIMESTAMP() FOR UPDATE");
        $find->execute([$actor['school_id'],$code]);
        $request = $find->fetch(PDO::FETCH_ASSOC);
        if (!$request) throw new DomainException('Pending request not found.',404);
        $rule = $governance->rule((int)$actor['school_id'],$request['action_key']);
        $requester = AuthMiddleware::schoolAuthority((int)$request['requester_id'],(int)$actor['school_id'],true);
        if (!$rule || !$rule['minimum_role'] || (int)$rule['revision']!==(int)$request['rule_revision']
            || !$requester || $requester['access_level']==='view' || $requester['role']!==$request['requester_role']
            || (int)$actor['user_id']===(int)$request['requester_id']
            || !SchoolGovernance::canApprove($actor['role'],$request['requester_role'],$rule['minimum_role'])) {
            throw new DomainException('This request needs a current approver in a higher role.',403);
        }
        $read = $db->prepare("SELECT password_hash,failed_attempts,locked_until>UTC_TIMESTAMP() AS locked
            FROM school_approval_credentials WHERE school_id=? AND user_id=? FOR UPDATE");
        $read->execute([$actor['school_id'],$actor['user_id']]);
        $credential = $read->fetch(PDO::FETCH_ASSOC);
        if (!$credential) throw new DomainException('Set your personal approval password first.',403);
        if ($credential['locked']) throw new DomainException('Approval temporarily locked. Try again in 15 minutes.',429);
        $password = $input['password'] ?? '';
        $correct = is_string($password) && strlen($password)<=72 && password_verify($password,$credential['password_hash']);
        $failed = $correct ? 0 : ((int)$credential['failed_attempts'] % 5)+1;
        $db->prepare('UPDATE school_approval_credentials SET failed_attempts=?,
            locked_until=IF(?=5,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 15 MINUTE),NULL) WHERE school_id=? AND user_id=?')
            ->execute([$failed,$failed,$actor['school_id'],$actor['user_id']]);
        if (!$correct) return ApiResponse::error('Incorrect approval password.',403);
        $db->prepare("UPDATE school_approval_requests SET status=?,decided_by=?,decided_session_version=?,decided_at=UTC_TIMESTAMP(),
            expires_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 10 MINUTE) WHERE request_code=?")
            ->execute([$decision,$actor['user_id'],(int)$actor['session_version'],$code]);
        return ApiResponse::success(null,$decision==='approved'?'Approved. The requester can retry within 10 minutes.':'Request declined.');
    }
}
