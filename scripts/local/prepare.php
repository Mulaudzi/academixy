<?php
// CLI-only preparation. Never reads production credentials.
if (PHP_SAPI !== 'cli') exit(1);
$root = dirname(__DIR__, 2);
$state = $root . '/storage/local';
if (!is_dir($state)) mkdir($state, 0700, true);
$path = $root . '/api/.env.local';
if (!file_exists($path)) {
    $template = file_get_contents($root . '/api/.env.local.example');
    $template = preg_replace_callback('/GENERATED_BY_LOCAL_SETUP/', fn() => bin2hex(random_bytes(32)), $template);
    file_put_contents($path, $template, LOCK_EX);
}
if (!file_exists($root . '/.env.local')) {
    file_put_contents($root . '/.env.local', "VITE_API_BASE_URL=/api\n", LOCK_EX);
}
if (!file_exists($state . '/database-admin.json')) {
    file_put_contents($state . '/database-admin.json', json_encode(['password' => bin2hex(random_bytes(32))], JSON_PRETTY_PRINT), LOCK_EX);
}
echo "Private local configuration is ready.\n";
