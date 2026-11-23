<?php
require_once __DIR__ . '/preflight-candidate.test.php';
require_once dirname(__DIR__, 2) . '/api/database/HostedCanonicalMigrator.php';

foreach (['FINANCE_MODULE_ENABLED', 'PAYROLL_MODULE_ENABLED', 'MESSAGING_MODULE_ENABLED'] as $flag) {
    putenv($flag . '=false');
}

$port = (int) (getenv('ACADEMIXY_HOSTED_TEST_DB_PORT') ?: 33089);
$database = (string) (getenv('ACADEMIXY_HOSTED_TEST_DB_NAME') ?: '');
$username = (string) (getenv('ACADEMIXY_HOSTED_TEST_DB_USER') ?: 'root');
$password = (string) (getenv('ACADEMIXY_HOSTED_TEST_DB_PASSWORD') ?: '');
if (!preg_match('/^academixy_hosted_executor_test_[a-z0-9]{8,32}$/D', $database)) {
    throw new RuntimeException('A fresh allowlisted hosted-executor test database is required');
}
$db = new PDO(
    "mysql:host=127.0.0.1;port={$port};dbname={$database};charset=utf8mb4",
    $username,
    $password,
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]
);
$private = sys_get_temp_dir() . DIRECTORY_SEPARATOR . 'academixy-hosted-executor-' . bin2hex(random_bytes(8));
if (!mkdir($private, 0700, true)) throw new RuntimeException('Synthetic private path could not be created');
$documentRoot = dirname(__DIR__, 2);
$publicMediaRoot = $documentRoot . DIRECTORY_SEPARATOR . 'public';

$source = HostedInitializationPreflightCandidate::sourceFacts();
$target = HostedInitializationPreflightCandidate::targetFacts($db);
$environment = HostedInitializationPreflightCandidate::environmentFacts($private, $documentRoot, $publicMediaRoot);
$now = new DateTimeImmutable('now', new DateTimeZone('UTC'));
$uuidThird = '4' . substr(bin2hex(random_bytes(2)), 1);
$uuidFourth = '8' . substr(bin2hex(random_bytes(2)), 1);
$payload = [
    'format' => HostedInitializationPreflightCandidate::FORMAT,
    'operation' => HostedInitializationPreflightCandidate::OPERATION,
    'admission_id' => sprintf('%s-%s-%s-%s-%s', bin2hex(random_bytes(4)), bin2hex(random_bytes(2)), $uuidThird, $uuidFourth, bin2hex(random_bytes(6))),
    'operator' => [
        'id' => 'isolated-hosted-executor-test',
        'role' => 'hosted-initializer',
        'authentication_receipt_sha256' => hash('sha256', 'isolated-synthetic-docker-test'),
    ],
    'issued_at' => $now->format('Y-m-d\TH:i:sP'),
    'not_before' => $now->format('Y-m-d\TH:i:sP'),
    'expires_at' => $now->modify('+15 minutes')->format('Y-m-d\TH:i:sP'),
    'target' => [
        'database' => $target['database'],
        'server_identity_sha256' => $target['server_identity_sha256'],
        'empty_schema_snapshot_sha256' => $target['schema_snapshot_sha256'],
    ],
    'source' => $source,
    'environment' => [
        'php_min' => '8.1.0',
        'required_extensions' => ['json', 'openssl', 'pdo', 'pdo_mysql'],
        'required_privileges' => ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'ALTER', 'INDEX', 'REFERENCES', 'TRIGGER'],
        'private_upload_path_sha256' => $environment['private_upload_path_sha256'],
        'document_root_sha256' => $environment['document_root_sha256'],
        'public_media_root_sha256' => $environment['public_media_root_sha256'],
    ],
    'safety' => [
        'provider_mode' => 'disabled',
        'excluded_module_schema_policy' => HostedInitializationPreflightCandidate::EXCLUDED_MODULE_SCHEMA_POLICY,
        'ddl_transactional' => false,
        'concurrency' => HostedInitializationPreflightCandidate::CONCURRENCY_POLICY,
        'partial_failure' => HostedInitializationPreflightCandidate::PARTIAL_FAILURE_POLICY,
        'automatic_retry' => false,
        'automatic_rollback' => false,
    ],
    'evidence' => [
        'operator-authentication-receipt', 'empty-schema-inspection-receipt',
        'immutable-source-review', 'private-storage-review', 'provider-disable-review',
        'privilege-review', 'backup-and-recovery-plan-review',
    ],
];
if (!openssl_sign(HostedInitializationPreflightCandidate::canonicalJson($payload), $signature, $candidatePrivateKey, OPENSSL_ALGO_SHA256)) {
    throw new RuntimeException('Synthetic executor admission signing failed');
}
$envelope = [
    'key_id' => 'synthetic-source-test-key',
    'payload' => $payload,
    'signature' => rtrim(strtr(base64_encode($signature), '+/', '-_'), '='),
];
$result = HostedCanonicalMigrator::execute(
    $db,
    $envelope,
    ['synthetic-source-test-key' => $candidatePublicKey],
    $private,
    $documentRoot,
    $publicMediaRoot
);
$expectedMigrations = count(CanonicalMigrator::manifest()['migrations']);
if ($result['status'] !== 'APPLIED' || count($result['migrations']) !== $expectedMigrations) {
    throw new RuntimeException('Hosted executor did not apply the complete canonical manifest');
}
if (array_filter($result['providers'])) throw new RuntimeException('Excluded modules were activated');

try {
    HostedCanonicalMigrator::execute($db, $envelope, ['synthetic-source-test-key' => $candidatePublicKey], $private, $documentRoot, $publicMediaRoot);
    throw new RuntimeException('Hosted executor accepted a retry');
} catch (RuntimeException $error) {
    if (!str_contains($error->getMessage(), 'Current schema differs from the admitted empty inspection')
        && !str_contains($error->getMessage(), 'not currently an empty schema')) {
        throw $error;
    }
}

echo json_encode([
    'status' => 'PASS',
    'migrations' => count($result['migrations']),
    'tables' => $result['table_count'],
    'schema_fingerprint' => $result['schema_fingerprint'],
    'providers' => $result['providers'],
    'retry_refused' => true,
    'private_receipt_root' => $private,
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), "\n";
