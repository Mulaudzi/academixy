<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli')exit(1);
putenv('APP_ENV=local');
require dirname(__DIR__,2).'/api/services/IntegrationCipher.php';
require dirname(__DIR__,2).'/api/services/InvoicesIntegrationClient.php';

$key=str_repeat('ab',32);$cipher=new IntegrationCipher($key);$secret='inv_token_'.str_repeat('A',43);
$protected=$cipher->encrypt($secret,'synthetic-purpose');
$roundTrip=$cipher->decrypt($protected,'synthetic-purpose');
$tamperRejected=false;
try{$cipher->decrypt(substr($protected,0,-1).($protected[-1]==='A'?'B':'A'),'synthetic-purpose');}catch(Throwable){$tamperRejected=true;}

$requests=[];$connection='22222222-2222-4222-8222-222222222222';$subject='11111111-1111-4111-8111-111111111111';$requestId='33333333-3333-4333-8333-333333333333';
$transport=function(string$method,string$url,array$headers,?string$body)use(&$requests,$secret,$connection,$subject,$requestId):array{
    $requests[]=['method'=>$method,'url'=>$url,'headers'=>$headers,'body'=>$body===null?null:json_decode($body,true,512,JSON_THROW_ON_ERROR)];
    $path=parse_url($url,PHP_URL_PATH);
    $payload=match($path){
        '/api/external/v1/authorization-requests'=>['request_id'=>$requestId,'authorization_url'=>'https://invoices.example.test/consent/'.$requestId,'expires_in'=>600],
        '/api/external/v1/token'=>['access_token'=>$secret,'token_type'=>'Bearer','expires_in'=>300,'scope'=>'invoices.profile.read invoices.documents.read'],
        '/api/external/v1/profile'=>['connection_id'=>$connection,'identity'=>['iss'=>'https://auth.ieosuia.test','account_type'=>'customer','sub'=>$subject],'external_organization'=>'school_AUTHRBAC24001','company'=>['reference'=>'COMPANY-PUBLIC-001','name'=>'Synthetic Invoices Company','currency'=>'ZAR'],'expires_epoch'=>time()+300],
        '/api/external/v1/documents'=>['data'=>[['id'=>'44444444-4444-4444-8444-444444444444','invoice_number'=>'INV-TEST-001','document_type'=>'invoice','date'=>'2026-11-24','due_date'=>null,'status'=>'draft','currency'=>'ZAR','total'=>'1234.50']],'limit'=>50,'next_cursor'=>'opaque.next.cursor'],
        '/api/external/v1/introspect'=>['active'=>true,'connection_id'=>$connection,'external_organization'=>'school_AUTHRBAC24001','expires_epoch'=>time()+300,'scope'=>'invoices.profile.read invoices.documents.read'],
        '/api/external/v1/revoke'=>['revoked'=>true],default=>['error'=>'not_found']};
    return['status'=>$path==='/not-found'?404:200,'body'=>json_encode($payload,JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES)];
};
$client=new InvoicesIntegrationClient('https://invoices.example.test/api','academixy-synthetic','synthetic-secret',$transport);
$started=$client->start([
    'redirect_uri'=>'http://127.0.0.1:8088/api/integrations/invoices/callback',
    'state'=>str_repeat('S',43),'code_challenge'=>str_repeat('C',43),
    'scopes'=>['invoices.profile.read','invoices.documents.read'],
    'external_organization'=>'school_AUTHRBAC24001',
],'SyntheticIdemKey0001');
$tokens=$client->exchange(['grant_type'=>'authorization_code','code'=>'inv_code_'.str_repeat('K',43),'code_verifier'=>str_repeat('V',64),'redirect_uri'=>'http://127.0.0.1:8088/api/integrations/invoices/callback']);
$profile=$client->profile($tokens['access_token']);
$documents=$client->documents($tokens['access_token'],'opaque.cursor',50);
$proof=$client->introspect($tokens['access_token']);
$revoked=$client->revoke($tokens['access_token']);

echo json_encode([
    'cipher_round_trip'=>$roundTrip===$secret,
    'cipher_tamper_rejected'=>$tamperRejected,
    'started'=>$started,'tokens'=>$tokens,'profile'=>$profile,'documents'=>$documents,'proof'=>$proof,'revoked'=>$revoked,'requests'=>$requests,
],JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES);
