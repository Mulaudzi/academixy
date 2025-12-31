<?php
/**
 * Academixy API Entry Point
 * All API requests are routed through this file
 */

// Enable error reporting for debugging (disable in production)
ini_set('display_errors', 1);
ini_set('display_startup_errors', 1);
error_reporting(E_ALL);

// === DEBUG: Log that PHP is receiving the request ===
error_log("API Request: " . $_SERVER['REQUEST_METHOD'] . " " . $_SERVER['REQUEST_URI']);

// === CORS FIX: Allow both academixy.com and www.academixy.com ===
$allowedOrigins = [
    'https://academixy.com',
    'https://www.academixy.com'
];

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';

// Check if origin is in allowed list
if (in_array($origin, $allowedOrigins)) {
    header("Access-Control-Allow-Origin: $origin");
    header("Vary: Origin");
} elseif (preg_match('/^https:\/\/.*\.lovable\.app$/', $origin) ||
          preg_match('/^https:\/\/.*\.lovableproject\.com$/', $origin) ||
          preg_match('/^https:\/\/.*lovable\.dev$/', $origin)) {
    // Allow Lovable preview domains
    header("Access-Control-Allow-Origin: $origin");
    header("Vary: Origin");
} elseif (strpos($origin, 'localhost') !== false || strpos($origin, '127.0.0.1') !== false) {
    // Allow localhost for development
    header("Access-Control-Allow-Origin: $origin");
    header("Vary: Origin");
} elseif (empty($origin)) {
    // No origin header (direct API calls, curl, etc.)
    header('Access-Control-Allow-Origin: *');
}

header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, PATCH, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, X-Requested-With, X-School-ID, Accept, Origin');
header('Access-Control-Allow-Credentials: true');
header('Access-Control-Max-Age: 86400');
header('Content-Type: application/json; charset=UTF-8');

// Handle preflight OPTIONS request immediately
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    http_response_code(200);
    exit();
}
// === END CORS FIX ===

// === LOAD DEPENDENCIES ===
// Use absolute paths with __DIR__ to ensure files are found
require_once __DIR__ . '/config/config.php';
require_once __DIR__ . '/config/db.php';
require_once __DIR__ . '/routes/api.php';

// === PARSE REQUEST ===
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$uri = str_replace('/api', '', $uri);
$method = $_SERVER['REQUEST_METHOD'];

// Parse request body
$input = json_decode(file_get_contents('php://input'), true) ?? [];
$params = array_merge($_GET, $input);

// Get Authorization header
$headers = getallheaders();
$authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';
$schoolId = $headers['X-School-ID'] ?? $headers['x-school-id'] ?? null;

// === ROUTE THE REQUEST WITH GLOBAL ERROR HANDLING ===
try {
    // Pass only the 3 expected parameters to handleRoute
    $response = handleRoute($method, $uri, $params);
    echo json_encode($response, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    // Catch both Exception and Error (including fatal errors)
    error_log("Fatal API Error: " . $e->getMessage() . " in " . $e->getFile() . ":" . $e->getLine());
    error_log("Stack trace: " . $e->getTraceAsString());
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'Internal server error',
        'error' => $e->getMessage(), // Remove in production
        'file' => $e->getFile() . ':' . $e->getLine(), // Remove in production
        'data' => null
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}
