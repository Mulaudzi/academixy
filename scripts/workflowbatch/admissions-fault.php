<?php
// Reviewed synthetic-only fault: no canonical migration or production endpoint.
if (PHP_SAPI !== 'cli' || getenv('APP_ENV') !== 'local' || getenv('ACADEMIXY_CHECKPOINT') !== 'isolated-synthetic-v1') exit(78);
require dirname(__DIR__, 2) . '/api/config/db.php';
require dirname(__DIR__, 2) . '/api/database/CanonicalMigrator.php';
$run = getenv('CHECKPOINT_RUN'); $mode = $argv[1] ?? ''; $id = $argv[2] ?? ''; $auditId = $argv[3] ?? '';
if (!in_array(getenv('DB_HOST'), ['127.0.0.1','localhost','::1'], true) || getenv('DB_NAME') !== 'academixy_local_checkpoint' || !in_array(getenv('DB_PORT'), [false,'','3306'], true) || !preg_match('/^[0-9]{8}T[0-9]{6}Z$/', $run ?: '') || !in_array($mode, ['install','remove'], true) || !ctype_digit($id) || !ctype_digit($auditId)) exit(78);
$db = getDB();
if ($db->query('SELECT DATABASE()')->fetchColumn() !== 'academixy_local_checkpoint' || $db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn() !== $run || !preg_match('/^[0-9]{8}T[0-9]{6}Z$/', $run) || !in_array($mode, ['install','remove'], true) || !ctype_digit($id) || !ctype_digit($auditId)) exit(78);
$contract = json_decode(file_get_contents(dirname(__DIR__, 2) . '/api/database/canonical-baseline.json'), true, 512, JSON_THROW_ON_ERROR);
$schema = CanonicalMigrator::schema($db);
if (($schema['audit_logs'] ?? '') !== ($contract['tables']['audit_logs']['sha256'] ?? null)) exit(78);
$pk = $db->query("SHOW INDEX FROM audit_logs WHERE Key_name='PRIMARY'")->fetchAll(PDO::FETCH_ASSOC);
if (count($pk) !== 1 || $pk[0]['Column_name'] !== 'id' || (int)$pk[0]['Non_unique'] !== 0) exit(78);
$q = $db->prepare('SELECT id,status FROM admissions WHERE id=? AND school_id=1 AND first_name LIKE ?');
$q->execute([(int)$id, 'ADB-' . $run . '-%']); $admission = $q->fetch(PDO::FETCH_ASSOC);
if (!$admission || ($mode === 'install' && $admission['status'] !== 'accepted')) exit(78);
$q = $db->prepare("SELECT id FROM audit_logs WHERE id=? AND entity_type='admissions' AND entity_id=? AND action='admission.status_changed'");
$q->execute([(int)$auditId, (int)$id]); if (!$q->fetchColumn()) exit(78);
// Reuse the target's own existing decision-audit PK: deterministic conflict,
// independent of random log_code generation and of old NULL school_id writes.
$statement = "BEGIN IF NEW.action='admission.enrolled' AND NEW.entity_type='admissions' AND NEW.entity_id=" . (int)$id . " THEN SET NEW.id=" . (int)$auditId . "; END IF; END";
$q = $db->query("SELECT ACTION_STATEMENT FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME='workflow_admission_audit_fault'");
$existing = $q->fetchColumn();
if ($mode === 'install') {
    if ($existing !== false) exit(78);
    $before = CanonicalMigrator::fingerprint($db);
    $db->exec('CREATE TRIGGER workflow_admission_audit_fault BEFORE INSERT ON audit_logs FOR EACH ROW ' . $statement);
    echo json_encode(['installed'=>true,'admission_id'=>(int)$id,'conflict_audit_id'=>(int)$auditId,'before_schema'=>$before,'statement_sha256'=>hash('sha256',$statement)], JSON_THROW_ON_ERROR);
} else {
    if ($existing !== $statement) exit(78); // Never remove an unknown trigger.
    $db->exec('DROP TRIGGER workflow_admission_audit_fault');
    echo json_encode(['removed'=>true,'after_schema'=>CanonicalMigrator::fingerprint($db),'admission_id'=>(int)$id,'conflict_audit_id'=>(int)$auditId], JSON_THROW_ON_ERROR);
}
