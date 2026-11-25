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
$requestedPort = getenv('ACADEMIXY_LOCAL_DB_PORT');
if ($requestedPort !== false && $requestedPort !== '') {
    $port = filter_var($requestedPort, FILTER_VALIDATE_INT, ['options' => ['min_range' => 1024, 'max_range' => 65535]]);
    if ($port === false) throw new RuntimeException('Invalid isolated local database port.');
    $configuration = (string) file_get_contents($path);
    if (preg_match_all('/^DB_PORT=.*$/m', $configuration) !== 1) throw new RuntimeException('Local configuration must contain exactly one DB_PORT setting.');
    $configuration = preg_replace('/^DB_PORT=.*$/m', 'DB_PORT=' . $port, $configuration, 1);
    $temporary = $path . '.tmp-' . bin2hex(random_bytes(6));
    if (file_put_contents($temporary, $configuration, LOCK_EX) === false || !rename($temporary, $path)) {
        @unlink($temporary);
        throw new RuntimeException('Unable to update the isolated local database port.');
    }
}
if (!file_exists($root . '/.env.local')) {
    file_put_contents($root . '/.env.local', "VITE_API_BASE_URL=/api\n", LOCK_EX);
}
if (!file_exists($state . '/database-admin.json')) {
    file_put_contents($state . '/database-admin.json', json_encode(['password' => bin2hex(random_bytes(32))], JSON_PRETTY_PRINT), LOCK_EX);
}
echo "Private local configuration is ready.\n";
