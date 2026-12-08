<?php
declare(strict_types=1);

require __DIR__.'/../../api/platform/guymhan.php';
require $argv[1].'/apps/auth/src/AuthorizationRequest.php';

function verifyGuymhan(bool $result, string $scenario): void
{
    if (!$result) throw new RuntimeException($scenario);
}

$subject='11111111-1111-4111-8111-111111111111';
$profile=['sub'=>$subject,'account_type'=>'admin','application'=>'academixy','email_verified'=>true,
    'access_level'=>'admin','admin_assignment'=>'central-v1','is_master_admin'=>false];
$claims=['iss'=>AcademixyPlatformAuth::ISSUER,'aud'=>AcademixyPlatformAuth::CLIENT,'sub'=>$subject,'account_type'=>'admin',
    'application'=>'academixy','exp'=>time()+300,'access_level'=>'admin','nonce'=>'expected-nonce'];
$token=static fn(array $payload): string => 'header.'.rtrim(strtr(base64_encode(json_encode($payload,JSON_THROW_ON_ERROR)),'+/','-_'),'=').'.signature';
verifyGuymhan(AcademixyPlatformAuth::boundClaims($token($claims),$profile,'expected-nonce')!==null,'managed admin allowed');
$master=array_replace($profile,['is_master_admin'=>true,'access_level'=>'super_admin','admin_assignment'=>null]);
verifyGuymhan(AcademixyPlatformAuth::boundClaims($token(array_replace($claims,['access_level'=>'super_admin'])),$master)!==null,'master admin allowed');
foreach ([
    ['account_type'=>'customer','access_level'=>'admin'], ['application'=>'invoice'], ['email_verified'=>false],
    ['admin_assignment'=>null], ['access_level'=>'viewer'], ['sub'=>''],
] as $changes) {
    verifyGuymhan(!AcademixyPlatformAuth::profileAllowed(array_replace($profile,$changes)),'unqualified profile denied');
}
foreach ([
    ['aud'=>'academixy-web'], ['nonce'=>'other'], ['iss'=>'https://example.invalid'], ['exp'=>time()-1],
    ['account_type'=>'customer'], ['sub'=>'other'],
] as $changes) {
    verifyGuymhan(AcademixyPlatformAuth::boundClaims($token(array_replace($claims,$changes)),$profile,'expected-nonce')===null,'unbound token denied');
}
$db=new PDO('sqlite::memory:');
$db->exec("CREATE TABLE applications (id INT, status TEXT); INSERT INTO applications VALUES (1,'active');
    CREATE TABLE oauth_clients (application_id INT,client_id TEXT,status TEXT,redirect_uris_json TEXT)");
$db->prepare("INSERT INTO oauth_clients VALUES (1,?,'active',?)")->execute([AcademixyPlatformAuth::CLIENT,
    json_encode([AcademixyPlatformAuth::CALLBACK],JSON_THROW_ON_ERROR)]);
$url=AcademixyPlatformAuth::authorizeUrl(['state'=>str_repeat('s',32),'nonce'=>str_repeat('n',32),'verifier'=>str_repeat('v',43)]);
parse_str(parse_url($url,PHP_URL_QUERY),$query);
$admin=AuthorizationRequest::validate($db,$query);
verifyGuymhan(AuthorizationRequest::validateRestored($db,$admin)['account_type']==='admin','valid admin flow accepted');
foreach ([false,true] as $restored) {
    try {
        if ($restored) AuthorizationRequest::validateRestored($db,array_replace($admin,['account_type'=>'customer']));
        else AuthorizationRequest::validate($db,array_replace($query,['account_type'=>'customer']));
        throw new RuntimeException('customer realm accepted');
    } catch (InvalidArgumentException $error) {
        verifyGuymhan($error->getMessage()==='Administrator account type is required','customer realm refused');
    }
}
echo "17 Guymhan authority checks passed\n";
