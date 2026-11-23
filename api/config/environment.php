<?php
/** Load private server configuration. Local runs never load the production .env. */
function loadAcademixyEnvironment(): void {
    $local = getenv('APP_ENV') === 'local';
    $authoritativeFile = false;
    if ($local) {
        $path = dirname(__DIR__) . '/.env.local';
    } else {
        $pointer = __DIR__ . '/environment.path';
        if (is_file($pointer)) {
            $path = trim((string) file_get_contents($pointer));
            $authoritativeFile = true;
            if (!str_starts_with($path, '/') || str_contains($path, "\0") || preg_match('/[\r\n]/', $path)) {
                throw new RuntimeException('Invalid private environment path pointer.');
            }
        } else {
            $path = getenv('ACADEMIXY_ENV_FILE') ?: '';
        }
        if ($path === '') $path = dirname(__DIR__, 3) . '/academixy-private-config/api.env';
        $publicRoot = realpath(dirname(__DIR__, 2));
        $resolved = realpath($path);
        if ($resolved !== false && $publicRoot !== false) {
            $normalizedPath = rtrim(str_replace('\\', '/', $resolved), '/');
            $normalizedPublic = rtrim(str_replace('\\', '/', $publicRoot), '/');
            if ($normalizedPath === $normalizedPublic || str_starts_with($normalizedPath, $normalizedPublic . '/')) {
                throw new RuntimeException('Production environment file must be outside the public document root.');
            }
        }
    }
    if (!is_file($path)) {
        if ($local || $authoritativeFile) {
            throw new RuntimeException($local
                ? 'Missing api/.env.local. Run scripts/local/start.ps1 first.'
                : 'Missing private environment file selected by pointer.');
        }
        return; // Hosting may supply environment variables directly.
    }
    foreach (file($path, FILE_IGNORE_NEW_LINES) as $line) {
        $line = trim($line);
        if ($line === '' || $line[0] === '#' || $line[0] === ';') continue;
        if (!preg_match('/^([A-Z][A-Z0-9_]*)=(.*)$/', $line, $parts)) {
            throw new RuntimeException('Invalid environment configuration line.');
        }
        $value = trim($parts[2]);
        if (strlen($value) >= 2 && (($value[0] === '"' && substr($value, -1) === '"') || ($value[0] === "'" && substr($value, -1) === "'"))) {
            $value = substr($value, 1, -1);
        }
        if ($local || $authoritativeFile || getenv($parts[1]) === false) {
            putenv($parts[1] . '=' . $value);
        }
    }
    if ($local && (getenv('APP_ENV') !== 'local' || !in_array(getenv('DB_HOST'), ['127.0.0.1', 'localhost', '::1'], true) || !preg_match('/^academixy_local(?:_[a-z0-9]+)?$/', getenv('DB_NAME') ?: ''))) {
        throw new RuntimeException('Local configuration must use a loopback database named academixy_local or academixy_local_<suffix>.');
    }
}

loadAcademixyEnvironment();
