<?php
declare(strict_types=1);

require __DIR__.'/../../api/services/SchoolAuthorityInspection.php';
require __DIR__.'/../../api/services/SchoolAuthorityConsent.php';
if (PHP_SAPI !== 'cli' || !preg_match('/\A[1-9][0-9]{3,4}\z/', (string) getenv('ACADEMIXY_AUTHORITY_TEST_PORT'))) {
    throw new RuntimeException('A disposable loopback fixture port is required.');
}
$db = new PDO('mysql:host=127.0.0.1;port='.getenv('ACADEMIXY_AUTHORITY_TEST_PORT').';dbname=academixy_authority_fixture',
    'root', getenv('MYSQL_PWD'), [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
if ($db->query('SELECT marker FROM fixture_sentinel')->fetchColumn() !== getenv('ACADEMIXY_AUTHORITY_TEST_MARKER')) {
    throw new RuntimeException('Disposable database ownership check failed.');
}
if (($argv[1] ?? '') === '--canonical') {
    require __DIR__.'/../../api/database/CanonicalMigrator.php';
    putenv('APP_ENV=local');
    putenv('ACADEMIXY_CHECKPOINT=isolated-synthetic-v1');
    $db->exec('USE academixy_local_schoolauthority');
    if (CanonicalMigrator::tables($db) !== []) throw new RuntimeException('Canonical fixture was not empty');
    $first = CanonicalMigrator::apply($db)['migrations'];
    $second = CanonicalMigrator::apply($db)['migrations'];
    $expected = count(CanonicalMigrator::manifest()['migrations']);
    if (count($first) !== $expected || count($second) !== $expected
        || array_column($first, 'status') !== array_fill(0, $expected, 'APPLIED')
        || array_column($second, 'status') !== array_fill(0, $expected, 'ALREADY_APPLIED')) {
        throw new RuntimeException('Canonical migration and replay did not match manifest');
    }
    $workflows = getenv('ACADEMIXY_TEST_SCHOOL_WORKFLOWS') === '1'
        ? require __DIR__.'/../messaging/school-workflows.test.php' : null;
    require __DIR__.'/../../api/database/HostedCanonicalUpgrade.php';
    $db->exec('USE academixy_local_qrupgrade');
    if (CanonicalMigrator::tables($db) !== []) throw new RuntimeException('Hosted upgrade fixture was not empty');
    $manifest = CanonicalMigrator::manifest();
    $manifest['migrations'] = array_slice($manifest['migrations'], 0, 23);
    CanonicalMigrator::apply($db, $manifest);
    $now = time();
    $admission = [
        'operation'=>HostedCanonicalUpgrade::OPERATION,'admission_id'=>'1d115152-5526-45cf-9752-d51a5abf2b57',
        'issued_at'=>gmdate('c',$now),'not_before'=>gmdate('c',$now-2),'expires_at'=>gmdate('c',$now+300),
        'database_sha256'=>hash('sha256','academixy_local_qrupgrade'),
        'manifest_sha256'=>hash_file('sha256',__DIR__.'/../../api/database/canonical-manifest.json'),
        'source_commit'=>str_repeat('a',40),'from_count'=>23,'through_version'=>'20261126_school_authority_version_history',
    ];
    ksort($admission);
    $secret = random_bytes(32);
    $signature = rtrim(strtr(base64_encode(hash_hmac('sha256',
        json_encode($admission, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR), $secret, true)), '+/', '-_'), '=');
    $receiptDirectory = realpath((string)getenv('ACADEMIXY_AUTHORITY_TEST_PRIVATE'));
    if (!$receiptDirectory || !str_starts_with(basename($receiptDirectory),'academixy-school-authority-')) {
        throw new RuntimeException('Disposable backup path not verified');
    }
    $hosted = HostedCanonicalUpgrade::execute($db,['payload'=>$admission,'signature'=>$signature],$secret,$receiptDirectory);
    $backup = $receiptDirectory.'/'.$hosted['private_backup']['basename'];
    if ($hosted['status'] !== 'APPLIED_AND_VERIFIED' || count($hosted['migrations']) !== 6
        || hash_file('sha256',$backup) !== $hosted['private_backup']['sha256']
        || $hosted['before_rows_fingerprint'] !== $hosted['after_rows_fingerprint']) {
        throw new RuntimeException('Hosted 23→29 rehearsal or backup checksum failed');
    }
    echo json_encode(['versions_fresh'=>count($first),'versions_replayed'=>count($second),
        'hosted_23_to_29_rehearsal'=>count($hosted['migrations']),'private_backup_byte_verified'=>true,
        'school_workflows'=>$workflows], JSON_THROW_ON_ERROR).PHP_EOL;
    exit;
}
if (($argv[1] ?? '') === '--race-role') {
    fwrite(STDOUT, "ready\n");
    fflush(STDOUT);
    try {
        SchoolAuthorityConsent::execute($db, ['school_id'=>1,'user_id'=>1,'session_version'=>0,
            'central_login'=>['issuer'=>SchoolAuthorityInspection::ISSUER,'sub'=>'synthetic-owner','at'=>time()]],
            'fixture-raced-key-1', ['command'=>'issue','consent'=>true,'policy'=>SchoolAuthorityConsent::POLICY,
                'operations'=>['qr:school:create']], 'fixture-operator');
        echo "unexpected_allow\n";
    } catch (DomainException $error) {
        echo $error->getCode()."\n";
    }
    exit;
}
$db->exec("CREATE TABLE schools (id INT PRIMARY KEY, school_code VARCHAR(13) COLLATE utf8mb4_general_ci, status VARCHAR(20), name VARCHAR(80)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE users (id INT PRIMARY KEY, school_id INT, status VARCHAR(20), identity_issuer VARCHAR(255), identity_subject VARCHAR(64), session_version INT DEFAULT 0) ENGINE=InnoDB;
CREATE TABLE roles (id INT PRIMARY KEY, role_name VARCHAR(20)) ENGINE=InnoDB;
CREATE TABLE user_roles (user_id INT, role_id INT, PRIMARY KEY(user_id,role_id)) ENGINE=InnoDB;
CREATE TABLE user_school_access (user_id INT, school_id INT, role_in_school VARCHAR(20), access_level VARCHAR(20), access_expires_at DATETIME, PRIMARY KEY(user_id,school_id)) ENGINE=InnoDB;
INSERT INTO schools VALUES (1,'00AbCdEfGhIjK','active','Fixture school one'),(2,'00ZbCdEfGhIjK','active','Fixture school two');
INSERT INTO users VALUES (1,1,'active','https://auth.ieosuia.com','synthetic-owner',0);
INSERT INTO roles VALUES (1,'owner'),(2,'teacher');
INSERT INTO user_roles VALUES (1,1);");
$migration = require __DIR__.'/../../api/database/migrations/20261126_school_authority.php';
$migration['apply']($db);
$db->exec("INSERT INTO school_authority_grants VALUES
('ieosuia-qr','fictional-grant','qr:school:create','fixture-client',1,'school_00AbCdEfGhIjK',1,'synthetic-owner',1,'fixture-consent',
 UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 10 MINUTE,NULL)");
$token = bin2hex(random_bytes(32));
$hash = hash('sha256', $token);
$request = [
    'schema_version'=>1, 'request_id'=>'', 'workload_id'=>'ieosuia-qr', 'audience'=>'ieosuia-qr',
    'service_client_id'=>'fixture-client', 'operation'=>'qr:school:create', 'school_code'=>'school_00AbCdEfGhIjK',
    'grant_id'=>'fictional-grant', 'grant_version'=>1,
];
$send = static function (array $changes = [], ?string $bearer = null, ?string $id = null) use ($request, $token, $hash, $db): array {
    $id ??= bin2hex(random_bytes(12));
    $payload = array_replace($request, ['request_id'=>$id], $changes);
    return SchoolAuthorityInspection::inspect(json_encode($payload, JSON_THROW_ON_ERROR), $bearer ?? 'Bearer '.$token,
        $id, $hash, 'fixture-client', static fn(): PDO => $db);
};
$checks = [];
$check = static function (string $name, bool $pass) use (&$checks): void {
    $checks[$name] = $pass;
    if (!$pass) throw new RuntimeException($name);
};
$replay = bin2hex(random_bytes(12));
[$status, $allow] = $send(id: $replay);
$check('exact wire owner and short UTC expiry', $status === 200 && ($allow['allow'] ?? false) === true
    && $allow['actor'] === ['issuer'=>'https://auth.ieosuia.com','account_type'=>'customer','sub'=>'synthetic-owner','role'=>'owner']
    && $allow['request_id'] === $replay && strtotime($allow['expires_at']) <= time()+60 && strtotime($allow['expires_at']) > time());
$check('replay denied', $send(id: $replay) === [200,['allow'=>false]]);
$check('wrong token denied', $send(bearer: 'Bearer '.str_repeat('a', 64))[0] === 401);
$check('wrong case denied', $send(['school_code'=>'school_00abCdEfGhIjK']) === [200,['allow'=>false]]);
$check('wrong tenant denied', $send(['school_code'=>'school_00ZbCdEfGhIjK']) === [200,['allow'=>false]]);
$check('wrong service client denied', $send(['service_client_id'=>'other-client']) === [200,['allow'=>false]]);
$check('wrong operation denied', $send(['operation'=>'qr:school:read']) === [200,['allow'=>false]]);
$check('wrong audience denied', $send(['audience'=>'other']) === [200,['allow'=>false]]);
$check('wrong version denied', $send(['grant_version'=>2]) === [200,['allow'=>false]]);
$db->exec('UPDATE school_authority_grants SET revoked_at=UTC_TIMESTAMP()');
$check('explicit revocation denied', $send() === [200,['allow'=>false]]);
$db->exec('UPDATE school_authority_grants SET revoked_at=NULL, consented_at=UTC_TIMESTAMP()-INTERVAL 2 MINUTE, expires_at=UTC_TIMESTAMP()-INTERVAL 1 MINUTE');
$check('expired grant denied', $send() === [200,['allow'=>false]]);
$db->exec('UPDATE school_authority_grants SET expires_at=UTC_TIMESTAMP()+INTERVAL 10 MINUTE; UPDATE user_roles SET role_id=2');
$check('role loss denied', $send() === [200,['allow'=>false]]);
$db->exec('UPDATE user_roles SET role_id=1');
$check('observed role loss remains revoked after restoration', $send() === [200,['allow'=>false]]);
$db->exec("UPDATE school_authority_grants SET revoked_at=NULL; UPDATE schools SET school_code='00abCdEfGhIjK' WHERE id=1");
$check('stored school code drift invalidates grant even with original wire code', $send() === [200,['allow'=>false]]);
$check('only original request approved in audit', (int) $db->query('SELECT SUM(allowed) FROM school_authority_receipts')->fetchColumn() === 1);

$migration = require __DIR__.'/../../api/database/migrations/20261126_school_authority_invalidation.php';
$migration['apply']($db);
$db->exec("UPDATE schools SET school_code='00AbCdEfGhIjK' WHERE id=1; UPDATE school_authority_grants SET revoked_at=NULL");
$db->beginTransaction();
$db->exec('UPDATE user_roles SET role_id=2');
$db->rollBack();
$check('rolled back role change preserves grant', $send()[1]['allow'] === true);
$db->exec('UPDATE user_roles SET role_id=2; UPDATE user_roles SET role_id=1');
$check('role loss and restoration between inspections revokes grant', $send() === [200,['allow'=>false]]);
$db->exec("UPDATE school_authority_grants SET revoked_at=NULL; UPDATE roles SET role_name='staff' WHERE id=1; UPDATE roles SET role_name='owner' WHERE id=1");
$check('role definition loss and restoration revokes grant', $send() === [200,['allow'=>false]]);
$db->exec("UPDATE users SET school_id=2; INSERT INTO user_school_access VALUES (1,1,'admin','edit',NULL); UPDATE school_authority_grants SET revoked_at=NULL");
$check('secondary current administrator permitted', $send()[1]['actor']['role'] === 'admin');
$db->exec("DELETE FROM user_school_access WHERE user_id=1 AND school_id=1; INSERT INTO user_school_access VALUES (1,1,'admin','edit',NULL)");
$check('secondary membership removal and restoration revokes grant', $send() === [200,['allow'=>false]]);
$db->exec("UPDATE school_authority_grants SET revoked_at=NULL; UPDATE schools SET status='inactive' WHERE id=1; UPDATE schools SET status='active' WHERE id=1");
$check('school suspension and restoration revokes grant', $send() === [200,['allow'=>false]]);
$db->exec("UPDATE school_authority_grants SET revoked_at=NULL; UPDATE users SET identity_subject='other' WHERE id=1; UPDATE users SET identity_subject='synthetic-owner' WHERE id=1");
$check('identity change and restoration revokes grant', $send() === [200,['allow'=>false]]);

$migration = require __DIR__.'/../../api/database/migrations/20261126_school_authority_consent.php';
$migration['apply']($db);
$migration = require __DIR__.'/../../api/database/migrations/20261126_school_authority_version_history.php';
$migration['apply']($db);
$session = ['school_id'=>1,'user_id'=>1,'session_version'=>0,
    'central_login'=>['issuer'=>SchoolAuthorityInspection::ISSUER,'sub'=>'synthetic-owner','at'=>time()]];
$approval = ['command'=>'issue','consent'=>true,'policy'=>SchoolAuthorityConsent::POLICY,'operations'=>['qr:school:create']];
$key = 'fixture-issue-key-123';
$client = 'fixture-operator';
$command = static fn(array $actor, string $key, array $data) => SchoolAuthorityConsent::execute($db, $actor, $key, $data, $client);
$errorStatus = static function (callable $call): int {
    try { $call(); } catch (DomainException $error) { return $error->getCode(); }
    return 200;
};
$withoutProof = $session;
unset($withoutProof['central_login']);
$check('ordinary or impersonated session cannot consent', $errorStatus(fn()=>$command($withoutProof,$key,$approval)) === 403);
$check('explicit boolean consent required', $errorStatus(fn()=>$command($session,$key,array_replace($approval,['consent'=>'true']))) === 422);
$status = SchoolAuthorityConsent::statusFor($db,$session,false);
$check('disabled status shows own code but cannot offer consent', $status['school_code']==='00AbCdEfGhIjK'
    && $status['school_name']==='Fixture school one' && $status['consent_available']===false);
$second = SchoolAuthorityConsent::statusFor($db,array_replace($session,['school_id'=>2]),true);
$check('either authorized school can open consent when enabled',
    SchoolAuthorityConsent::statusFor($db,$session,true)['consent_available'] && $second['consent_available']
    && $second['school_code']==='00ZbCdEfGhIjK');
$check('pilot status distinguishes ordinary and fresh Central sessions',
    $status['fresh_sign_in'] && !SchoolAuthorityConsent::statusFor($db,$withoutProof,true)['fresh_sign_in']);
$check('pilot consent cannot request render permissions',
    $errorStatus(fn()=>SchoolAuthorityConsent::execute($db,$session,$key,array_replace($approval,['operations'=>['qr:render:school']]),$client))===422);
$issued = $command($session,$key,$approval);
$check('authenticated current administrator issues grant', $issued['grant_version'] === 1 && $issued['consented_by_role'] === 'admin');
$check('identical issue replays original', $command($session,$key,$approval) === array_replace($issued,['replayed'=>true]));
$check('changed operation conflicts with idempotency key',
    $errorStatus(fn()=>$command($session,$key,array_replace($approval,['operations'=>['qr:school:read']]))) === 409);
$check('different command key cannot create another active grant',
    $errorStatus(fn()=>$command($session,'fixture-issue-newkey',$approval)) === 409);
$rotate = array_replace($approval,['command'=>'rotate','grant_id'=>$issued['grant_id'],'grant_version'=>1]);
$rotated = $command($session,'fixture-rotate-key-1',$rotate);
$check('rotation preserves ID and increments version', $rotated['grant_id'] === $issued['grant_id']
    && $rotated['grant_version'] === 2 && $rotated['previous_grant_version'] === 1);
$check('rotation retry is idempotent', $command($session,'fixture-rotate-key-1',$rotate)['grant_id'] === $rotated['grant_id']);
$check('old grant after rotation remains revoked', (int)$db->query("SELECT COUNT(*) FROM school_authority_grants
    WHERE service_client_id='fixture-operator' AND version=1 AND revoked_at IS NOT NULL")->fetchColumn() === 1);
$wrongSchool = array_replace($session,['school_id'=>2]);
$revoke = ['command'=>'revoke','grant_id'=>$rotated['grant_id'],'grant_version'=>2];
$check('stale operator cannot revoke newer grant version',
    $errorStatus(fn()=>$command($session,'fixture-revoke-stale',array_replace($revoke,['grant_version'=>1]))) === 409);
$check('cannot revoke another school grant', $errorStatus(fn()=>$command($wrongSchool,'fixture-revoke-key-1',$revoke)) === 404);
$db->exec("UPDATE user_school_access SET role_in_school='teacher' WHERE user_id=1 AND school_id=1");
$check('former administrator cannot issue or replay', $errorStatus(fn()=>$command($session,$key,$approval)) === 403);
$db->exec("UPDATE user_school_access SET role_in_school='admin' WHERE user_id=1 AND school_id=1");
$db->beginTransaction();
$db->exec("UPDATE user_school_access SET role_in_school='teacher' WHERE user_id=1 AND school_id=1");
$worker = proc_open([PHP_BINARY,__FILE__,'--race-role'], [0=>['pipe','r'],1=>['pipe','w'],2=>['pipe','w']], $pipes);
if (!is_resource($worker)) throw new RuntimeException('Independent grant worker did not start');
fclose($pipes[0]);
if (trim((string)fgets($pipes[1])) !== 'ready') throw new RuntimeException('Grant worker readiness failed');
$deadline = microtime(true) + 5;
do {
    $waiting = (bool)$db->query("SELECT 1 FROM information_schema.PROCESSLIST
        WHERE ID<>CONNECTION_ID() AND INFO LIKE 'SELECT role_in_school FROM user_school_access%'")->fetchColumn();
    if (!$waiting) usleep(10000);
} while (!$waiting && microtime(true) < $deadline);
$db->commit();
$raceResult = trim(stream_get_contents($pipes[1]));
$raceError = stream_get_contents($pipes[2]);
fclose($pipes[1]);
fclose($pipes[2]);
$check('independent issuer denies after concurrent role loss commits',
    proc_close($worker) === 0 && $waiting && $raceResult === '403' && $raceError === '');
$db->exec("UPDATE user_school_access SET role_in_school='admin' WHERE user_id=1 AND school_id=1");
$check('revocation is auditable and idempotent after role restoration',
    $command($session,'fixture-revoke-key-1',$revoke)['status'] === 'revoked'
    && $command($session,'fixture-revoke-key-1',$revoke)['replayed'] === true
    && (int)$db->query('SELECT COUNT(*) FROM school_authority_commands')->fetchColumn() === 3);
$secondGrant = $command($wrongSchool,'fixture-second-school',$approval);
$check('second school can issue its own distinct grant with explicit consent',
    $secondGrant['school_code']==='school_00ZbCdEfGhIjK' && $secondGrant['grant_id']!==$issued['grant_id']);

$fixtureIssuer = 'https://auth.invoice-acceptance.test:8443';
$environment = ['APP_ENV'=>'local','ACADEMIXY_CHECKPOINT'=>'isolated-synthetic-v1','DB_HOST'=>'127.0.0.1',
    'DB_NAME'=>'academixy_local_invaccept123','AUTH_ISSUER'=>$fixtureIssuer];
foreach ($environment as $name=>$value) putenv($name.'='.$value);
$check('only exact local fixture issuer is accepted', SchoolAuthorityInspection::issuer() === $fixtureIssuer);
foreach (['APP_ENV'=>'production','ACADEMIXY_CHECKPOINT'=>'','DB_HOST'=>'another-host','DB_NAME'=>'other_database',
    'AUTH_ISSUER'=>'https://auth.invoice-acceptance.test:8444'] as $name=>$wrong) {
    putenv($name.'='.$wrong);
    $check("issuer fixture guard rejects $name mismatch", SchoolAuthorityInspection::issuer() === SchoolAuthorityInspection::ISSUER);
    putenv($name.'='.$environment[$name]);
}
echo json_encode(['passed'=>count($checks),'checks'=>$checks], JSON_THROW_ON_ERROR).PHP_EOL;
