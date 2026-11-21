<?php
if (PHP_SAPI !== 'cli') exit(1);
putenv('APP_ENV=local');
require dirname(__DIR__, 2) . '/api/config/db.php';
$db = getDB();
$database = $db->query('SELECT DATABASE()')->fetchColumn();
if (!is_string($database) || !preg_match('/^academixy_local(?:_[a-z0-9]+)?$/', $database)) throw new RuntimeException('Unexpected database.');
if ($database !== 'academixy_local') {
    $marker = $db->query("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='checkpoint_environment'")->fetchColumn();
    if ((int) $marker !== 1 || !preg_match('/^\d{8}T\d{6}Z$/', (string) $db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn())) {
        throw new RuntimeException('Portable database lacks an isolated checkpoint marker.');
    }
}
$before = (int)$db->query('SELECT COUNT(*) FROM schools')->fetchColumn();
$db->beginTransaction();
$db->exec("INSERT INTO schools (name, code) VALUES ('Local transaction probe', 'PROBE" . bin2hex(random_bytes(6)) . "')");
if ((int)$db->query('SELECT COUNT(*) FROM schools')->fetchColumn() !== $before + 1) throw new RuntimeException('Write readback failed.');
$db->rollBack();
if ((int)$db->query('SELECT COUNT(*) FROM schools')->fetchColumn() !== $before) throw new RuntimeException('Rollback failed.');
echo "PASS: isolated database selection, write/readback and transaction rollback.\n";
