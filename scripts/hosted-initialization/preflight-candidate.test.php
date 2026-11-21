<?php
/**
 * Unexecuted source tests for HostedInitializationPreflightCandidate.
 *
 * These tests intentionally exercise only signed-admission policy. They do not
 * connect to a database, load application configuration, create storage, send a
 * provider request or apply a migration.
 */
require_once dirname(__DIR__, 2) . '/api/database/HostedInitializationPreflightCandidate.php';

function candidateAssertThrows(callable $action, string $message): void
{
    try {
        $action();
    } catch (RuntimeException $error) {
        if (!str_contains($error->getMessage(), $message)) {
            throw new RuntimeException("Expected refusal containing '{$message}', got '{$error->getMessage()}'");
        }
        return;
    }
    throw new RuntimeException("Expected refusal containing '{$message}'");
}

function candidateEnvelope(array $override = []): array
{
    global $candidatePrivateKey;
    $base = [
        'format' => HostedInitializationPreflightCandidate::FORMAT,
        'operation' => HostedInitializationPreflightCandidate::OPERATION,
        'admission_id' => 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee',
        'operator' => [
            'id' => 'synthetic-source-test-operator',
            'role' => 'hosted-initializer',
            'authentication_receipt_sha256' => str_repeat('1', 64),
        ],
        'issued_at' => '2026-11-18T11:59:00+00:00',
        'not_before' => '2026-11-18T12:00:00+00:00',
        'expires_at' => '2026-11-18T12:30:00+00:00',
        'target' => [
            'database' => 'synthetic_hosted_target',
            'server_identity_sha256' => str_repeat('2', 64),
            'empty_schema_snapshot_sha256' => str_repeat('3', 64),
        ],
        'source' => [
            'manifest_sha256' => str_repeat('4', 64),
            'baseline_contract_sha256' => str_repeat('5', 64),
            'migration_count' => 12,
            'provider_disable_guard_sha256' => str_repeat('6', 64),
        ],
        'environment' => [
            'php_min' => '8.1.0',
            'required_extensions' => ['json', 'openssl', 'pdo', 'pdo_mysql'],
            'required_privileges' => ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'ALTER', 'INDEX', 'REFERENCES', 'TRIGGER'],
            'private_upload_path_sha256' => str_repeat('7', 64),
            'document_root_sha256' => str_repeat('8', 64),
            'public_media_root_sha256' => str_repeat('9', 64),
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
            'operator-authentication-receipt',
            'empty-schema-inspection-receipt',
            'immutable-source-review',
            'private-storage-review',
            'provider-disable-review',
            'privilege-review',
            'backup-and-recovery-plan-review',
        ],
    ];
    $merge = static function (array $current, array $changes) use (&$merge): array {
        foreach ($changes as $key => $value) {
            if (is_array($value) && !array_is_list($value) && isset($current[$key]) && is_array($current[$key]) && !array_is_list($current[$key])) {
                $current[$key] = $merge($current[$key], $value);
            } else {
                $current[$key] = $value;
            }
        }
        return $current;
    };
    $payload = $merge($base, $override);
    $signed = openssl_sign(
        HostedInitializationPreflightCandidate::canonicalJson($payload),
        $signature,
        $candidatePrivateKey,
        OPENSSL_ALGO_SHA256
    );
    if (!$signed) throw new RuntimeException('Synthetic admission signing failed');
    return [
        'key_id' => 'synthetic-source-test-key',
        'payload' => $payload,
        'signature' => rtrim(strtr(base64_encode($signature), '+/', '-_'), '='),
    ];
}

$candidateOpenSslConfig = tempnam(sys_get_temp_dir(), 'academixy-openssl-');
if ($candidateOpenSslConfig === false) {
    throw new RuntimeException('Synthetic OpenSSL configuration allocation failed');
}
file_put_contents($candidateOpenSslConfig, "[ req ]\ndefault_bits = 2048\ndistinguished_name = req_distinguished_name\n[ req_distinguished_name ]\n");
try {
    $candidateKey = openssl_pkey_new([
        'config' => $candidateOpenSslConfig,
        'private_key_bits' => 2048,
        'private_key_type' => OPENSSL_KEYTYPE_RSA,
    ]);
    if ($candidateKey === false || !openssl_pkey_export($candidateKey, $candidatePrivateKey, null, ['config' => $candidateOpenSslConfig])) {
        throw new RuntimeException('Synthetic admission key generation failed');
    }
} finally {
    @unlink($candidateOpenSslConfig);
}
$candidateKeyDetails = openssl_pkey_get_details($candidateKey);
if (!is_array($candidateKeyDetails) || !isset($candidateKeyDetails['key'])) {
    throw new RuntimeException('Synthetic admission public key extraction failed');
}
$candidatePublicKey = $candidateKeyDetails['key'];
$candidateTrustedKeys = [
    'synthetic-source-test-key' => $candidatePublicKey,
];
$candidateClock = new DateTimeImmutable('2026-11-18T12:10:00+00:00');

$valid = candidateEnvelope();
$payload = HostedInitializationPreflightCandidate::verifyAdmission($valid, $candidateTrustedKeys, $candidateClock);
if ($payload['operator']['id'] !== 'synthetic-source-test-operator') {
    throw new RuntimeException('Verified operator identity was not preserved');
}

$validSourceFacts = [
    'manifest_sha256' => str_repeat('4', 64),
    'baseline_contract_sha256' => str_repeat('5', 64),
    'migration_count' => 12,
    'provider_disable_guard_sha256' => str_repeat('6', 64),
];
$validTargetFacts = [
    'database' => 'synthetic_hosted_target',
    'server_identity_sha256' => str_repeat('2', 64),
    'schema_snapshot_sha256' => str_repeat('3', 64),
    'empty' => true,
    'granted_privileges' => ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'ALTER', 'INDEX', 'REFERENCES', 'TRIGGER'],
];
$validEnvironmentFacts = [
    'php_version' => PHP_VERSION,
    'loaded_extensions' => ['json', 'openssl', 'pdo', 'pdo_mysql'],
    'private_upload_path_sha256' => str_repeat('7', 64),
    'document_root_sha256' => str_repeat('8', 64),
    'public_media_root_sha256' => str_repeat('9', 64),
    'private_storage_ready' => true,
];
HostedInitializationPreflightCandidate::validateFacts(
    $payload,
    $validSourceFacts,
    $validTargetFacts,
    $validEnvironmentFacts
);

$tampered = $valid;
$tampered['payload']['target']['database'] = 'other_target';
candidateAssertThrows(
    fn() => HostedInitializationPreflightCandidate::verifyAdmission($tampered, $candidateTrustedKeys, $candidateClock),
    'signature is invalid'
);

candidateAssertThrows(
    fn() => HostedInitializationPreflightCandidate::verifyAdmission(
        candidateEnvelope(['expires_at' => '2026-11-18T12:05:00+00:00']),
        $candidateTrustedKeys,
        $candidateClock
    ),
    'not currently valid'
);

candidateAssertThrows(
    fn() => HostedInitializationPreflightCandidate::verifyAdmission(
        candidateEnvelope(['operator' => ['role' => 'administrator']]),
        $candidateTrustedKeys,
        $candidateClock
    ),
    'Operator role is not admitted'
);

candidateAssertThrows(
    fn() => HostedInitializationPreflightCandidate::verifyAdmission(
        candidateEnvelope(['safety' => ['provider_mode' => 'smtp']]),
        $candidateTrustedKeys,
        $candidateClock
    ),
    'Providers are not disabled'
);

candidateAssertThrows(
    fn() => HostedInitializationPreflightCandidate::verifyAdmission(
        candidateEnvelope(['safety' => ['excluded_module_schema_policy' => 'omit-unreviewed-modules']]),
        $candidateTrustedKeys,
        $candidateClock
    ),
    'Excluded-module schema policy is unresolved'
);

candidateAssertThrows(
    fn() => HostedInitializationPreflightCandidate::verifyAdmission(
        candidateEnvelope(['safety' => ['automatic_retry' => true]]),
        $candidateTrustedKeys,
        $candidateClock
    ),
    'Automatic retry is forbidden'
);

candidateAssertThrows(
    fn() => HostedInitializationPreflightCandidate::verifyAdmission(
        candidateEnvelope(['environment' => ['required_privileges' => ['SELECT']]]),
        $candidateTrustedKeys,
        $candidateClock
    ),
    'Privilege policy changed'
);

candidateAssertThrows(
    fn() => HostedInitializationPreflightCandidate::validateFacts(
        $payload,
        $validSourceFacts,
        [...$validTargetFacts, 'empty' => false],
        $validEnvironmentFacts
    ),
    'Target is not currently an empty schema'
);

candidateAssertThrows(
    fn() => HostedInitializationPreflightCandidate::validateFacts(
        $payload,
        $validSourceFacts,
        [...$validTargetFacts, 'granted_privileges' => ['SELECT']],
        $validEnvironmentFacts
    ),
    'Required database privilege is unavailable'
);

candidateAssertThrows(
    fn() => HostedInitializationPreflightCandidate::validateFacts(
        $payload,
        $validSourceFacts,
        $validTargetFacts,
        [...$validEnvironmentFacts, 'private_storage_ready' => false]
    ),
    'Private storage is unavailable or public'
);

candidateAssertThrows(
    fn() => HostedInitializationPreflightCandidate::validateFacts(
        $payload,
        [...$validSourceFacts, 'provider_disable_guard_sha256' => null],
        $validTargetFacts,
        $validEnvironmentFacts
    ),
    'Provider-disable guard is absent or changed'
);

echo "Hosted initialization admission source tests passed\n";
