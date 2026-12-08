<?php
declare(strict_types=1);

// Run from the Academixy account's private Terminal. No writes or web entry point.
if (PHP_SAPI !== 'cli') {
    http_response_code(404);
    exit;
}
ini_set('display_errors', '0');
ini_set('log_errors', '0');

$accountHome = '/home/sxndfomx';
$api = $accountHome.'/public_html/api';
$private = $accountHome.'/academixy-private-config';
$stage = 'verify_private_installation';
try {
    if (realpath(__DIR__) !== $private || is_link(__DIR__) || realpath($api) !== $api
        || !is_file($private.'/api.env') || is_link($private.'/api.env')
        || (fileperms($private) & 0077) !== 0 || (fileperms($private.'/api.env') & 0077) !== 0) {
        throw new RuntimeException('Protected installation required');
    }
    $stage = 'verify_hosted_configuration';
    $pointer = $api.'/config/environment.path';
    if (is_link($pointer) || (is_file($pointer) && trim((string)file_get_contents($pointer)) !== $private.'/api.env')) {
        throw new RuntimeException('Unexpected deployed configuration pointer');
    }
    // Clear inherited configuration. The application loader must resolve the installed private file.
    foreach (array_keys(getenv()) as $name) {
        if (preg_match('/\A(?:APP_|ACADEMIXY_|DB_|AUTH_|SCHOOL_AUTHORITY_QR_|INVOICES_)/', $name)) putenv($name);
    }
    putenv('APP_ENV=production');
    require $api.'/config/db.php';
    if (getenv('APP_ENV') !== 'production' || !str_starts_with((string)getenv('DB_NAME'), 'sxndfomx_')
        || !in_array((string)getenv('DB_HOST'), ['localhost','127.0.0.1'], true)
        || str_contains(strtolower((string)getenv('DB_NAME')), 'stage')
        || getenv('AUTH_ISSUER') !== 'https://auth.ieosuia.com'
        || getenv('AUTH_REDIRECT_URI') !== 'https://academixy.com/api/auth/ieosuia/callback') {
        throw new RuntimeException('Installed application scope could not be verified');
    }
    $stage = 'read_migration_ledgers';
    $db = getDB();
    $db->exec('START TRANSACTION READ ONLY');
    try {
        $applied = $db->query('SELECT version,sha256 FROM schema_migrations ORDER BY version')->fetchAll(PDO::FETCH_ASSOC);
        $runs = $db->query('SELECT version,sha256,status FROM canonical_migration_runs ORDER BY version')->fetchAll(PDO::FETCH_ASSOC);
        $triggers = $db->query("SELECT TRIGGER_NAME AS name FROM information_schema.TRIGGERS
            WHERE TRIGGER_SCHEMA=DATABASE() AND LEFT(TRIGGER_NAME,13)='school_grant_' ORDER BY TRIGGER_NAME")->fetchAll(PDO::FETCH_COLUMN);
    } finally {
        $db->exec('ROLLBACK');
    }
    $stage = 'hash_deployed_files';
    $files = [];
    foreach (['index.php','routes/api.php','middleware/AuthMiddleware.php','controllers/CentralAuthController.php',
        'services/SchoolAuthorityInspection.php','services/SchoolAuthorityConsent.php','database/canonical-manifest.json'] as $name) {
        $path = $api.'/'.$name;
        $files[$name] = is_file($path) && !is_link($path) ? hash_file('sha256', $path) : null;
    }
    echo json_encode([
        'status'=>'READ_ONLY_PREFLIGHT_COMPLETE',
        'database_scope_sha256'=>hash('sha256', (string)getenv('DB_NAME')),
        'applied'=>$applied,'runs'=>$runs,'school_grant_triggers'=>$triggers,'deployed_hashes'=>$files,
        'qr_inspection_enabled'=>getenv('SCHOOL_AUTHORITY_QR_ENABLED') === 'true',
        'qr_consent_enabled'=>getenv('SCHOOL_AUTHORITY_QR_CONSENT_ENABLED') === 'true',
        'invoices_enabled'=>filter_var(getenv('INVOICES_INTEGRATION_ENABLED') ?: 'false', FILTER_VALIDATE_BOOLEAN),
    ], JSON_THROW_ON_ERROR | JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES).PHP_EOL;
} catch (Throwable) {
    fwrite(STDERR, json_encode(['status'=>'PREFLIGHT_STOPPED','stage'=>$stage], JSON_THROW_ON_ERROR).PHP_EOL);
    exit(1);
}
