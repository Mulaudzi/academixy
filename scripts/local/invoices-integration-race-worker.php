<?php
declare(strict_types=1);
if(PHP_SAPI!=='cli'||count($argv)!==4)exit(2);
$config=json_decode(file_get_contents($argv[1]),true,512,JSON_THROW_ON_ERROR);$mode=$argv[2];$gate=$argv[3];
$db=new PDO("mysql:host={$config['host']};port={$config['port']};dbname={$config['database']};charset=utf8mb4",'root',$config['password'],[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
$school=(int)$db->query("SELECT id FROM schools WHERE school_code='INVCONN24001A'")->fetchColumn();$user=(int)$db->query("SELECT id FROM users WHERE user_code='INVCONNUSR001'")->fetchColumn();
$wait=function(string$file):void{$end=microtime(true)+8;while(!is_file($file)){if(microtime(true)>$end)throw new RuntimeException('Race gate timed out');usleep(10000);}};
if($mode==='revoke'){
    $db->beginTransaction();$q=$db->prepare("SELECT id FROM invoice_integration_pending WHERE school_id=? AND status IN ('PENDING','PROCESSING') FOR UPDATE");$q->execute([$school]);$q->fetchAll();
    file_put_contents($gate.'/revoke-locked','1',LOCK_EX);$wait($gate.'/release-revoke');
    $db->prepare("UPDATE invoice_integration_pending SET status='FAILED',state_ciphertext=NULL,verifier_ciphertext=NULL,terminal_at=NOW() WHERE school_id=? AND status IN ('PENDING','PROCESSING')")->execute([$school]);
    $q=$db->prepare('SELECT id FROM invoice_integrations WHERE school_id=? FOR UPDATE');$q->execute([$school]);$connection=$q->fetchColumn();if($connection)$db->prepare("UPDATE invoice_integrations SET status='REVOKED',access_token_ciphertext=NULL WHERE id=?")->execute([$connection]);$db->commit();echo'REVOKED';exit;
}
if($mode==='callback'){
    file_put_contents($gate.'/callback-started','1',LOCK_EX);$db->beginTransaction();$q=$db->prepare("SELECT status FROM invoice_integration_pending WHERE school_id=? ORDER BY id DESC LIMIT 1 FOR UPDATE");$q->execute([$school]);$status=$q->fetchColumn();
    if($status==='PROCESSING'){$db->prepare("INSERT INTO invoice_integrations(connection_code,school_id,connected_by,provider_connection_id,external_organization,identity_issuer,identity_account_type,identity_subject,company_reference,company_name,company_currency,scopes_json,access_token_hash,access_token_ciphertext,token_expires_at,status)VALUES('RACECONN00001',?,?,'66666666-6666-4666-8666-666666666666','school_INVCONN24001A','https://auth.ieosuia.test','customer','11111111-1111-4111-8111-111111111111','RACE-COMPANY','Race Company','ZAR','[]',?,NULL,DATE_ADD(NOW(),INTERVAL 5 MINUTE),'ACTIVE')")->execute([$school,$user,hash('sha256','race')]);$out='PERSISTED';}else$out='DENIED';$db->commit();echo$out;exit;
}
if($mode==='documents'){
    $q=$db->prepare("SELECT id,provider_connection_id,access_token_hash FROM invoice_integrations WHERE school_id=? AND status='ACTIVE'");$q->execute([$school]);$captured=$q->fetch();if(!$captured)throw new RuntimeException('Active fixture connection missing');
    file_put_contents($gate.'/documents-captured','1',LOCK_EX);$wait($gate.'/release-documents');
    $db->beginTransaction();$role=$db->prepare("SELECT ur.user_id FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? AND r.role_name IN ('admin','master','owner') LIMIT 1 FOR UPDATE");$role->execute([$user]);
    $current=$db->prepare("SELECT 1 FROM invoice_integrations WHERE id=? AND provider_connection_id=? AND access_token_hash=? AND status='ACTIVE' FOR UPDATE");$current->execute([$captured['id'],$captured['provider_connection_id'],$captured['access_token_hash']]);
    $allowed=(bool)$role->fetchColumn()&&(bool)$current->fetchColumn();$db->commit();if($allowed)file_put_contents($gate.'/documents-published','1',LOCK_EX);echo$allowed?'PUBLISHED':'DENIED';exit;
}
exit(3);
