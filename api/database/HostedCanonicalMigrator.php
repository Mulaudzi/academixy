<?php
require_once __DIR__ . '/CanonicalMigrator.php';
require_once __DIR__ . '/HostedInitializationPreflightCandidate.php';
require_once dirname(__DIR__) . '/services/ProviderDisableGuard.php';

/** One-shot empty-target hosted migration executor. It cannot resume or retry. */
final class HostedCanonicalMigrator
{
    public static function execute(
        PDO $db,
        array $envelope,
        array $trustedSigningKeys,
        string $privateUploadPath,
        string $documentRoot,
        string $publicMediaRoot
    ): array {
        ProviderDisableGuard::assertLaunchPolicy();
        $payload = HostedInitializationPreflightCandidate::verifyAdmission($envelope, $trustedSigningKeys);
        $lock = 'academixy-hosted-init-' . hash('sha256', $payload['target']['server_identity_sha256'] . "\0" . $payload['target']['database']);
        $query = $db->prepare('SELECT GET_LOCK(?,0)');
        $query->execute([$lock]);
        if ((int) $query->fetchColumn() !== 1) {
            throw new RuntimeException('Hosted initialization is already running');
        }

        try {
            // Recheck the signed admission and current empty schema under the lock.
            $preflight = HostedInitializationPreflightCandidate::preflight(
                $db,
                $envelope,
                $trustedSigningKeys,
                $privateUploadPath,
                $documentRoot,
                $publicMediaRoot
            );
            if ($preflight['execution_authorized'] !== false || $preflight['migration_executor_present'] !== false) {
                throw new RuntimeException('Unexpected preflight execution claim');
            }

            $receiptDirectory = rtrim($privateUploadPath, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'initialization-receipts';
            if (!is_dir($receiptDirectory) && !mkdir($receiptDirectory, 0700, true) && !is_dir($receiptDirectory)) {
                throw new RuntimeException('Private receipt directory could not be created');
            }
            $receiptPath = $receiptDirectory . DIRECTORY_SEPARATOR . $payload['admission_id'] . '.json';
            if (file_exists($receiptPath)) {
                throw new RuntimeException('Admission was already used');
            }
            $startReceipt = [
                'status' => 'STARTED',
                'admission_id' => $payload['admission_id'],
                'operator_id' => $payload['operator']['id'],
                'target' => $preflight['target'],
                'source' => $preflight['source'],
                'providers' => ProviderDisableGuard::configuration(),
                'started_at' => gmdate('c'),
                'partial_failure_policy' => HostedInitializationPreflightCandidate::PARTIAL_FAILURE_POLICY,
            ];
            self::writeReceipt($receiptPath, $startReceipt);

            $db->exec('CREATE TABLE canonical_migration_runs(version VARCHAR(100) PRIMARY KEY,sha256 CHAR(64) NOT NULL,status VARCHAR(20) NOT NULL,step_count INT NOT NULL DEFAULT 0,started_at DATETIME DEFAULT CURRENT_TIMESTAMP,finished_at DATETIME NULL,schema_fingerprint CHAR(64) NULL,error_code VARCHAR(100) NULL)');
            $db->exec('CREATE TABLE schema_migrations(version VARCHAR(100) PRIMARY KEY,sha256 CHAR(64) NOT NULL,applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');

            $results = [];
            foreach (CanonicalMigrator::manifest()['migrations'] as $entry) {
                $version = $entry['version'];
                $phpMigration = null;
                if ($entry['kind'] === 'php') {
                    $phpMigration = MigrationDefinition::resolve(require __DIR__ . '/' . $entry['file']);
                    if ($phpMigration['preflight']) {
                        try { ($phpMigration['preflight'])($db); }
                        catch (Throwable $error) {
                            self::writeReceipt($receiptPath, array_merge($startReceipt, [
                                'status' => 'FAILED_PARTIAL_DDL_RETAINED',
                                'failed_version' => $version,
                                'failure_phase' => 'PREFLIGHT_BEFORE_VERSION_DDL',
                                'error_class' => get_class($error),
                                'finished_at' => gmdate('c'),
                            ]));
                            throw $error;
                        }
                    }
                }
                $db->prepare("INSERT INTO canonical_migration_runs(version,sha256,status) VALUES(?,?,'STARTED')")
                    ->execute([$version, $entry['sha256']]);
                $step = 0;
                $tick = static function () use ($db, $version, &$step): void {
                    $step++;
                    $db->prepare('UPDATE canonical_migration_runs SET step_count=? WHERE version=?')->execute([$step, $version]);
                };
                try {
                    $path = __DIR__ . '/' . $entry['file'];
                    if ($entry['kind'] === 'baseline') {
                        $sql = (string) file_get_contents($path);
                        $end = strpos($sql, '-- DEMO DATA');
                        if ($end === false) throw new RuntimeException('Base schema demo boundary missing');
                        foreach (CanonicalMigrator::statements(substr($sql, 0, $end)) as $statement) {
                            $db->exec($statement);
                            $tick();
                        }
                    } elseif ($entry['kind'] === 'php') {
                        ($phpMigration['apply'])($db);
                        $tick();
                    } else {
                        foreach (CanonicalMigrator::statements((string) file_get_contents($path)) as $statement) {
                            if (!preg_match('/^CREATE TABLE\b/i', $statement)) {
                                throw new RuntimeException('Unexpected module migration statement');
                            }
                            $db->exec($statement);
                            $tick();
                        }
                    }
                    $fingerprint = CanonicalMigrator::fingerprint($db);
                    $db->prepare('INSERT INTO schema_migrations(version,sha256) VALUES(?,?)')->execute([$version, $entry['sha256']]);
                    $db->prepare("UPDATE canonical_migration_runs SET status='APPLIED',finished_at=NOW(),schema_fingerprint=? WHERE version=?")
                        ->execute([$fingerprint, $version]);
                    $results[] = ['version' => $version, 'status' => 'APPLIED', 'steps' => $step];
                } catch (Throwable $error) {
                    try {
                        $db->prepare("UPDATE canonical_migration_runs SET status='FAILED',finished_at=NOW(),error_code=? WHERE version=?")
                            ->execute([get_class($error), $version]);
                    } catch (Throwable $ignored) {
                    }
                    self::writeReceipt($receiptPath, array_merge($startReceipt, [
                        'status' => 'FAILED_PARTIAL_DDL_RETAINED',
                        'failed_version' => $version,
                        'error_class' => get_class($error),
                        'finished_at' => gmdate('c'),
                    ]));
                    throw $error;
                }
            }

            ProviderDisableGuard::assertLaunchPolicy();
            $final = [
                'status' => 'APPLIED',
                'admission_id' => $payload['admission_id'],
                'operator_id' => $payload['operator']['id'],
                'database' => $payload['target']['database'],
                'migrations' => $results,
                'table_count' => count(CanonicalMigrator::tables($db)),
                'schema_fingerprint' => CanonicalMigrator::fingerprint($db),
                'providers' => ProviderDisableGuard::configuration(),
                'ddl_transactional' => false,
                'automatic_retry' => false,
                'automatic_rollback' => false,
                'finished_at' => gmdate('c'),
            ];
            self::writeReceipt($receiptPath, $final);
            return $final;
        } finally {
            $query = $db->prepare('SELECT RELEASE_LOCK(?)');
            $query->execute([$lock]);
        }
    }

    private static function writeReceipt(string $path, array $receipt): void
    {
        $encoded = json_encode($receipt, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        if (file_put_contents($path, $encoded, LOCK_EX) === false) {
            throw new RuntimeException('Initialization receipt could not be written');
        }
        @chmod($path, 0600);
        if (hash('sha256', (string) file_get_contents($path)) !== hash('sha256', $encoded)) {
            throw new RuntimeException('Initialization receipt readback failed');
        }
    }
}
