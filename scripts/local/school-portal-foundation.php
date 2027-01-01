<?php
declare(strict_types=1);
/** Runs inside the disposable test API only. Real Portal domain logic, synthetic identities and consent. */
if (PHP_SAPI!=='cli-server' || getenv('APP_ENV')!=='local' || getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1'
    || getenv('DB_NAME')!=='academixy_local_learning' || getenv('DB_HOST')!=='127.0.0.1'
    || getenv('MAIL_TRANSPORT')!=='disabled' || getenv('MESSAGING_MODULE_ENABLED')!=='false'
    || ($_SERVER['REMOTE_ADDR']??'')!=='127.0.0.1') exit(1);

require_once __DIR__.'/portal/SmsSchoolWorkspaceSchema.php';
require_once __DIR__.'/portal/SmsSchoolWorkspaceService.php';
require_once __DIR__.'/portal/SmsSchoolBillingSchema.php';
require_once __DIR__.'/portal/SmsSchoolBillingPreparation.php';

final class SyntheticSchoolRoleProof implements SmsSchoolRoleAuthority
{
    public function inspect(SmsSchoolIdentity $school,string $subject,string $operation,int $now):SmsSchoolRoleSnapshot
    {
        $check=getDB()->prepare("SELECT u.id,u.session_version FROM users u JOIN schools s ON s.id=?
            WHERE BINARY u.identity_subject=? AND BINARY u.identity_issuer='https://auth.fixture.test'
            AND u.email_verified_at IS NOT NULL AND u.status='active' AND BINARY s.school_code=? AND s.status='active'");
        $check->execute([$school->schoolId,$subject,$school->schoolCode]);
        $member=$check->fetch(PDO::FETCH_ASSOC);
        if (!$member || $school->schoolCode!=='cdb8e45382e08') throw new DomainException('Unknown fixture identity.',403);
        $uid=(int)$member['id'];
        $sid=(int)$school->schoolId;
        $access=AuthMiddleware::schoolAuthority($uid,$sid,false,true);
        if (!$access || $access['role']!=='owner' || $access['access_level']==='view') throw new DomainException('No owner proof.',403);
        return new SmsSchoolRoleSnapshot($school,$subject,$access['role'],1+AuthMiddleware::schoolGeneration($uid,$sid),1,true,true,true,$now,$now+45);
    }
}

final class SyntheticPayerProof implements SmsSchoolBillingAuthority
{
    public function inspect(SmsSchoolIdentity $school,string $subject,int $now):SmsSchoolBillingEvidence
    {
        $role=(new SyntheticSchoolRoleProof())->inspect($school,$subject,'billing',$now);
        return new SmsSchoolBillingEvidence($role,true,true);
    }
}

final class SyntheticPayerConsent implements SmsSchoolBillingConsentAuthority
{
    public function receipt(SmsSchoolIdentity $school,string $subject,string $fingerprint,string $policy,int $now):string
    {
        if ($policy!==SmsSchoolBillingPreparation::POLICY || !preg_match('/^[a-f0-9]{64}$/D',$fingerprint)) throw new LogicException('Bad synthetic consent');
        return 'test-'.substr($fingerprint,0,28);
    }
}

final class IsolatedPortalPreparation implements SchoolBillingPreparationService
{
    public function read(array $school,string $request):array
    {
        $db=new PDO('sqlite:'.dirname(__DIR__,3).'/school-preparation.sqlite');
        $identity=new SmsSchoolIdentity($school['school_id'],$school['school_code']);
        // Only an actor-bound read is available to Academixy.
        $ctx=new SmsSchoolPreparationContext('fixture-academixy',SmsSchoolPreparationContext::KIND,['school:read']);
        return (new SmsSchoolWorkspaceService($db,new SyntheticSchoolRoleProof()))->read($ctx,$identity,$school['actor_subject'],$request);
    }

    public function request(array $school,string $idempotencyKey):array
    {
        $db=new PDO('sqlite:'.dirname(__DIR__,3).'/school-preparation.sqlite');
        SmsSchoolWorkspaceSchema::install($db);
        SmsSchoolBillingSchema::install($db);
        $ctx=new SmsSchoolPreparationContext('fixture-academixy',SmsSchoolPreparationContext::KIND,['school:prepare','school:read']);
        $svc=new SmsSchoolWorkspaceService($db,new SyntheticSchoolRoleProof());
        $request=$svc->request($ctx,$school,$idempotencyKey);
        $identity=new SmsSchoolIdentity($school['school_id'],$school['school_code']);
        $subject=$school['actor_subject'];
        $actual=$svc->read($ctx,$identity,$subject,$request['request_id']);
        if ($actual!==$request || $actual['state']!=='pending_consent') throw new LogicException('Unexpected school setup status');
        return $actual;
    }
}

final class SyntheticSetupApproval implements SmsSchoolConsentAuthority
{
    public function confirm(SmsSchoolIdentity $school,string $subject,string $requestId,string $requestFingerprint,string $policyVersion,bool $accepted,int $now):void
    {
        if ($school->schoolCode!=='cdb8e45382e08' || !preg_match('/^[a-f0-9]{32}$/D',$requestId)
            || !preg_match('/^[a-f0-9]{64}$/D',$requestFingerprint) || $policyVersion!=='fixture-setup-policy' || !$accepted) {
            throw new LogicException('Incorrect synthetic setup approval');
        }
    }
}

/** A separate test-only Portal-side action. An Academixy request must not imply payer consent. */
function verifyPortalPreparation():array
{
    $path=dirname(__DIR__,3).'/school-preparation.sqlite';
    if (!is_file($path)) throw new LogicException('Request setup first.');
    $db=new PDO('sqlite:'.$path);
    $data=$db->query('SELECT w.source_school_id,w.school_code,r.actor_subject,r.id AS request_id,r.fingerprint FROM school_sms_workspaces w JOIN school_sms_requests r ON r.workspace_id=w.id')->fetch(PDO::FETCH_ASSOC);
    $ctx=new SmsSchoolBillingPreparationContext('test-portal',SmsSchoolBillingPreparationContext::KIND,[SmsSchoolBillingPreparationContext::SCOPE]);
    $school=new SmsSchoolIdentity($data['source_school_id'],$data['school_code']);
    $args=[$ctx,$school,$data['actor_subject'],'test-only-billing-001'];
    $workspace=new SmsSchoolWorkspaceService($db,new SyntheticSchoolRoleProof(),null,new SyntheticSetupApproval());
    $context=new SmsSchoolPreparationContext('fixture-academixy',SmsSchoolPreparationContext::KIND,['school:consent']);
    $updated=$workspace->recordSetupConsent($context,$school,$data['actor_subject'],$data['request_id'],[
        'policy_version'=>'fixture-setup-policy','request_fingerprint'=>$data['fingerprint'],'accepted'=>true]);
    if ($updated['state']!=='consented_pending_decisions' || !$updated['setup_consent_recorded']) throw new LogicException('Missing synthetic setup consent');
    $proof=new SyntheticPayerProof();
    try {
        // A replay of the consented request can retrieve its original receipt. A distinct
        // request must still be denied when no new approval is supplied.
        (new SmsSchoolBillingPreparation($db,true,$proof))->prepare($ctx,$school,$data['actor_subject'],'test-no-consent-002');
        throw new LogicException('Missing separate payer approval was accepted');
    } catch (SmsSchoolWorkspaceException $e) {
        if ($e->errorCode!=='BILLING_CONSENT_UNAVAILABLE') throw $e;
    }
    $svc=new SmsSchoolBillingPreparation($db,true,$proof,new SyntheticPayerConsent());
    $prepared=$svc->prepare(...$args);
    if ((int)$db->query('SELECT COUNT(*) FROM school_sms_billing_requests')->fetchColumn()!==1
        || (int)$db->query('SELECT COUNT(*) FROM school_sms_requests')->fetchColumn()!==1
        || $prepared!==$svc->prepare(...$args) || $prepared['wallet_exists']!==false || array_filter($prepared['operations']))
        throw new LogicException('Unexpected duplicate or operational result.');
    return ['state'=>$prepared['state'],'wallet_exists'=>$prepared['wallet_exists'],'operations'=>$prepared['operations']];
}
SchoolBillingPreparation::register(new IsolatedPortalPreparation());
