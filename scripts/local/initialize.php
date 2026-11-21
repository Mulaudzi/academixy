<?php
if (PHP_SAPI !== 'cli') exit(1);
putenv('APP_ENV=local');
$root = dirname(__DIR__, 2);
require $root . '/api/config/environment.php';
if (getenv('DB_HOST') !== '127.0.0.1' || getenv('DB_PORT') !== '3318' || getenv('DB_NAME') !== 'academixy_local' || getenv('DB_USERNAME') !== 'academixy_local') {
    throw new RuntimeException('The isolated local bootstrap requires its generated database settings.');
}
$state = $root . '/storage/local';
$admin = json_decode(file_get_contents($state . '/database-admin.json'), true);
$dsn = 'mysql:host=127.0.0.1;port=3318;charset=utf8mb4';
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
$db->exec('CREATE DATABASE IF NOT EXISTS academixy_local CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
$db->exec("CREATE USER IF NOT EXISTS 'academixy_local'@'127.0.0.1' IDENTIFIED BY " . $db->quote(getenv('DB_PASSWORD')));
$db->exec("ALTER USER 'academixy_local'@'127.0.0.1' IDENTIFIED BY " . $db->quote(getenv('DB_PASSWORD')));
$db->exec("GRANT ALL PRIVILEGES ON academixy_local.* TO 'academixy_local'@'127.0.0.1'");
$db->exec('USE academixy_local');
if (is_file($state . '/initialized.json')) {
    echo "Existing local database retained; schema and fixtures were not reapplied.\n";
    exit;
}
if ($db->query('SHOW TABLES')->fetchColumn() !== false) {
    throw new RuntimeException('Local tables already exist without a completed bootstrap receipt. Inspect them before proceeding; nothing was dropped.');
}
$schema = file_get_contents($root . '/api/database/schema.sql');
// Exclude the repository's known-password demo fixtures. Create private local fixtures below.
$schema = substr($schema, 0, strpos($schema, '-- DEMO DATA'));
$db->exec($schema);
$school = $db->prepare('INSERT INTO schools (name, code, email, subscription_tier) VALUES (?, ?, ?, ?)');
$school->execute(['Academixy Local Test School', 'LOCAL001', 'school@academixy.local.test', 'legacy']);
$schoolId = $db->lastInsertId();
$password = bin2hex(random_bytes(12));
$accounts = [];
foreach (['admin', 'teacher', 'developer', 'master', 'student', 'parent'] as $role) {
    $email = $role . '@academixy.local.test';
    $insert = $db->prepare("INSERT INTO users (email, password, first_name, last_name, school_id, status) VALUES (?, ?, ?, 'Local Test', ?, 'active')");
    $insert->execute([$email, password_hash($password, PASSWORD_DEFAULT), ucfirst($role), $schoolId]);
    $userId = $db->lastInsertId();
    $db->exec("INSERT INTO user_roles (user_id, role_id) SELECT " . (int)$userId . ", id FROM roles WHERE role_name = " . $db->quote($role));
    $accounts[] = ['email' => $email, 'role' => $role, 'password' => $password];
}
file_put_contents($state . '/test-accounts.json', json_encode($accounts, JSON_PRETTY_PRINT), LOCK_EX);
$receipt = ['created_at' => gmdate('c'), 'database' => 'academixy_local', 'schema_file' => 'api/database/schema.sql', 'schema_sha256' => hash_file('sha256', $root . '/api/database/schema.sql'), 'demo_section_imported' => false, 'table_count' => (int)$db->query("SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='academixy_local'")->fetchColumn(), 'additional_migrations' => [], 'note' => 'Base-schema test environment only. Production migrations and feature acceptance remain separate.'];
file_put_contents($state . '/initialized.json', json_encode($receipt, JSON_PRETTY_PRINT), LOCK_EX);
echo "Local baseline schema and synthetic accounts created. No production database was contacted.\n";
