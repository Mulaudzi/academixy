<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli' || count($argv) !== 2) exit(2);
$root=dirname(__DIR__,2);
$config=json_decode((string)file_get_contents($argv[1]),true,512,JSON_THROW_ON_ERROR);
putenv('APP_ENV=local');
putenv('ACADEMIXY_CHECKPOINT=isolated-synthetic-v1');
$db=new PDO("mysql:host=127.0.0.1;port={$config['port']};dbname={$config['database']};charset=utf8mb4",'root',$config['password'],[
    PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES=>false,
]);
require $root.'/api/database/CanonicalMigrator.php';
CanonicalMigrator::apply($db);

$fixturePassword=bin2hex(random_bytes(20)).'aA1!';
$db->exec("INSERT INTO schools(name,code,school_code,status,subscription_tier) VALUES('Synthetic HTTP Race School','IHR24','INVHTTP24001A','active','essential')");
$school=(int)$db->lastInsertId();
$role=(int)$db->query("SELECT id FROM roles WHERE role_name='admin'")->fetchColumn();
$insert=$db->prepare("INSERT INTO users(email,password,first_name,last_name,school_id,status,email_verified_at,user_code,session_version,identity_issuer,identity_subject) VALUES('invoice-http-race@example.invalid',?,'HTTP','Race',?,'active',NOW(),'INVHTTPUSR001',1,'https://auth.ieosuia.test','11111111-1111-4111-8111-111111111111')");
$insert->execute([password_hash($fixturePassword,PASSWORD_ARGON2ID),$school]);
$user=(int)$db->lastInsertId();
$db->prepare("INSERT INTO user_roles(user_id,role_id,user_role_code) VALUES(?,?,'INVHTTPROLE01')")->execute([$user,$role]);

echo json_encode([
    'email'=>'invoice-http-race@example.invalid',
    'password'=>$fixturePassword,
    'school_id'=>$school,
    'user_id'=>$user,
],JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES);
