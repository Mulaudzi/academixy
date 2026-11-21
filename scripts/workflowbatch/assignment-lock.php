<?php
// CLI-only transaction barrier. No data writes, schema changes, privilege grants or production configuration.
if (PHP_SAPI !== 'cli' || getenv('APP_ENV') !== 'local' || getenv('ACADEMIXY_CHECKPOINT') !== 'isolated-synthetic-v1' || getenv('DB_NAME') !== 'academixy_local_checkpoint' || !is_readable('/run/secrets/runtime_db_password')) exit(78);
$mode = $argv[1] ?? ''; $id = $argv[2] ?? ''; $tag = $argv[3] ?? ''; $submission = $argv[4] ?? '';
if (!in_array($mode, ['assignment','submission','observe'], true) || !ctype_digit($id) || !str_starts_with($tag, 'AUTO-ASSIGN-' . getenv('CHECKPOINT_RUN') . '-')) exit(78);
try {
    // Same least-privilege user as Apache: observe its own SQL without global PROCESS access.
    $db = new PDO('mysql:host=127.0.0.1;port=3306;dbname=academixy_local_checkpoint;charset=utf8mb4', 'academixy_checkpoint_runtime', trim(file_get_contents('/run/secrets/runtime_db_password')), [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES=>false]);
    if ($db->query('SELECT DATABASE()')->fetchColumn() !== 'academixy_local_checkpoint' || $db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn() !== getenv('CHECKPOINT_RUN')) exit(78);
    $q = $db->prepare('SELECT title FROM assignments WHERE id=?'); $q->execute([$id]); $title = $q->fetchColumn();
    if (!$title || !str_starts_with($title, $tag)) exit(78);
    if ($mode === 'observe') {
        echo json_encode($db->query('SELECT ID,STATE,INFO FROM information_schema.PROCESSLIST WHERE ID<>CONNECTION_ID() AND DB=DATABASE() AND INFO IS NOT NULL')->fetchAll(), JSON_THROW_ON_ERROR); exit;
    }
    $db->beginTransaction();
    if ($mode === 'assignment') { $q = $db->prepare('SELECT id FROM assignments WHERE id=? FOR UPDATE'); $q->execute([$id]); }
    else {
        if (!ctype_digit($submission)) { $db->rollBack(); exit(78); }
        $q = $db->prepare('SELECT id FROM assignment_submissions WHERE id=? AND assignment_id=? FOR UPDATE'); $q->execute([$submission,$id]);
    }
    if (!$q->fetchColumn()) { $db->rollBack(); exit(78); }
    echo "LOCKED\n"; flush(); fgets(STDIN); $db->rollBack(); echo "RELEASED\n";
} catch (Throwable $e) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    fwrite(STDERR, "Synthetic assignment barrier failed\n"); exit(1);
}
