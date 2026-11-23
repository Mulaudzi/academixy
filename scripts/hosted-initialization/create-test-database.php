<?php

if (PHP_SAPI !== 'cli') {
    exit(78);
}

$port = (int) (getenv('ACADEMIXY_HOSTED_TEST_DB_PORT') ?: 33089);
$database = (string) (getenv('ACADEMIXY_HOSTED_TEST_DB_NAME') ?: '');
$username = (string) (getenv('ACADEMIXY_HOSTED_TEST_DB_ADMIN_USER') ?: 'root');
$password = (string) (getenv('ACADEMIXY_HOSTED_TEST_DB_ADMIN_PASSWORD') ?: '');

if ($port < 1 || $port > 65535) {
    throw new RuntimeException('Invalid test database port');
}
if (!preg_match('/^academixy_hosted_executor_test_[a-z0-9]{8,32}$/D', $database)) {
    throw new RuntimeException('A fresh allowlisted hosted-executor test database is required');
}

$db = new PDO(
    "mysql:host=127.0.0.1;port={$port};charset=utf8mb4",
    $username,
    $password,
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]
);
$check = $db->prepare('SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?');
$check->execute([$database]);
if ($check->fetchColumn()) {
    throw new RuntimeException('Existing test database refused');
}
$db->exec("CREATE DATABASE `{$database}` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");

echo json_encode([
    'status' => 'CREATED',
    'database' => $database,
    'scope' => 'Fresh isolated synthetic hosted-migration rehearsal target; retained after the test.',
], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES), "\n";
