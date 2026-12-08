<?php
declare(strict_types=1);

require_once __DIR__.'/../../api/services/SchoolAuthorityInspection.php';

function getDB(): PDO
{
    $port = (string) getenv('ACADEMIXY_AUTHORITY_TEST_PORT');
    if (!preg_match('/\A[1-9][0-9]{3,4}\z/', $port)) throw new RuntimeException('Test port required');
    $db = new PDO("mysql:host=127.0.0.1;port=$port;dbname=academixy_authority_fixture", 'root', getenv('MYSQL_PWD'));
    $marker = (string) getenv('ACADEMIXY_AUTHORITY_TEST_MARKER');
    if (!preg_match('/\A[a-f0-9]{64}\z/', $marker) || $marker !== $db->query('SELECT marker FROM fixture_sentinel')->fetchColumn()) {
        throw new RuntimeException('Disposable database ownership check failed');
    }
    return $db;
}

if (PHP_SAPI === 'cli-server') {
    if ($_SERVER['REQUEST_URI'] !== '/api'.SchoolAuthorityInspection::PATH) {
        http_response_code(404);
        exit;
    }
    SchoolAuthorityInspection::respond($_SERVER['REQUEST_METHOD']);
    exit;
}
if (PHP_SAPI !== 'cli') exit(1);
$qr = realpath($argv[1] ?? '');
$port = $argv[2] ?? '';
if (!$qr || !preg_match('/\A[1-9][0-9]{3,4}\z/', $port)) throw new RuntimeException('QR checkout and fixture port required');
require $qr.'/api/src/Exceptions/ApiProblem.php';
require $qr.'/api/src/Services/AcademixyAuthorizationClient.php';
require $qr.'/api/src/Services/SchoolQrGrantService.php';
require __DIR__.'/../../api/services/SchoolAuthorityConsent.php';
putenv('APP_ENV=testing');
putenv("ACADEMIXY_AUTHORIZATION_URL=http://127.0.0.1:$port/api".SchoolAuthorityInspection::PATH);
putenv('ACADEMIXY_AUTHORIZATION_WORKLOAD_ID=ieosuia-qr');
putenv('ACADEMIXY_AUTHORIZATION_AUDIENCE=ieosuia-qr');
putenv('ACADEMIXY_AUTHORIZATION_MAX_TTL_SECONDS=60');

$db = getDB();
$db->exec("UPDATE users SET school_id=1 WHERE id=1; UPDATE schools SET school_code='00AbCdEfGhIjK' WHERE id=1;
    INSERT INTO school_authority_grants VALUES
    ('ieosuia-qr','http-grant','qr:school:create','fixture-client',1,'school_00AbCdEfGhIjK',1,
    'synthetic-owner',1,'http-fixture-consent',UTC_TIMESTAMP(),UTC_TIMESTAMP()+INTERVAL 1 MINUTE,NULL,'owner')");
$client = new App\Services\AcademixyAuthorizationClient();
$call = static fn(string $school = 'school_00AbCdEfGhIjK') =>
    $client->verify($school, 'qr:school:create', 'fixture-client', 'http-grant', 1, 'synthetic-owner');
$expect = static function (int $status, string $school = 'school_00AbCdEfGhIjK') use ($call): void {
    try { $call($school); } catch (App\Exceptions\ApiProblem $error) {
        if ($error->httpStatus === $status) return;
        throw $error;
    }
    throw new RuntimeException('QR unexpectedly accepted an unauthorized request');
};
if ($call()['consented_by_role'] !== 'owner') throw new RuntimeException('QR did not get the current owner');
$expect(403, 'school_00ZbCdEfGhIjK');
$db->exec('UPDATE user_roles SET role_id=2; UPDATE user_roles SET role_id=1');
$expect(403);
// Repoint only this synthetic client to the same server's unavailable route.
putenv("ACADEMIXY_AUTHORIZATION_URL=http://127.0.0.1:$port/unavailable-fixture");
$expect(503);
putenv("ACADEMIXY_AUTHORIZATION_URL=http://127.0.0.1:$port/api".SchoolAuthorityInspection::PATH);

$mirror = getDB();
$mirror->exec('CREATE DATABASE academixy_qr_mirror_fixture; USE academixy_qr_mirror_fixture;
    CREATE TABLE schema_migrations (version VARCHAR(100) PRIMARY KEY)');
$mirror->exec(file_get_contents($qr.'/api/database/migrations/035_school_qr_grant_registry.sql'));
$qrService = new App\Services\SchoolQrGrantService($mirror);
$session = ['school_id'=>1,'user_id'=>1,'session_version'=>0,
    'central_login'=>['issuer'=>SchoolAuthorityInspection::ISSUER,'sub'=>'synthetic-owner','at'=>time()]];
$approve = ['consent'=>true,'policy'=>SchoolAuthorityConsent::POLICY,'operations'=>['qr:school:create']];
$send = static function(array $receipt) use ($qrService): array {
    $registry = $receipt['qr_registry'];
    if ($registry['path'] !== '/api/v1/schools/school_00AbCdEfGhIjK/grants') throw new RuntimeException('Wrong QR registry path');
    return $qrService->apply(['id'=>'fixture-client'],$receipt['school_code'],$registry['body'],$registry['idempotency_key'],
        hash('sha256',json_encode($registry['body'],JSON_THROW_ON_ERROR)),bin2hex(random_bytes(12)));
};
$issue = SchoolAuthorityConsent::execute($db,$session,'joint-http-issue-key',$approve + ['command'=>'issue'],'fixture-client');
if ($send($issue)['grant']['status'] !== 'active' || $send($issue)['duplicate'] !== true) throw new RuntimeException('QR issue or replay failed');
$grant = $issue['grant_id'];
$rotate = SchoolAuthorityConsent::execute($db,$session,'joint-http-rotate-key',$approve +
    ['command'=>'rotate','grant_id'=>$grant,'grant_version'=>1],'fixture-client');
if ($send($rotate)['grant']['version'] !== 2 || $rotate['grant_id'] !== $grant) throw new RuntimeException('QR rotation failed');
$verifyDeny = static function(int $version) use ($client,$grant): void {
    try { $client->verify('school_00AbCdEfGhIjK','qr:school:create','fixture-client',$grant,$version,'synthetic-owner'); }
    catch (App\Exceptions\ApiProblem $error) {
        if ($error->errorCode === 'school_grant_forbidden') return;
        throw $error;
    }
    throw new RuntimeException('QR accepted revoked authority');
};
$verifyDeny(1);
$revoke = SchoolAuthorityConsent::execute($db,$session,'joint-http-revoke-key',
    ['command'=>'revoke','grant_id'=>$grant,'grant_version'=>2],'fixture-client');
if ($send($revoke)['grant']['status'] !== 'revoked' || $send($revoke)['duplicate'] !== true) throw new RuntimeException('QR revoke or replay failed');
$verifyDeny(2);
echo json_encode(['passed'=>9,'checks'=>['owner allow','wrong school deny','role loss/restore deny','non-200 fails closed',
    'registry issue and replay','same-ID registry rotation','old version denied','registry revoke and replay','revoked version denied'],
    'transport'=>'actual QR client and provider HTTP handler; PHP loopback router'], JSON_THROW_ON_ERROR).PHP_EOL;
