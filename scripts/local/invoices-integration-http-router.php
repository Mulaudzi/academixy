<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli-server') {
    http_response_code(404);
    exit;
}

putenv('APP_ENV=local');
$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
if (!is_string($path) || !preg_match('#^/api(?:/|$)#', $path) || str_contains($path, '..') || str_contains($path, '\\')) {
    http_response_code(404);
    header('Content-Type: application/json');
    echo json_encode(['success'=>false,'message'=>'Not found']);
    exit;
}

require __DIR__.'/index.php';
