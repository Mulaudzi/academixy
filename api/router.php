<?php
/**
 * Router for PHP Development Server
 * Handles static files and routes everything else to index.php
 */

// This router is only for the loopback PHP development server.
if (PHP_SAPI !== 'cli-server') {
    http_response_code(404);
    exit;
}
putenv('APP_ENV=local');
$path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
// Never expose .env, setup scripts, vendor files, or source through this server.
if (!preg_match('#^/api(?:/|$)#', $path) || preg_match('#^/api/(?:config|setup|database|vendor|scripts)(?:/|$)#', $path) || strpos($path, '..') !== false || strpos($path, '\\') !== false || strpos($path, '.') !== false) {
    http_response_code(404);
    header('Content-Type: application/json');
    echo json_encode(['success' => false, 'message' => 'Not found']);
    exit;
}
// Provider-backed bulk sending is deferred while testing local application flows.
if ($_SERVER['REQUEST_METHOD'] === 'POST' && in_array($path, ['/api/messaging/send', '/api/communication/bulk-send'], true)) {
    http_response_code(503);
    header('Content-Type: application/json');
    echo json_encode(['success' => false, 'message' => 'External bulk messaging is disabled locally.']);
    exit;
}
require __DIR__ . '/index.php';
