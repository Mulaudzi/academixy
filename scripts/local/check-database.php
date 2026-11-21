<?php
if (PHP_SAPI !== 'cli') exit(1);
putenv('APP_ENV=local');
require dirname(__DIR__, 2) . '/api/config/db.php';
$db = getDB();
if ($db->query('SELECT DATABASE()')->fetchColumn() !== 'academixy_local') throw new RuntimeException('Unexpected database.');
$before = (int)$db->query('SELECT COUNT(*) FROM schools')->fetchColumn();
$db->beginTransaction();
$db->exec("INSERT INTO schools (name, code) VALUES ('Local transaction probe', 'PROBE" . bin2hex(random_bytes(6)) . "')");
if ((int)$db->query('SELECT COUNT(*) FROM schools')->fetchColumn() !== $before + 1) throw new RuntimeException('Write readback failed.');
$db->rollBack();
if ((int)$db->query('SELECT COUNT(*) FROM schools')->fetchColumn() !== $before) throw new RuntimeException('Rollback failed.');
echo "PASS: isolated database selection, write/readback and transaction rollback.\n";
