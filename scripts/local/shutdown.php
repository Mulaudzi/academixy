<?php
if (PHP_SAPI !== 'cli') exit(1);
$root = dirname(__DIR__, 2);
$state = $root . '/storage/local';
$admin = json_decode(file_get_contents($state . '/database-admin.json'), true);
putenv('APP_ENV=local');
require $root . '/api/config/environment.php';
$port = filter_var(getenv('DB_PORT'), FILTER_VALIDATE_INT, ['options' => ['min_range' => 1024, 'max_range' => 65535]]);
if (getenv('DB_HOST') !== '127.0.0.1' || $port === false || getenv('DB_NAME') !== 'academixy_local_acceptance') {
    throw new RuntimeException('Refusing to stop a database outside the isolated local Academixy environment.');
}
$db = new PDO('mysql:host=127.0.0.1;port=' . $port, 'root', $admin['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db->exec('SHUTDOWN');
