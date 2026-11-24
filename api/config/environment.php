<?php
/** Reject every host except the dedicated staging origin. */
function assertAcademixyStagingRequestHost(string $host): void {
    if (!hash_equals('staging.academixy.com', strtolower(trim($host)))) {
        throw new RuntimeException('Staging request host is not authorized.');
    }
}

/** Load private server configuration. Local runs never load the production .env. */
function loadAcademixyEnvironment(): void {
    $local = getenv('APP_ENV') === 'local';
    $staging = getenv('APP_ENV') === 'staging';
    $stagingMarker = __DIR__ . '/staging.required';
    $stagingPackage = is_file($stagingMarker);
    if ($stagingPackage && !hash_equals("hosted-synthetic-staging-v1\n", (string) file_get_contents($stagingMarker))) {
        throw new RuntimeException('Invalid staging package intent marker.');
    }
    if ($stagingPackage && PHP_SAPI !== 'cli') {
        assertAcademixyStagingRequestHost((string) ($_SERVER['HTTP_HOST'] ?? ''));
    }
    $stagingIntent = $staging || $stagingPackage;
    $authoritativeFile = false;
    $loadedKeys = [];
    if ($local) {
        $path = dirname(__DIR__) . '/.env.local';
    } else {
        $pointer = __DIR__ . '/environment.path';
        if (is_file($pointer)) {
            $path = trim((string) file_get_contents($pointer));
            $authoritativeFile = true;
            $normalizedPointerPath = str_replace('\\', '/', $path);
            $absolutePointerPath = str_starts_with($normalizedPointerPath, '/') || preg_match('/^[A-Za-z]:\//D', $normalizedPointerPath) === 1;
            if (!$absolutePointerPath || str_contains($path, "\0") || preg_match('/[\r\n]/', $path)) {
                throw new RuntimeException('Invalid private environment path pointer.');
            }
        } else {
            if ($stagingIntent) {
                throw new RuntimeException('Staging requires an explicit private environment path pointer.');
            }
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
        $loadedKeys[$parts[1]] = true;
    }
    if ($local && (getenv('APP_ENV') !== 'local' || !in_array(getenv('DB_HOST'), ['127.0.0.1', 'localhost', '::1'], true) || !preg_match('/^academixy_local(?:_[a-z0-9]+)?$/', getenv('DB_NAME') ?: ''))) {
        throw new RuntimeException('Local configuration must use a loopback database named academixy_local or academixy_local_<suffix>.');
    }
    if ($stagingIntent || getenv('APP_ENV') === 'staging') {
        if (!$authoritativeFile) {
            throw new RuntimeException('Staging requires an explicit private environment path pointer.');
        }
        assertAcademixyStagingEnvironment($publicRoot ?: false, $loadedKeys);
    }
}

/** Staging is a separate synthetic application, never a production fallback. */
function assertAcademixyStagingEnvironment(string|false $publicRoot, array $loadedKeys): void {
    $origin = 'https://staging.academixy.com';
    $mandatory = [
        'APP_ENV', 'ACADEMIXY_CHECKPOINT', 'APP_URL', 'FRONTEND_URL', 'API_URL', 'API_MOUNT_PATH',
        'DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USERNAME', 'DB_PASSWORD', 'JWT_SECRET', 'AUTH_FLOW_SECRET',
        'AUTH_ISSUER', 'AUTH_CLIENT_ID', 'AUTH_REDIRECT_URI', 'INVOICES_INTEGRATION_ENABLED',
        'INVOICES_INTEGRATION_BASE_URL', 'INVOICES_INTEGRATION_CALLBACK_URI', 'MAIL_TRANSPORT',
        'MAIL_CAPTURE_PATH', 'SMTP_FROM_EMAIL', 'MEDIA_PUBLIC_URL', 'PRIVATE_UPLOAD_PATH',
        'ACADEMIXY_STAGE_SENTINEL_FILE', 'ACADEMIXY_STAGE_SENTINEL_SHA256',
        'FINANCE_MODULE_ENABLED', 'PAYROLL_MODULE_ENABLED', 'MESSAGING_MODULE_ENABLED',
    ];
    $missing = array_values(array_filter($mandatory, static fn(string $name): bool => !isset($loadedKeys[$name])));
    if ($missing !== []) {
        throw new RuntimeException('Staging private environment is missing required keys: ' . implode(', ', $missing) . '.');
    }
    $exact = [
        'APP_ENV' => 'staging',
        'ACADEMIXY_CHECKPOINT' => 'hosted-synthetic-staging-v1',
        'APP_URL' => $origin,
        'FRONTEND_URL' => $origin,
        'API_URL' => $origin . '/api',
        'API_MOUNT_PATH' => '/api',
        'AUTH_ISSUER' => 'https://invoices.ieosuia.com/staging/identity',
        'AUTH_CLIENT_ID' => 'academixy-staging-web',
        'AUTH_REDIRECT_URI' => $origin . '/api/auth/ieosuia/callback',
        'INVOICES_INTEGRATION_BASE_URL' => 'https://invoices.ieosuia.com/staging/api',
        'INVOICES_INTEGRATION_CALLBACK_URI' => $origin . '/api/integrations/invoices/callback',
        'MEDIA_PUBLIC_URL' => $origin . '/api/uploads',
        'MAIL_TRANSPORT' => 'log',
        'FINANCE_MODULE_ENABLED' => 'false',
        'PAYROLL_MODULE_ENABLED' => 'false',
        'MESSAGING_MODULE_ENABLED' => 'false',
    ];
    foreach ($exact as $name => $expected) {
        if (!hash_equals($expected, (string) (getenv($name) ?: ''))) {
            throw new RuntimeException("Invalid staging configuration: {$name}.");
        }
    }
    if (!preg_match('/^(?:[a-z0-9]+_)?academixy_stage_[a-z0-9]{8,16}$/D', (string) getenv('DB_NAME'))
        || !preg_match('/^(?:[a-z0-9]+_)?academixy_stage_[a-z0-9]{4,16}$/D', (string) getenv('DB_USERNAME'))) {
        throw new RuntimeException('Staging requires a dedicated synthetic database and database user.');
    }
    if (trim((string) (getenv('DB_HOST') ?: '')) === '' || strlen((string) (getenv('DB_PASSWORD') ?: '')) < 24) {
        throw new RuntimeException('Staging requires a dedicated database host and strong database credential.');
    }
    foreach (['JWT_SECRET', 'AUTH_FLOW_SECRET'] as $name) {
        if (strlen((string) (getenv($name) ?: '')) < 64) throw new RuntimeException("Invalid staging secret: {$name}.");
    }
    if (filter_var(getenv('INVOICES_INTEGRATION_ENABLED') ?: 'false', FILTER_VALIDATE_BOOLEAN)) {
        foreach (['INVOICES_INTEGRATION_CLIENT_ID', 'INVOICES_INTEGRATION_CLIENT_SECRET', 'INVOICES_INTEGRATION_STATE_KEY'] as $name) {
            if (!isset($loadedKeys[$name])) throw new RuntimeException("Enabled staging Invoices integration is missing private key: {$name}.");
        }
        if (!hash_equals('academixy-invoices-staging-v1', (string) getenv('INVOICES_INTEGRATION_CLIENT_ID'))
            || !preg_match('/^[a-f0-9]{64}$/D', (string) getenv('INVOICES_INTEGRATION_STATE_KEY'))
            || strlen((string) (getenv('INVOICES_INTEGRATION_CLIENT_SECRET') ?: '')) < 32) {
            throw new RuntimeException('Enabled staging Invoices integration requires isolated confidential credentials.');
        }
    }
    foreach (['PRIVATE_UPLOAD_PATH', 'MAIL_CAPTURE_PATH'] as $name) {
        $path = (string) (getenv($name) ?: '');
        $normalizedPath = str_replace('\\', '/', $path);
        $absolute = str_starts_with($normalizedPath, '/') || preg_match('/^[A-Za-z]:\//D', $normalizedPath) === 1;
        if ($path === '' || !$absolute || !is_dir($path) || !is_writable($path) || is_link($path)) {
            throw new RuntimeException("Staging requires an absolute private path: {$name}.");
        }
        if ($publicRoot !== false) {
            $normalizedPath = rtrim(str_replace('\\', '/', (string) realpath($path)), '/');
            $normalizedPublic = rtrim(str_replace('\\', '/', $publicRoot), '/');
            if ($normalizedPath === $normalizedPublic || str_starts_with($normalizedPath, $normalizedPublic . '/')) {
                throw new RuntimeException("Staging private path is inside the public root: {$name}.");
            }
        }
    }
    $sentinel = (string) (getenv('ACADEMIXY_STAGE_SENTINEL_FILE') ?: '');
    $sentinelHash = (string) (getenv('ACADEMIXY_STAGE_SENTINEL_SHA256') ?: '');
    if ($sentinel === '' || !is_file($sentinel) || !preg_match('/^[a-f0-9]{64}$/D', $sentinelHash)
        || !hash_equals($sentinelHash, hash_file('sha256', $sentinel))) {
        throw new RuntimeException('Staging sentinel verification failed.');
    }
    if ($publicRoot !== false) {
        $realSentinel = str_replace('\\', '/', (string) realpath($sentinel));
        $normalizedPublic = rtrim(str_replace('\\', '/', $publicRoot), '/');
        if ($realSentinel === $normalizedPublic || str_starts_with($realSentinel, $normalizedPublic . '/')) {
            throw new RuntimeException('Staging sentinel must remain outside the public root.');
        }
    }
}

loadAcademixyEnvironment();
