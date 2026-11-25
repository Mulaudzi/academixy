<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli' || ($argv[1] ?? '') === '') throw new RuntimeException('Fixture configuration required');
$config = json_decode(file_get_contents($argv[1]), true, 512, JSON_THROW_ON_ERROR);
putenv('APP_ENV=local'); putenv('ACADEMIXY_CHECKPOINT=isolated-synthetic-v1');
$root = dirname(__DIR__, 2);
$db = new PDO(
    sprintf('mysql:host=127.0.0.1;port=%d;dbname=%s;charset=utf8mb4', $config['port'], $config['database']),
    'root', $config['password'],
    [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]
);
require_once $root . '/api/database/CanonicalMigrator.php';
require_once $root . '/api/database/HostedCanonicalUpgrade.php';
require_once $root . '/api/services/CentralIdentityLinkService.php';

$manifest = CanonicalMigrator::manifest();
$prefix = $manifest; $prefix['migrations'] = array_slice($manifest['migrations'], 0, 12);
$initial = CanonicalMigrator::apply($db, $prefix);
$db->exec("INSERT INTO schools(name,code,email,subscription_tier,school_code,registration_number) VALUES('Synthetic Upgrade School','UPGRADE001','upgrade@example.invalid','essential','A1B2C3D4E5F6G','REG-UPGRADE-001')");
$school = (int) $db->lastInsertId();
$password = password_hash('Synthetic42!Password', PASSWORD_DEFAULT);
$db->prepare("INSERT INTO users(email,password,first_name,last_name,school_id,status,email_verified_at,user_code) VALUES('owner@example.invalid',?,'Synthetic','Owner',?,'active',NOW(),'U1B2C3D4E5F6G')")->execute([$password,$school]);
$user = (int) $db->lastInsertId();
$db->prepare("INSERT INTO contacts(school_id,user_id,first_name,last_name,email,phone,contact_type,created_by) VALUES(?,?,'Legacy','Contact','contact@example.invalid','+27110000000','staff',?)")->execute([$school,$user,$user]);
$db->prepare("INSERT INTO message_templates(school_id,name,type,subject,content,created_by) VALUES(?,'Legacy template','email','Subject','Hello',?)")->execute([$school,$user]);

$receiptDirectory = $config['receipt_directory'];
$secret = $config['admission_secret'];
$payload = [
    'operation'=>HostedCanonicalUpgrade::OPERATION,
    'admission_id'=>$config['admission_id'],
    'issued_at'=>gmdate('c', time()-2),
    'not_before'=>gmdate('c', time()-2),
    'expires_at'=>gmdate('c', time()+300),
    'database_sha256'=>hash('sha256', $config['database']),
    'manifest_sha256'=>hash_file('sha256', $root . '/api/database/canonical-manifest.json'),
    'source_commit'=>'1ffdfb6391be154397f6f83f6fe2b4ce9b8cae44',
    'from_count'=>12,
    'through_version'=>'20261124_central_identity',
];
$sort = function(mixed $item) use (&$sort): mixed { if(!is_array($item))return $item;if(!array_is_list($item))ksort($item,SORT_STRING);foreach($item as $key=>$value)$item[$key]=$sort($value);return $item; };
$canonical = json_encode($sort($payload), JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
$signature = rtrim(strtr(base64_encode(hash_hmac('sha256',$canonical,$secret,true)), '+/', '-_'), '=');
$ledgerBefore=(int)$db->query('SELECT COUNT(*) FROM schema_migrations')->fetchColumn();
$inspection=HostedCanonicalUpgrade::inspectAdmission($db,['payload'=>$payload,'signature'=>$signature],$secret);
$inspectionPassed=$inspection['status']==='PREFLIGHT_PASSED_NO_WRITES'&&(int)$db->query('SELECT COUNT(*) FROM schema_migrations')->fetchColumn()===$ledgerBefore;
$result = HostedCanonicalUpgrade::execute($db, ['payload'=>$payload,'signature'=>$signature], $secret, $receiptDirectory);

$checks = [];
$check = function(string $name, bool $passed) use (&$checks): void { if(!$passed)throw new RuntimeException($name);$checks[]=$name; };
$check('read-only hosted upgrade preflight passes without changing the ledger',$inspectionPassed);
$check('exact eleven-version upgrade applied', count($result['migrations'])===11);
$check('upgrade reached central identity and stopped before school roles', (int)$db->query('SELECT COUNT(*) FROM schema_migrations')->fetchColumn()===23 && !(bool)$db->query("SELECT 1 FROM schema_migrations WHERE version='20261124_school_roles'")->fetchColumn());
$check('existing school preserved', (int)$db->query("SELECT COUNT(*) FROM schools WHERE registration_number='REG-UPGRADE-001'")->fetchColumn()===1);
$check('existing user preserved without identity takeover', (int)$db->query("SELECT COUNT(*) FROM users WHERE email='owner@example.invalid' AND identity_issuer IS NULL AND identity_subject IS NULL")->fetchColumn()===1);
$check('contact classified without changing legacy fields', (int)$db->query("SELECT COUNT(*) FROM contacts WHERE email='contact@example.invalid' AND source_type='manual' AND phone='+27110000000'")->fetchColumn()===1);
$check('message template received default category', (int)$db->query("SELECT COUNT(*) FROM message_templates WHERE name='Legacy template' AND category='General'")->fetchColumn()===1);
$check('central signup intent table created', (bool)$db->query("SELECT 1 FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='central_signup_intents'")->fetchColumn());
$check('durable private receipt written', is_file($receiptDirectory.'/'.$config['admission_id'].'.json'));
$backupPath=$receiptDirectory.'/'.$config['admission_id'].'.affected-tables.json';
$backup=is_file($backupPath)?json_decode(file_get_contents($backupPath),true,512,JSON_THROW_ON_ERROR):null;
$check('private affected-table rollback backup is readable',is_array($backup)&&count($backup['tables']??[])===6&&hash_file('sha256',$backupPath)===$result['private_backup']['sha256']);
$profile=['sub'=>'11111111-1111-4111-8111-111111111111','email'=>'owner@example.invalid','email_verified'=>true,'account_type'=>'customer','application'=>'academixy','name'=>'Synthetic Owner'];
$pending=['user_id'=>$user,'school_id'=>$school,'session_version'=>(int)$db->query('SELECT session_version FROM users WHERE id='.$user)->fetchColumn(),'email'=>'owner@example.invalid'];
$check('matching verified Central identity links to the existing user',CentralIdentityLinkService::link($db,$pending,$profile)===$user);
$check('same Central identity link is idempotent',CentralIdentityLinkService::link($db,$pending,$profile)===$user);
$mismatch=false;try{CentralIdentityLinkService::link($db,$pending,array_replace($profile,['email'=>'other@example.invalid']));}catch(DomainException $error){$mismatch=$error->getMessage()==='link_authority_changed';}
$check('email mismatch cannot take over an existing user',$mismatch);
$db->prepare("INSERT INTO users(email,password,first_name,last_name,school_id,status,email_verified_at,user_code) VALUES('second@example.invalid',?,'Second','Owner',?,'active',NOW(),'S1B2C3D4E5F6G')")->execute([$password,$school]);$second=(int)$db->lastInsertId();
$secondPending=['user_id'=>$second,'school_id'=>$school,'session_version'=>(int)$db->query('SELECT session_version FROM users WHERE id='.$second)->fetchColumn(),'email'=>'second@example.invalid'];
$claimed=false;try{CentralIdentityLinkService::link($db,$secondPending,array_replace($profile,['email'=>'second@example.invalid']));}catch(DomainException $error){$claimed=$error->getMessage()==='identity_conflict';}
$check('Central subject already linked to another user is refused',$claimed);
$db->prepare('UPDATE users SET session_version=session_version+1 WHERE id=?')->execute([$user]);
$stale=false;try{CentralIdentityLinkService::link($db,$pending,$profile);}catch(DomainException $error){$stale=$error->getMessage()==='link_authority_changed';}
$check('stale Academixy session cannot link identity',$stale);
try { HostedCanonicalUpgrade::execute($db, ['payload'=>$payload,'signature'=>$signature], $secret, $receiptDirectory); throw new RuntimeException('replay was accepted'); }
catch (RuntimeException $error) { $check('admission replay refused', str_contains($error->getMessage(),'already used') || str_contains($error->getMessage(),'exact admitted canonical prefix')); }

echo json_encode(['status'=>'PASS','checks'=>$checks,'initial_migrations'=>count($initial['migrations']),'upgrade'=>$result], JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR)."\n";
