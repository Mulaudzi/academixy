<?php
if (PHP_SAPI !== 'cli') exit(1);
$state = dirname(__DIR__, 2) . '/storage/local';
$admin = json_decode(file_get_contents($state . '/database-admin.json'), true);
$db = new PDO('mysql:host=127.0.0.1;port=3318', 'root', $admin['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);
$db->exec('SHUTDOWN');
