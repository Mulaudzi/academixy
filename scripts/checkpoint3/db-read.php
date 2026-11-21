<?php
// CLI-only verification bridge; never a web SQL endpoint or a simulated result.
if (PHP_SAPI !== 'cli' || getenv('APP_ENV') !== 'local' || getenv('ACADEMIXY_CHECKPOINT') !== 'isolated-synthetic-v1') exit(78);
require dirname(__DIR__, 2) . '/api/config/db.php';
try {
    $db = getDB();
    if ($db->query('SELECT DATABASE()')->fetchColumn() !== 'academixy_local_checkpoint') throw new RuntimeException();
    $marker = $db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn();
    if ($marker !== getenv('CHECKPOINT_RUN')) throw new RuntimeException();
    $input = json_decode(stream_get_contents(STDIN), true, 512, JSON_THROW_ON_ERROR);
    $sql = trim($input['query'] ?? '');
    if (!preg_match('/^SELECT\b/i', $sql) || preg_match('/;|\b(?:OUTFILE|DUMPFILE|SLEEP|BENCHMARK|FOR\s+UPDATE|LOCK)\b/i', $sql)) throw new RuntimeException();
    $db->exec('SET TRANSACTION READ ONLY');
    $db->beginTransaction();
    $q = $db->prepare($sql); $q->execute($input['params'] ?? []);
    $rows = $q->fetchAll(PDO::FETCH_ASSOC); $db->rollBack();
    echo json_encode(['success'=>true,'data'=>$rows], JSON_THROW_ON_ERROR);
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    fwrite(STDERR, "Synthetic database readback failed\n"); exit(1);
}
