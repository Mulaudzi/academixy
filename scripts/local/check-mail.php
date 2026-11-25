<?php
if (PHP_SAPI !== 'cli') exit(1);
putenv('APP_ENV=local');
require dirname(__DIR__, 2) . '/api/config/email.php';
$result = EmailService::getInstance()->send('test@academixy.local.test', 'Local environment capture check', '<p>Synthetic local test. No real recipient.</p>');
if (($result['transport'] ?? '') !== 'synthetic-log' || ($result['delivered'] ?? true) !== false) throw new RuntimeException('Mail was not captured locally.');
echo "PASS: local email capture; no external delivery.\n";
