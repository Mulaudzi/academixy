<?php
if (PHP_SAPI !== 'cli') exit(1);
putenv('APP_ENV=local');
$root = dirname(__DIR__, 2);
require $root . '/api/config/environment.php';
$port = filter_var(getenv('DB_PORT'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1024, 'max_range' => 65535]]);
if (getenv('DB_HOST') !== '127.0.0.1' || $port === false || getenv('DB_NAME') !== 'academixy_local_acceptance' || getenv('DB_USERNAME') !== 'academixy_local') {
    throw new RuntimeException('The isolated local bootstrap requires its generated database settings.');
}
$state = $root . '/storage/local';
$admin = json_decode(file_get_contents($state . '/database-admin.json'), true);
$dsn = 'mysql:host=127.0.0.1;port=' . $port . ';charset=utf8mb4';
$options = [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION];
try {
    $db = new PDO($dsn, 'root', $admin['password'], $options);
} catch (PDOException $e) {
    if (is_file($state . '/initialized.json')) throw $e;
    $db = new PDO($dsn, 'root', '', $options);
    foreach ($db->query("SELECT User, Host FROM mysql.user WHERE User = 'root' AND Host IN ('localhost', '127.0.0.1', '::1')")->fetchAll(PDO::FETCH_ASSOC) as $account) {
        $db->exec('ALTER USER ' . $db->quote($account['User']) . '@' . $db->quote($account['Host']) . ' IDENTIFIED BY ' . $db->quote($admin['password']));
    }
    foreach ($db->query("SELECT Host FROM mysql.user WHERE User = '' AND Host IN ('localhost', '127.0.0.1', '::1')")->fetchAll(PDO::FETCH_COLUMN) as $host) {
        $db->exec("DROP USER ''@" . $db->quote($host));
    }
}
$db->exec('CREATE DATABASE IF NOT EXISTS academixy_local_acceptance CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
$db->exec("CREATE USER IF NOT EXISTS 'academixy_local'@'127.0.0.1' IDENTIFIED BY " . $db->quote(getenv('DB_PASSWORD')));
$db->exec("ALTER USER 'academixy_local'@'127.0.0.1' IDENTIFIED BY " . $db->quote(getenv('DB_PASSWORD')));
$db->exec("GRANT ALL PRIVILEGES ON academixy_local_acceptance.* TO 'academixy_local'@'127.0.0.1'");
$db->exec('USE academixy_local_acceptance');
if (is_file($state . '/initialized.json')) {
    $receipt = json_decode(file_get_contents($state . '/initialized.json'), true, 512, JSON_THROW_ON_ERROR);
    $expectedHash = hash_file('sha256', $root . '/api/database/canonical-manifest.json');
    if (($receipt['database'] ?? null) !== 'academixy_local_acceptance' || ($receipt['schema_sha256'] ?? null) !== $expectedHash || !is_file($state . '/test-accounts.json')) {
        throw new RuntimeException('Existing local bootstrap receipt does not match this canonical acceptance environment.');
    }
    $markerExists = (int) $db->query("SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='checkpoint_environment'")->fetchColumn() === 1;
    if (!$markerExists) {
        $runId = (new DateTimeImmutable((string) $receipt['created_at']))->setTimezone(new DateTimeZone('UTC'))->format('Ymd\\THis\\Z');
        $db->exec('CREATE TABLE checkpoint_environment(run_id VARCHAR(100) PRIMARY KEY,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
        $db->prepare('INSERT INTO checkpoint_environment(run_id) VALUES(?)')->execute([$runId]);
    }
    echo "Existing local database retained; schema and fixtures were not reapplied.\n";
    exit;
}
if ($db->query('SHOW TABLES')->fetchColumn() !== false) {
    throw new RuntimeException('Local tables already exist without a completed bootstrap receipt. Inspect them before proceeding; nothing was dropped.');
}
putenv('ACADEMIXY_CHECKPOINT=isolated-synthetic-v1');
require $root . '/api/database/CanonicalMigrator.php';
$canonical = CanonicalMigrator::apply($db);
$school = $db->prepare('INSERT INTO schools (name, code, email, subscription_tier, school_code, school_type) VALUES (?, ?, ?, ?, ?, ?)');
$school->execute(['Academixy Local Test School', 'LOCAL001', 'school@academixy.local.test', 'legacy', substr(bin2hex(random_bytes(7)), 0, 13), 'combined']);
$schoolId = $db->lastInsertId();
$password = bin2hex(random_bytes(12));
$accounts = [];
foreach (['admin', 'teacher', 'developer', 'master', 'student', 'parent'] as $role) {
    $email = $role . '@academixy.local.test';
    $insert = $db->prepare("INSERT INTO users (email, password, first_name, last_name, school_id, status, user_code) VALUES (?, ?, ?, 'Local Test', ?, 'active', ?)");
    $insert->execute([$email, password_hash($password, PASSWORD_DEFAULT), ucfirst($role), $schoolId, substr(bin2hex(random_bytes(7)), 0, 13)]);
    $userId = $db->lastInsertId();
    $db->exec("INSERT INTO user_roles (user_id, role_id) SELECT " . (int)$userId . ", id FROM roles WHERE role_name = " . $db->quote($role));
    $accounts[] = ['email' => $email, 'role' => $role, 'password' => $password];
}
$db->exec('INSERT IGNORE INTO user_school_access(user_id,school_id,is_primary) SELECT id,school_id,1 FROM users WHERE school_id IS NOT NULL');
$runId = gmdate('Ymd\\THis\\Z');
$db->exec('CREATE TABLE checkpoint_environment(run_id VARCHAR(100) PRIMARY KEY,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
$db->prepare('INSERT INTO checkpoint_environment(run_id) VALUES(?)')->execute([$runId]);
file_put_contents($state . '/test-accounts.json', json_encode($accounts, JSON_PRETTY_PRINT), LOCK_EX);
$receipt = ['created_at' => gmdate('c'), 'run_id' => $runId, 'database' => 'academixy_local_acceptance', 'schema_file' => 'api/database/canonical-manifest.json', 'schema_sha256' => hash_file('sha256', $root . '/api/database/canonical-manifest.json'), 'demo_section_imported' => false, 'table_count' => (int)$db->query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='academixy_local_acceptance'")->fetchColumn(), 'additional_migrations' => count($canonical['migrations']), 'schema_fingerprint' => $canonical['schema_fingerprint'], 'note' => 'Fresh canonical synthetic acceptance database. Production acceptance remains separate.'];
file_put_contents($state . '/initialized.json', json_encode($receipt, JSON_PRETTY_PRINT), LOCK_EX);
echo "Local baseline schema and synthetic accounts created. No production database was contacted.\n";
