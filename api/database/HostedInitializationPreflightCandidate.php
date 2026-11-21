<?php
/**
 * Source-only hosted initialization preflight candidate.
 *
 * This class is deliberately incapable of applying migrations. It verifies the
 * immutable source/admission/environment contract that a separately reviewed
 * executor would have to consume. The local-only CanonicalMigrator guards remain
 * authoritative and are not called, copied, relaxed or bypassed here.
 */
final class HostedInitializationPreflightCandidate
{
    public const FORMAT = 2;
    public const OPERATION = 'academixy-hosted-empty-schema-initialization';
    public const EXCLUDED_MODULE_SCHEMA_POLICY = 'schema-presence-only-no-activation';
    public const CONCURRENCY_POLICY = 'advisory-lock-and-recheck';
    public const PARTIAL_FAILURE_POLICY = 'retain-ledger-and-restore-to-new-empty-target';

    private const REQUIRED_EXTENSIONS = ['json', 'openssl', 'pdo', 'pdo_mysql'];
    private const REQUIRED_PRIVILEGES = [
        'SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'ALTER',
        'INDEX', 'REFERENCES', 'TRIGGER',
    ];
    private const REQUIRED_EVIDENCE = [
        'operator-authentication-receipt',
        'empty-schema-inspection-receipt',
        'immutable-source-review',
        'private-storage-review',
        'provider-disable-review',
        'privilege-review',
        'backup-and-recovery-plan-review',
    ];

    public static function preflight(
        PDO $db,
        array $envelope,
        array $trustedSigningKeys,
        string $privateUploadPath,
        string $documentRoot,
        ?string $publicMediaRoot = null,
        ?DateTimeImmutable $now = null
    ): array {
        $payload = self::verifyAdmission($envelope, $trustedSigningKeys, $now);
        $source = self::sourceFacts();
        $target = self::targetFacts($db);
        $environment = self::environmentFacts(
            $privateUploadPath,
            $documentRoot,
            $publicMediaRoot
        );

        self::validateFacts($payload, $source, $target, $environment);

        return [
            'status' => 'PREFLIGHT_ONLY',
            'operation' => self::OPERATION,
            'admission_id' => $payload['admission_id'],
            'operator_id' => $payload['operator']['id'],
            'target' => $target,
            'source' => $source,
            'environment' => $environment,
            'execution_authorized' => false,
            'migration_executor_present' => false,
            'ddl_transactional' => false,
            'automatic_retry' => false,
            'automatic_rollback' => false,
            'lock_name' => 'academixy-hosted-init-' . hash('sha256', $target['server_identity_sha256'] . "\0" . $target['database']),
            'required_execution_sequence' => [
                'acquire-advisory-lock',
                'recheck-signed-admission-and-current-empty-schema-under-lock',
                'create-and-verify-private-backup-recovery-evidence',
                'apply-reviewed-immutable-manifest-with-step-ledger',
                'refuse-automatic-retry-after-started-or-failed-step',
                'verify-final-schema-fingerprint-and-provider-disabled-state',
                'release-advisory-lock',
            ],
            'partial_failure_policy' => self::PARTIAL_FAILURE_POLICY,
            'note' => 'This source candidate performs no schema, data, provider, storage or deployment mutation.',
        ];
    }

    public static function validateFacts(
        array $payload,
        array $source,
        array $target,
        array $environment
    ): void {

        self::same($payload['source']['manifest_sha256'], $source['manifest_sha256'], 'Manifest identity changed');
        self::same($payload['source']['baseline_contract_sha256'], $source['baseline_contract_sha256'], 'Baseline contract identity changed');
        self::same($payload['source']['migration_count'], $source['migration_count'], 'Migration count changed');
        self::same($payload['source']['provider_disable_guard_sha256'], $source['provider_disable_guard_sha256'], 'Provider-disable guard is absent or changed');

        self::same($payload['target']['database'], $target['database'], 'Target database identity changed');
        self::same($payload['target']['server_identity_sha256'], $target['server_identity_sha256'], 'Target server identity changed');
        self::same($payload['target']['empty_schema_snapshot_sha256'], $target['schema_snapshot_sha256'], 'Current schema differs from the admitted empty inspection');
        self::require($target['empty'], 'Target is not currently an empty schema');

        self::same($payload['environment']['php_min'], '8.1.0', 'Unsupported admitted PHP floor');
        self::require(version_compare(PHP_VERSION, $payload['environment']['php_min'], '>='), 'PHP version prerequisite not met');
        self::same($payload['environment']['required_extensions'], self::REQUIRED_EXTENSIONS, 'Extension policy changed');
        self::same($payload['environment']['required_privileges'], self::REQUIRED_PRIVILEGES, 'Privilege policy changed');
        self::same($payload['environment']['private_upload_path_sha256'], $environment['private_upload_path_sha256'], 'Private storage path changed');
        self::same($payload['environment']['document_root_sha256'], $environment['document_root_sha256'], 'Document root changed');
        self::same($payload['environment']['public_media_root_sha256'], $environment['public_media_root_sha256'], 'Public media root changed');
        self::require($environment['private_storage_ready'], 'Private storage is unavailable or public');

        $missingExtensions = array_values(array_diff(self::REQUIRED_EXTENSIONS, $environment['loaded_extensions']));
        self::require($missingExtensions === [], 'Required PHP extension is unavailable');
        $missingPrivileges = array_values(array_diff(self::REQUIRED_PRIVILEGES, $target['granted_privileges']));
        self::require($missingPrivileges === [], 'Required database privilege is unavailable');
    }

    public static function verifyAdmission(
        array $envelope,
        array $trustedSigningKeys,
        ?DateTimeImmutable $now = null
    ): array {
        self::require(extension_loaded('openssl'), 'Required PHP extension is unavailable');
        self::exactKeys($envelope, ['key_id', 'payload', 'signature']);
        self::require(is_string($envelope['key_id']) && $envelope['key_id'] !== '', 'Signing key id is required');
        self::require(isset($trustedSigningKeys[$envelope['key_id']]), 'Signing key is not trusted');
        self::require(is_array($envelope['payload']), 'Admission payload is required');
        self::require(is_string($envelope['signature']), 'Admission signature is required');

        self::require(is_string($trustedSigningKeys[$envelope['key_id']]), 'Trusted public key is invalid');
        $publicKey = openssl_pkey_get_public($trustedSigningKeys[$envelope['key_id']]);
        self::require($publicKey !== false, 'Trusted public key is invalid');
        $signature = self::decodeBase64Url($envelope['signature'], 'signature');
        $message = self::canonicalJson($envelope['payload']);
        self::require(openssl_verify($message, $signature, $publicKey, OPENSSL_ALGO_SHA256) === 1, 'Admission signature is invalid');

        $payload = $envelope['payload'];
        self::exactKeys($payload, [
            'format', 'operation', 'admission_id', 'operator', 'issued_at',
            'not_before', 'expires_at', 'target', 'source', 'environment',
            'safety', 'evidence',
        ]);
        self::same($payload['format'], self::FORMAT, 'Unsupported admission format');
        self::same($payload['operation'], self::OPERATION, 'Admission is for another operation');
        self::require(is_string($payload['admission_id']) && preg_match('/^[a-f0-9-]{36}$/D', $payload['admission_id']) === 1, 'Invalid admission id');

        self::exactKeys($payload['operator'], ['id', 'role', 'authentication_receipt_sha256']);
        self::require(is_string($payload['operator']['id']) && $payload['operator']['id'] !== '', 'Operator identity is required');
        self::same($payload['operator']['role'], 'hosted-initializer', 'Operator role is not admitted');
        self::sha256($payload['operator']['authentication_receipt_sha256'], 'operator authentication receipt');

        $clock = $now ?? new DateTimeImmutable('now', new DateTimeZone('UTC'));
        $issued = self::time($payload['issued_at'], 'issued_at');
        $notBefore = self::time($payload['not_before'], 'not_before');
        $expires = self::time($payload['expires_at'], 'expires_at');
        self::require($issued <= $notBefore && $notBefore < $expires, 'Admission time window is invalid');
        self::require($clock >= $notBefore && $clock < $expires, 'Admission is not currently valid');
        self::require(($expires->getTimestamp() - $notBefore->getTimestamp()) <= 1800, 'Admission window exceeds 30 minutes');

        self::exactKeys($payload['target'], ['database', 'server_identity_sha256', 'empty_schema_snapshot_sha256']);
        self::require(is_string($payload['target']['database']) && preg_match('/^[A-Za-z0-9_]+$/D', $payload['target']['database']) === 1, 'Invalid target database');
        self::sha256($payload['target']['server_identity_sha256'], 'server identity');
        self::sha256($payload['target']['empty_schema_snapshot_sha256'], 'empty schema snapshot');

        self::exactKeys($payload['source'], ['manifest_sha256', 'baseline_contract_sha256', 'migration_count', 'provider_disable_guard_sha256']);
        self::sha256($payload['source']['manifest_sha256'], 'manifest');
        self::sha256($payload['source']['baseline_contract_sha256'], 'baseline contract');
        self::sha256($payload['source']['provider_disable_guard_sha256'], 'provider-disable guard');
        self::require(is_int($payload['source']['migration_count']) && $payload['source']['migration_count'] > 0, 'Invalid migration count');

        self::exactKeys($payload['environment'], [
            'php_min', 'required_extensions', 'required_privileges',
            'private_upload_path_sha256', 'document_root_sha256',
            'public_media_root_sha256',
        ]);
        self::same($payload['environment']['php_min'], '8.1.0', 'Unsupported admitted PHP floor');
        self::same($payload['environment']['required_extensions'], self::REQUIRED_EXTENSIONS, 'Extension policy changed');
        self::same($payload['environment']['required_privileges'], self::REQUIRED_PRIVILEGES, 'Privilege policy changed');
        foreach (['private_upload_path_sha256', 'document_root_sha256', 'public_media_root_sha256'] as $field) {
            self::sha256($payload['environment'][$field], $field);
        }

        self::exactKeys($payload['safety'], [
            'provider_mode', 'excluded_module_schema_policy', 'ddl_transactional',
            'concurrency', 'partial_failure', 'automatic_retry', 'automatic_rollback',
        ]);
        self::same($payload['safety']['provider_mode'], 'disabled', 'Providers are not disabled');
        self::same($payload['safety']['excluded_module_schema_policy'], self::EXCLUDED_MODULE_SCHEMA_POLICY, 'Excluded-module schema policy is unresolved');
        self::same($payload['safety']['ddl_transactional'], false, 'DDL transaction claim is unsafe');
        self::same($payload['safety']['concurrency'], self::CONCURRENCY_POLICY, 'Concurrency policy changed');
        self::same($payload['safety']['partial_failure'], self::PARTIAL_FAILURE_POLICY, 'Partial-failure policy changed');
        self::same($payload['safety']['automatic_retry'], false, 'Automatic retry is forbidden');
        self::same($payload['safety']['automatic_rollback'], false, 'Automatic DDL rollback is forbidden');

        self::require(is_array($payload['evidence']), 'Evidence list is required');
        self::same(array_values($payload['evidence']), self::REQUIRED_EVIDENCE, 'Required evidence contract changed');
        return $payload;
    }

    public static function sourceFacts(): array
    {
        $root = __DIR__;
        $manifestPath = $root . '/canonical-manifest.json';
        $baselinePath = $root . '/canonical-baseline.json';
        $guardPath = dirname(__DIR__) . '/services/ProviderDisableGuard.php';
        $manifest = json_decode((string) file_get_contents($manifestPath), true, 512, JSON_THROW_ON_ERROR);
        self::require(isset($manifest['migrations']) && is_array($manifest['migrations']), 'Canonical manifest is invalid');
        self::same(hash_file('sha256', $baselinePath), $manifest['baseline_contract_sha256'] ?? null, 'Manifest baseline checksum is invalid');

        foreach ($manifest['migrations'] as $entry) {
            self::require(is_array($entry) && isset($entry['version'], $entry['file'], $entry['sha256']), 'Migration entry is invalid');
            $files = [$entry['file'] => $entry['sha256']] + ($entry['dependencies'] ?? []);
            foreach ($files as $relative => $expected) {
                $path = realpath($root . '/' . $relative);
                self::require($path !== false && str_starts_with($path, $root . DIRECTORY_SEPARATOR), 'Migration source path is invalid');
                self::same(hash_file('sha256', $path), $expected, 'Migration source checksum drift');
            }
        }

        return [
            'manifest_sha256' => hash_file('sha256', $manifestPath),
            'baseline_contract_sha256' => hash_file('sha256', $baselinePath),
            'migration_count' => count($manifest['migrations']),
            'provider_disable_guard_sha256' => is_file($guardPath) ? hash_file('sha256', $guardPath) : null,
        ];
    }

    public static function targetFacts(PDO $db): array
    {
        $database = $db->query('SELECT DATABASE()')->fetchColumn();
        self::require(is_string($database) && $database !== '', 'No database is selected');
        $server = $db->query('SELECT @@version AS version, @@version_comment AS version_comment, @@hostname AS hostname')->fetch(PDO::FETCH_ASSOC);
        self::require(is_array($server), 'Server identity is unavailable');

        $tables = $db->query('SHOW FULL TABLES')->fetchAll(PDO::FETCH_NUM);
        $triggers = $db->query('SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() ORDER BY TRIGGER_NAME')->fetchAll(PDO::FETCH_COLUMN);
        $routines = $db->query('SELECT ROUTINE_NAME,ROUTINE_TYPE FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=DATABASE() ORDER BY ROUTINE_TYPE,ROUTINE_NAME')->fetchAll(PDO::FETCH_NUM);
        $events = $db->query('SELECT EVENT_NAME FROM information_schema.EVENTS WHERE EVENT_SCHEMA=DATABASE() ORDER BY EVENT_NAME')->fetchAll(PDO::FETCH_COLUMN);
        $collation = $db->query('SELECT DEFAULT_CHARACTER_SET_NAME,DEFAULT_COLLATION_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=DATABASE()')->fetch(PDO::FETCH_NUM);
        $snapshot = [
            'database' => $database,
            'collation' => $collation ?: null,
            'tables' => $tables,
            'triggers' => $triggers,
            'routines' => $routines,
            'events' => $events,
        ];

        $grants = $db->query('SHOW GRANTS')->fetchAll(PDO::FETCH_COLUMN);
        $privileges = [];
        foreach ($grants as $grant) {
            if (!preg_match('/^GRANT (.+?) ON /i', (string) $grant, $match)) {
                continue;
            }
            $parts = array_map(static fn(string $value): string => strtoupper(trim($value)), explode(',', $match[1]));
            if (in_array('ALL PRIVILEGES', $parts, true)) {
                $privileges = self::REQUIRED_PRIVILEGES;
                break;
            }
            foreach ($parts as $privilege) {
                if ($privilege !== 'USAGE') {
                    $privileges[] = $privilege;
                }
            }
        }
        $privileges = array_values(array_unique($privileges));
        sort($privileges);

        return [
            'database' => $database,
            'server_identity_sha256' => hash('sha256', self::canonicalJson($server)),
            'schema_snapshot_sha256' => hash('sha256', self::canonicalJson($snapshot)),
            'empty' => $tables === [] && $triggers === [] && $routines === [] && $events === [],
            'granted_privileges' => $privileges,
        ];
    }

    public static function environmentFacts(
        string $privateUploadPath,
        string $documentRoot,
        ?string $publicMediaRoot
    ): array {
        $private = realpath($privateUploadPath);
        $document = realpath($documentRoot);
        $publicMedia = $publicMediaRoot !== null && $publicMediaRoot !== '' ? realpath($publicMediaRoot) : '';
        $loaded = array_values(array_filter(self::REQUIRED_EXTENSIONS, 'extension_loaded'));
        sort($loaded);

        $ready = $private !== false
            && is_dir($private)
            && is_readable($private)
            && is_writable($private)
            && $document !== false
            && !self::within($private, $document)
            && ($publicMedia === '' || ($publicMedia !== false && !self::within($private, $publicMedia)));

        return [
            'php_version' => PHP_VERSION,
            'loaded_extensions' => $loaded,
            'private_upload_path_sha256' => hash('sha256', self::normalizedPath($private === false ? $privateUploadPath : $private)),
            'document_root_sha256' => hash('sha256', self::normalizedPath($document === false ? $documentRoot : $document)),
            'public_media_root_sha256' => hash('sha256', self::normalizedPath($publicMedia === false ? (string) $publicMediaRoot : $publicMedia)),
            'private_storage_ready' => $ready,
        ];
    }

    public static function canonicalJson(array $value): string
    {
        $normalize = static function ($item) use (&$normalize) {
            if (!is_array($item)) {
                return $item;
            }
            if (array_is_list($item)) {
                return array_map($normalize, $item);
            }
            ksort($item, SORT_STRING);
            foreach ($item as $key => $child) {
                $item[$key] = $normalize($child);
            }
            return $item;
        };
        return json_encode($normalize($value), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }

    private static function exactKeys(array $value, array $expected): void
    {
        $actual = array_keys($value);
        sort($actual, SORT_STRING);
        sort($expected, SORT_STRING);
        self::same($actual, $expected, 'Admission fields differ from the reviewed contract');
    }

    private static function decodeBase64Url(string $encoded, string $label): string
    {
        self::require($encoded !== '' && preg_match('/^[A-Za-z0-9_-]+$/D', $encoded) === 1, 'Invalid ' . $label);
        $padded = strtr($encoded, '-_', '+/');
        $padded .= str_repeat('=', (4 - strlen($padded) % 4) % 4);
        $decoded = base64_decode($padded, true);
        self::require(is_string($decoded) && $decoded !== '', 'Invalid ' . $label);
        return $decoded;
    }

    private static function time($value, string $field): DateTimeImmutable
    {
        self::require(is_string($value), 'Invalid ' . $field);
        try {
            $parsed = new DateTimeImmutable($value);
        } catch (Throwable $error) {
            throw new RuntimeException('Invalid ' . $field, 0, $error);
        }
        self::same($parsed->format('P'), '+00:00', $field . ' must use UTC');
        return $parsed;
    }

    private static function sha256($value, string $label): void
    {
        self::require(is_string($value) && preg_match('/^[a-f0-9]{64}$/D', $value) === 1, 'Invalid ' . $label . ' SHA-256');
    }

    private static function normalizedPath($path): string
    {
        $value = str_replace('\\', '/', (string) $path);
        if (PHP_OS_FAMILY === 'Windows') {
            $value = strtolower($value);
        }
        return rtrim($value, '/');
    }

    private static function within(string $path, string $root): bool
    {
        $path = self::normalizedPath($path);
        $root = self::normalizedPath($root);
        return $path === $root || str_starts_with($path, $root . '/');
    }

    private static function same($actual, $expected, string $message): void
    {
        self::require($actual === $expected, $message);
    }

    private static function require(bool $condition, string $message): void
    {
        if (!$condition) {
            throw new RuntimeException($message);
        }
    }
}
