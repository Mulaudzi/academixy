<?php
declare(strict_types=1);

if (PHP_SAPI!=='cli') exit(1);
require_once __DIR__.'/../../api/services/SchoolBillingPreparation.php';

final class SetupResponses implements SchoolBillingPreparationService
{
    public array $override=[];
    public function request(array $school,string $idempotencyKey):array
    {
        return $this->override+[
            'request_id'=>str_repeat('b',32),'workspace_key'=>'school_'.$school['school_code'],
            'state'=>'pending_consent','credential_kind'=>'school_preparation_only','billing_model'=>'undecided',
            'setup_consent_recorded'=>false,'expires_at'=>time()+60,
            'operations'=>array_fill_keys(['send','schedule','purchase','wallet_mutation','credential_issue','deploy'],false),
        ];
    }
    public function read(array $school,string $request):array { return $this->request($school,$request); }
}

function checkBilling(bool $condition,string $label):void
{
    if (!$condition) throw new RuntimeException($label);
    echo "PASS ",$label,PHP_EOL;
}
function refusedBilling(callable $call,string $label):void
{
    try { $call(); }
    catch (DomainException $e) {
        checkBilling(in_array($e->getCode(),[403,422,503],true),$label);
        return;
    }
    throw new RuntimeException('Unexpected setup response for '.$label);
}

$buyer=['owner'=>true,'source_id'=>'200','school'=>'school_HighSchool001','subject'=>'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'];
$reference=str_repeat('b',32);
$start=fn()=>SchoolBillingPreparation::prepare($buyer,str_repeat('c',32));
$read=fn()=>SchoolBillingPreparation::status($buyer,$reference);
refusedBilling($start,'no bridge means no setup');
$provider=new SetupResponses();
SchoolBillingPreparation::register($provider);
checkBilling($start()['state']==='pending_consent','preparation is pending');
checkBilling(array_keys($read())===['state','request','expires'],'status only returns the allowed fields');
refusedBilling(fn()=>SchoolBillingPreparation::status(['owner'=>false]+$buyer,$reference),'only school owners can check preparation');
refusedBilling(fn()=>SchoolBillingPreparation::status($buyer,str_repeat('f',32)),'wrong setup reference');
refusedBilling(fn()=>SchoolBillingPreparation::prepare($buyer,'bad id'),'invalid retry key');
foreach ([
    'wrong workspace'=>['workspace_key'=>'school_OldAcademy001'],
    'wrong credential'=>['credential_kind'=>'school_billing_preparation_only'],
    'unknown state'=>['state'=>'ready'],
    'invented pricing'=>['billing_model'=>'shared'],
    'invalid pending expiry'=>['expires_at'=>time()-1],
    'inconsistent expiry'=>['state'=>'expired'],
    'consent flag mismatch'=>['setup_consent_recorded'=>true],
    'premature setup consent'=>['state'=>'consented_pending_decisions'],
    'missing restrictions'=>['operations'=>['purchase'=>false]],
    'numeric truth'=>['setup_consent_recorded'=>0],
] as $label=>$override) {
    $provider->override=$override;
    refusedBilling($read,$label);
}
$provider->override=[];
$flags=$provider->read(['school_code'=>'HighSchool001'],$reference)['operations'];
foreach (array_keys($flags) as $operation) {
    $provider->override=['operations'=>[$operation=>true]+$flags];
    refusedBilling($read,'cannot grant '.$operation.' during preparation');
}
foreach (['revoked','authorization_stale','declined','expired'] as $state) {
    $provider->override=['state'=>$state,'expires_at'=>time()-1];
    checkBilling($read()['state']===$state,'show '.$state.' on the original request');
    refusedBilling($start,'cannot start in state '.$state);
}
$provider->override=['state'=>'consented_pending_decisions','setup_consent_recorded'=>true];
checkBilling($read()['state']==='consented_pending_decisions','separate verified consent still cannot activate a wallet');
