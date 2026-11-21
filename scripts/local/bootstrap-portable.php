<?php
/** Bootstrap a fresh, loopback-only canonical database for portable local runs. */
if (PHP_SAPI !== 'cli' || getenv('APP_ENV') !== 'local' || getenv('ACADEMIXY_CHECKPOINT') !== 'isolated-synthetic-v1') {
    throw new RuntimeException('Isolated synthetic local scope required.');
}

$root = dirname(__DIR__, 2);
$name = getenv('DB_NAME') ?: '';
$host = getenv('DB_HOST') ?: '';
$port = (int) getenv('DB_PORT');
$artifactDir = getenv('CHECKPOINT_ARTIFACT_DIR') ?: '';
if ($host !== '127.0.0.1' || $port < 1024 || !preg_match('/^academixy_local_[a-z0-9]+$/', $name)) {
    throw new RuntimeException('Fresh loopback database in the academixy_local namespace required.');
}
if (!is_dir($artifactDir)) throw new RuntimeException('Existing checkpoint artifact directory required.');

$options = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false];
$admin = new PDO("mysql:host={$host};port={$port};charset=utf8mb4", getenv('DB_USERNAME') ?: 'root', getenv('DB_PASSWORD') ?: '', $options);
$quoted = '`' . str_replace('`', '``', $name) . '`';
$exists = $admin->prepare('SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?');
$exists->execute([$name]);
if ($exists->fetchColumn()) throw new RuntimeException('Target database already exists; nothing changed.');
$admin->exec("CREATE DATABASE {$quoted} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");

$db = new PDO("mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4", getenv('DB_USERNAME') ?: 'root', getenv('DB_PASSWORD') ?: '', $options);
require $root . '/api/database/CanonicalMigrator.php';
$canonical = CanonicalMigrator::apply($db);
$run = getenv('CHECKPOINT_RUN') ?: gmdate('Ymd\\THis\\Z');
$db->prepare("INSERT INTO schools(name,code,email,subscription_tier,school_code,school_type) VALUES('Synthetic Portable School','PORTABLE001','school@academixy.local.test','legacy',?,'combined')")
    ->execute([substr(bin2hex(random_bytes(7)), 0, 13)]);
$school = (int) $db->lastInsertId();
$accounts = [];
$password = bin2hex(random_bytes(20));
foreach (['admin', 'teacher', 'developer', 'master', 'student', 'parent'] as $role) {
    $email = $role . '@academixy.local.test';
    $insert = $db->prepare("INSERT INTO users(email,password,first_name,last_name,school_id,status,user_code) VALUES(?,?,?,'Portable Fixture',?,'active',?)");
    $insert->execute([$email, password_hash($password, PASSWORD_DEFAULT), ucfirst($role), $school, substr(bin2hex(random_bytes(7)), 0, 13)]);
    $userId = (int) $db->lastInsertId();
    $db->prepare('INSERT INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE role_name=?')->execute([$userId, $role]);
    $accounts[] = ['email' => $email, 'role' => $role, 'password' => $password];
}
$db->exec('INSERT IGNORE INTO user_school_access(user_id,school_id,is_primary) SELECT id,school_id,1 FROM users WHERE school_id IS NOT NULL');
$db->exec('CREATE TABLE checkpoint_environment(run_id VARCHAR(100) PRIMARY KEY,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
$db->prepare('INSERT INTO checkpoint_environment(run_id) VALUES(?)')->execute([$run]);

$accountsPath = $root . '/storage/local/test-accounts.json';
if (is_file($accountsPath)) throw new RuntimeException('Existing private account fixture receipt refused; database retained for review.');
file_put_contents($accountsPath, json_encode($accounts, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR), LOCK_EX);
$receipt = [
    'status' => 'PASS', 'synthetic' => true, 'run' => $run, 'database' => $name,
    'database_version' => $db->query('SELECT VERSION()')->fetchColumn(),
    'tables' => count($db->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN)),
    'migrations' => count($canonical['migrations']), 'schema_fingerprint' => $canonical['schema_fingerprint'],
];
file_put_contents($artifactDir . '/bootstrap.json', json_encode($receipt, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR), LOCK_EX);
echo json_encode($receipt, JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR) . "\n";
