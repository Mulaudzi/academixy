<?php
header('Content-Type: application/json');
header('Cache-Control: no-store');
$environment = '/home/sxndfomx/academixy-private-config/api.env';
foreach (file($environment, FILE_IGNORE_NEW_LINES) as $line) {
    $line = trim($line);
    if ($line === '' || $line[0] === '#' || $line[0] === ';') continue;
    if (preg_match('/^([A-Z][A-Z0-9_]*)=(.*)$/', $line, $match)) {
        putenv($match[1] . '=' . trim($match[2], " \t\n\r\0\x0B\"'"));
    }
}
$db = new PDO(
    'mysql:host=' . getenv('DB_HOST') . ';port=' . (getenv('DB_PORT') ?: 3306) . ';dbname=' . getenv('DB_NAME') . ';charset=utf8mb4',
    getenv('DB_USERNAME'),
    getenv('DB_PASSWORD'),
    [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]
);
$tables = $db->query('SHOW FULL TABLES')->fetchAll(PDO::FETCH_NUM);
$grants = $db->query('SHOW GRANTS')->fetchAll(PDO::FETCH_COLUMN);
$required = ['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'CREATE', 'ALTER', 'INDEX', 'REFERENCES', 'TRIGGER'];
$found = [];
foreach ($grants as $grant) {
    if (!preg_match('/^GRANT (.+?) ON /i', $grant, $match)) continue;
    foreach (explode(',', $match[1]) as $privilege) {
        $privilege = strtoupper(trim($privilege));
        if ($privilege === 'ALL PRIVILEGES') {
            $found = $required;
            break 2;
        }
        if ($privilege !== 'USAGE') $found[] = $privilege;
    }
}
$private = realpath(getenv('PRIVATE_UPLOAD_PATH'));
$public = realpath(getenv('PUBLIC_MEDIA_ROOT'));
$document = realpath($_SERVER['DOCUMENT_ROOT']);
echo json_encode([
    'database' => getenv('DB_NAME'),
    'table_count' => count($tables),
    'required_privileges_missing' => array_values(array_diff($required, array_unique($found))),
    'private_storage_ready' => $private !== false && is_writable($private) && $document !== false && !str_starts_with($private, $document),
    'public_media_ready' => $public !== false && is_writable($public),
    'module_flags' => [
        'finance' => getenv('FINANCE_MODULE_ENABLED'),
        'payroll' => getenv('PAYROLL_MODULE_ENABLED'),
        'messaging' => getenv('MESSAGING_MODULE_ENABLED'),
    ],
    'extensions' => ['openssl' => extension_loaded('openssl'), 'pdo_mysql' => extension_loaded('pdo_mysql')],
], JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
