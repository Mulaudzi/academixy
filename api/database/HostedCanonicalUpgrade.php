<?php
declare(strict_types=1);

require_once __DIR__ . '/CanonicalMigrator.php';

/**
 * One-use, fail-closed hosted upgrade from one exact canonical prefix to another.
 *
 * The caller supplies a short-lived HMAC-signed admission. This class never
 * retries DDL and never rolls it back automatically: an interrupted run is a
 * reviewable incident with its durable private receipt left in place.
 */
final class HostedCanonicalUpgrade
{
    public const OPERATION = 'academixy-hosted-canonical-prefix-upgrade-v1';

    /** Validate the admission, exact ledger, sources and migration preflights
     * without creating a receipt or changing the database. */
    public static function inspectAdmission(PDO $db, array $envelope, string $admissionSecret): array
    {
        $payload = self::verifyAdmission($db, $envelope, $admissionSecret);
        $manifest = CanonicalMigrator::manifest();
        $targetIndex = self::targetIndex($manifest, (string)$payload['through_version']);
        if ((int)$payload['from_count'] < 1 || (int)$payload['from_count'] >= $targetIndex + 1) {
            throw new RuntimeException('Invalid hosted upgrade prefix range');
        }
        $before = self::preflight($db, $manifest, (int)$payload['from_count'], $targetIndex);
        return [
            'status' => 'PREFLIGHT_PASSED_NO_WRITES',
            'admission_id' => $payload['admission_id'],
            'from_count' => $payload['from_count'],
            'through_version' => $payload['through_version'],
            'schema_fingerprint' => $before['schema_fingerprint'],
            'rows_fingerprint' => $before['rows_fingerprint'],
        ];
    }

    public static function execute(PDO $db, array $envelope, string $admissionSecret, string $receiptDirectory): array
    {
        $payload = self::verifyAdmission($db, $envelope, $admissionSecret);
        $manifest = CanonicalMigrator::manifest();
        $targetIndex = self::targetIndex($manifest, (string) $payload['through_version']);
        if ((int) $payload['from_count'] < 1 || (int) $payload['from_count'] >= $targetIndex + 1) {
            throw new RuntimeException('Invalid hosted upgrade prefix range');
        }
        if (!is_dir($receiptDirectory) || !is_writable($receiptDirectory)) {
            throw new RuntimeException('Existing writable private receipt directory required');
        }
        $documentRoot = realpath((string) ($_SERVER['DOCUMENT_ROOT'] ?? '')) ?: '';
        $receiptRoot = realpath($receiptDirectory) ?: '';
        if ($receiptRoot === '' || ($documentRoot !== '' && str_starts_with($receiptRoot, $documentRoot . DIRECTORY_SEPARATOR))) {
            throw new RuntimeException('Upgrade receipts must remain outside the public document root');
        }

        $lock = 'academixy-hosted-upgrade-' . hash('sha256', (string) $payload['database_sha256']);
        $query = $db->prepare('SELECT GET_LOCK(?,0)');
        $query->execute([$lock]);
        if ((int) $query->fetchColumn() !== 1) throw new RuntimeException('Hosted canonical upgrade is already running');

        $receiptPath = $receiptRoot . DIRECTORY_SEPARATOR . $payload['admission_id'] . '.json';
        try {
            if (file_exists($receiptPath)) throw new RuntimeException('Upgrade admission was already used');
            $before = self::preflight($db, $manifest, (int) $payload['from_count'], $targetIndex);
            $backup = self::backupAffectedTables($db, $receiptRoot, (string)$payload['admission_id']);
            $base = [
                'status' => 'STARTED',
                'operation' => self::OPERATION,
                'admission_id' => $payload['admission_id'],
                'source_commit' => $payload['source_commit'],
                'from_count' => $payload['from_count'],
                'through_version' => $payload['through_version'],
                'manifest_sha256' => $payload['manifest_sha256'],
                'before_schema_fingerprint' => $before['schema_fingerprint'],
                'before_rows_fingerprint' => $before['rows_fingerprint'],
                'private_backup' => $backup,
                'started_at' => gmdate('c'),
                'ddl_transactional' => false,
                'automatic_retry' => false,
                'automatic_rollback' => false,
            ];
            self::writeReceipt($receiptPath, $base);

            $results = [];
            for ($index = (int) $payload['from_count']; $index <= $targetIndex; $index++) {
                $entry = $manifest['migrations'][$index];
                $version = (string) $entry['version'];
                $definition = MigrationDefinition::resolve(require __DIR__ . '/' . $entry['file']);
                $db->prepare("INSERT INTO canonical_migration_runs(version,sha256,status) VALUES(?,?,'STARTED')")
                    ->execute([$version, $entry['sha256']]);
                try {
                    if ($definition['preflight']) ($definition['preflight'])($db);
                    ($definition['apply'])($db);
                    if ($version === '20261121_contact_sync') self::restoreContactTimestamps($db, $before['contact_timestamps']);
                    $fingerprint = CanonicalMigrator::fingerprint($db);
                    $db->prepare('INSERT INTO schema_migrations(version,sha256) VALUES(?,?)')->execute([$version, $entry['sha256']]);
                    $db->prepare("UPDATE canonical_migration_runs SET status='APPLIED',step_count=1,finished_at=NOW(),schema_fingerprint=? WHERE version=?")
                        ->execute([$fingerprint, $version]);
                    $results[] = ['version' => $version, 'status' => 'APPLIED'];
                } catch (Throwable $error) {
                    try {
                        $db->prepare("UPDATE canonical_migration_runs SET status='FAILED',finished_at=NOW(),error_code=? WHERE version=?")
                            ->execute([get_class($error), $version]);
                    } catch (Throwable) {
                    }
                    self::writeReceipt($receiptPath, array_merge($base, [
                        'status' => 'FAILED_PARTIAL_DDL_RETAINED',
                        'failed_version' => $version,
                        'error_class' => get_class($error),
                        'finished_at' => gmdate('c'),
                    ]));
                    throw $error;
                }
            }

            try {
                $afterRows = self::rowsFingerprint($db, $before['original_columns']);
                if (!hash_equals($before['rows_fingerprint'], $afterRows)) {
                    throw new RuntimeException('An original application row changed during the canonical prefix upgrade');
                }
                $actual = $db->query('SELECT version,sha256 FROM schema_migrations')->fetchAll(PDO::FETCH_KEY_PAIR);
                $expected = [];
                for ($index = 0; $index <= $targetIndex; $index++) {
                    $entry = $manifest['migrations'][$index];
                    $expected[(string) $entry['version']] = (string) $entry['sha256'];
                }
                ksort($actual, SORT_STRING); ksort($expected, SORT_STRING);
                if ($actual !== $expected) throw new RuntimeException('Hosted migration ledger did not finish at the admitted prefix');

                $final = array_merge($base, [
                    'status' => 'APPLIED_AND_VERIFIED',
                    'migrations' => $results,
                    'after_schema_fingerprint' => CanonicalMigrator::fingerprint($db),
                    'after_rows_fingerprint' => $afterRows,
                    'finished_at' => gmdate('c'),
                ]);
                self::writeReceipt($receiptPath, $final);
                return $final;
            } catch (Throwable $error) {
                self::writeReceipt($receiptPath, array_merge($base, [
                    'status'=>'FAILED_POSTFLIGHT_DDL_RETAINED', 'error_class'=>get_class($error),
                    'migrations'=>$results, 'finished_at'=>gmdate('c'),
                ]));
                throw $error;
            }
        } finally {
            $query = $db->prepare('SELECT RELEASE_LOCK(?)');
            $query->execute([$lock]);
        }
    }

    private static function preflight(PDO $db, array $manifest, int $fromCount, int $targetIndex): array
    {
        $entries = $manifest['migrations'] ?? [];
        foreach (array_slice($entries, $fromCount, $targetIndex - $fromCount + 1) as $entry) {
            foreach (array_merge([$entry['file'] => $entry['sha256']], $entry['dependencies'] ?? []) as $file => $expected) {
                $path = realpath(__DIR__ . '/' . $file);
                if (!$path || !str_starts_with($path, __DIR__ . DIRECTORY_SEPARATOR) || !hash_equals((string) $expected, hash_file('sha256', $path))) {
                    throw new RuntimeException('Migration source checksum drift');
                }
            }
        }
        $actual = $db->query('SELECT version,sha256 FROM schema_migrations')->fetchAll(PDO::FETCH_KEY_PAIR);
        $expected = [];
        for ($index = 0; $index < $fromCount; $index++) {
            $entry = $entries[$index];
            $expected[(string) $entry['version']] = (string) $entry['sha256'];
        }
        ksort($actual, SORT_STRING); ksort($expected, SORT_STRING);
        if ($actual !== $expected) throw new RuntimeException('Hosted database is not at the exact admitted canonical prefix');
        $runs = $db->query('SELECT version,sha256,status FROM canonical_migration_runs ORDER BY started_at,version')->fetchAll(PDO::FETCH_ASSOC);
        if (count($runs) !== $fromCount) throw new RuntimeException('Hosted migration receipt count does not match the admitted prefix');
        foreach ($runs as $run) {
            if (!isset($expected[$run['version']]) || !hash_equals($expected[$run['version']], (string) $run['sha256']) || $run['status'] !== 'APPLIED') {
                throw new RuntimeException('Interrupted, unknown, or inconsistent hosted migration receipt');
            }
        }
        for ($index = $fromCount; $index <= $targetIndex; $index++) {
            $entry = $entries[$index];
            if (($entry['kind'] ?? '') !== 'php') throw new RuntimeException('Hosted prefix upgrade admits PHP migrations only');
            $definition = MigrationDefinition::resolve(require __DIR__ . '/' . $entry['file']);
            if ($definition['preflight']) ($definition['preflight'])($db);
        }
        $columns = self::originalColumns($db);
        return [
            'schema_fingerprint' => CanonicalMigrator::fingerprint($db),
            'original_columns' => $columns,
            'rows_fingerprint' => self::rowsFingerprint($db, $columns),
            'contact_timestamps' => self::contactTimestamps($db),
        ];
    }

    private static function contactTimestamps(PDO $db): array
    {
        if (!in_array('contacts', CanonicalMigrator::tables($db), true)) return [];
        $out = [];
        foreach ($db->query('SELECT id,updated_at FROM contacts ORDER BY id')->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $out[(int) $row['id']] = $row['updated_at'];
        }
        return $out;
    }

    private static function backupAffectedTables(PDO $db, string $directory, string $admissionId): array
    {
        $path = $directory . DIRECTORY_SEPARATOR . $admissionId . '.affected-tables.json';
        $handle = fopen($path, 'x+b');
        if ($handle === false || !flock($handle, LOCK_EX)) throw new RuntimeException('Private affected-table backup could not be created');
        $tables = ['users','schools','contacts','message_templates','schema_migrations','canonical_migration_runs'];
        $available = array_flip(CanonicalMigrator::tables($db));
        $firstTable = true; $rowCount = 0;
        try {
            $header = json_encode(['format'=>1,'operation'=>self::OPERATION,'admission_id'=>$admissionId,'created_at'=>gmdate('c')], JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR);
            if (fwrite($handle, substr($header,0,-1).',"tables":{') === false) throw new RuntimeException('Private backup header write failed');
            foreach ($tables as $table) {
                if (!isset($available[$table])) throw new RuntimeException('Required affected table is absent: '.$table);
                $create = $db->query("SHOW CREATE TABLE `{$table}`")->fetch(PDO::FETCH_NUM)[1] ?? null;
                if (!is_string($create) || $create==='') throw new RuntimeException('Affected table definition is unavailable');
                if (!$firstTable && fwrite($handle, ',')===false) throw new RuntimeException('Private backup separator write failed');
                $firstTable=false;
                $prefix=json_encode($table,JSON_THROW_ON_ERROR).':{"create":'.json_encode($create,JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR).',"rows":[';
                if(fwrite($handle,$prefix)===false)throw new RuntimeException('Private backup table header write failed');
                $firstRow=true;$query=$db->query("SELECT * FROM `{$table}`");
                while($row=$query->fetch(PDO::FETCH_ASSOC)){
                    if(!$firstRow&&fwrite($handle,',')===false)throw new RuntimeException('Private backup row separator write failed');
                    $firstRow=false;$encoded=json_encode($row,JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE|JSON_THROW_ON_ERROR);
                    if(fwrite($handle,$encoded)===false)throw new RuntimeException('Private backup row write failed');
                    $rowCount++;
                }
                if(fwrite($handle,']}')===false)throw new RuntimeException('Private backup table close failed');
            }
            if(fwrite($handle,'}}')===false||!fflush($handle)||(function_exists('fsync')&&!fsync($handle)))throw new RuntimeException('Private backup finalization failed');
        } finally {
            flock($handle,LOCK_UN);fclose($handle);
        }
        @chmod($path,0600);
        json_decode((string)file_get_contents($path),true,512,JSON_THROW_ON_ERROR);
        return ['basename'=>basename($path),'sha256'=>hash_file('sha256',$path),'tables'=>count($tables),'rows'=>$rowCount];
    }

    private static function restoreContactTimestamps(PDO $db, array $timestamps): void
    {
        $statement = $db->prepare('UPDATE contacts SET updated_at=? WHERE id=?');
        foreach ($timestamps as $id => $timestamp) $statement->execute([$timestamp, $id]);
    }

    private static function originalColumns(PDO $db): array
    {
        $out = [];
        foreach (CanonicalMigrator::tables($db) as $table) {
            if (in_array($table, ['schema_migrations','canonical_migration_runs','checkpoint_environment'], true)) continue;
            if (!preg_match('/^[a-z0-9_]+$/', $table)) throw new RuntimeException('Invalid original table snapshot');
            $query = $db->query("SHOW COLUMNS FROM `{$table}`");
            $out[$table] = array_map(static fn(array $row): string => (string) $row['Field'], $query->fetchAll(PDO::FETCH_ASSOC));
        }
        ksort($out);
        return $out;
    }

    private static function rowsFingerprint(PDO $db, array $columnsByTable): string
    {
        $context = hash_init('sha256');
        foreach ($columnsByTable as $table => $columns) {
            if (!preg_match('/^[a-z0-9_]+$/', $table) || !$columns) throw new RuntimeException('Invalid original table snapshot');
            $quoted = array_map(static function (string $column): string {
                if (!preg_match('/^[a-zA-Z0-9_]+$/', $column)) throw new RuntimeException('Invalid original column snapshot');
                return '`' . $column . '`';
            }, $columns);
            hash_update($context, "table\0{$table}\0");
            $statement = $db->query('SELECT ' . implode(',', $quoted) . " FROM `{$table}`");
            $rows = [];
            while ($row = $statement->fetch(PDO::FETCH_ASSOC)) $rows[] = hash('sha256', json_encode($row, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR), true);
            sort($rows, SORT_STRING);
            foreach ($rows as $row) hash_update($context, $row);
        }
        return hash_final($context);
    }

    private static function verifyAdmission(PDO $db, array $envelope, string $secret): array
    {
        if (strlen($secret) < 32 || !isset($envelope['payload'], $envelope['signature']) || !is_array($envelope['payload'])) {
            throw new RuntimeException('Invalid hosted upgrade admission');
        }
        $payload = $envelope['payload'];
        $expected = self::base64Url(hash_hmac('sha256', self::canonicalJson($payload), $secret, true));
        if (!hash_equals($expected, (string) $envelope['signature'])) throw new RuntimeException('Hosted upgrade admission signature failed');
        foreach (['operation','admission_id','issued_at','not_before','expires_at','database_sha256','manifest_sha256','source_commit','from_count','through_version'] as $key) {
            if (!array_key_exists($key, $payload)) throw new RuntimeException('Hosted upgrade admission is incomplete');
        }
        if ($payload['operation'] !== self::OPERATION || !preg_match('/^[0-9a-f-]{36}$/i', (string) $payload['admission_id'])) throw new RuntimeException('Hosted upgrade admission identity failed');
        $now = time();
        if ($now < strtotime((string) $payload['not_before']) || $now > strtotime((string) $payload['expires_at']) || strtotime((string) $payload['issued_at']) > $now + 30) {
            throw new RuntimeException('Hosted upgrade admission is outside its validity window');
        }
        $database = (string) $db->query('SELECT DATABASE()')->fetchColumn();
        if (!hash_equals((string) $payload['database_sha256'], hash('sha256', $database))) throw new RuntimeException('Hosted upgrade database binding failed');
        $manifestPath = __DIR__ . '/canonical-manifest.json';
        if (!is_file($manifestPath) || !hash_equals((string) $payload['manifest_sha256'], hash_file('sha256', $manifestPath))) {
            throw new RuntimeException('Hosted upgrade manifest binding failed');
        }
        if (!preg_match('/^[0-9a-f]{40}$/', (string) $payload['source_commit'])) throw new RuntimeException('Hosted upgrade source commit is invalid');
        return $payload;
    }

    private static function targetIndex(array $manifest, string $version): int
    {
        foreach (($manifest['migrations'] ?? []) as $index => $entry) if (($entry['version'] ?? '') === $version) return $index;
        throw new RuntimeException('Hosted upgrade target is not canonical');
    }

    private static function canonicalJson(array $value): string
    {
        $sort = static function (mixed $item) use (&$sort): mixed {
            if (!is_array($item)) return $item;
            if (!array_is_list($item)) ksort($item, SORT_STRING);
            foreach ($item as $key => $child) $item[$key] = $sort($child);
            return $item;
        };
        return json_encode($sort($value), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR);
    }

    private static function base64Url(string $value): string
    {
        return rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
    }

    private static function writeReceipt(string $path, array $receipt): void
    {
        $encoded = json_encode($receipt, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $handle = fopen($path, file_exists($path) ? 'c+b' : 'x+b');
        if ($handle === false || !flock($handle, LOCK_EX)) throw new RuntimeException('Hosted upgrade receipt could not be locked');
        try {
            ftruncate($handle, 0); rewind($handle);
            if (fwrite($handle, $encoded) !== strlen($encoded) || !fflush($handle) || (function_exists('fsync') && !fsync($handle))) throw new RuntimeException('Hosted upgrade receipt could not be written');
        } finally {
            flock($handle, LOCK_UN); fclose($handle);
        }
        @chmod($path, 0600);
        if (!hash_equals(hash('sha256', $encoded), hash_file('sha256', $path))) throw new RuntimeException('Hosted upgrade receipt readback failed');
    }
}
