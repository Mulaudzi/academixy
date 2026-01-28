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
if (php_sapi_name() !== 'cli') {
    error_log("API Request: " . $_SERVER['REQUEST_METHOD'] . " " . $_SERVER['REQUEST_URI']);
}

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
require_once __DIR__ . '/middleware/RateLimitMiddleware.php';
require_once __DIR__ . '/routes/api.php';

// === PARSE REQUEST ===
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$uri = str_replace('/api', '', $uri);
$method = $_SERVER['REQUEST_METHOD'];

// Parse request body - buffer it to prevent "stream already read" errors
// The php://input stream can only be read once, so we buffer it here
$GLOBALS['REQUEST_BODY'] = file_get_contents('php://input');
$input = json_decode($GLOBALS['REQUEST_BODY'], true) ?? [];
$params = array_merge($_GET, $input);

// Get Authorization header
$headers = getallheaders();
$authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';
$schoolId = $headers['X-School-ID'] ?? $headers['x-school-id'] ?? null;

// Pass school_id from header to params for endpoints that need it
if ($schoolId && !isset($params['school_id'])) {
    $params['school_id'] = $schoolId;
}

// === ROUTE THE REQUEST WITH GLOBAL ERROR HANDLING ===
try {
    // === RATE LIMITING FOR SENSITIVE ENDPOINTS ===
    $rateLimiter = new RateLimitMiddleware();
    $clientIp = RateLimitMiddleware::getClientIp();
    $sensitiveEndpoints = ['auth/login', 'auth/register', 'auth/forgot-password'];
    $endpoint = str_replace('/api/', '', parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH));
    
    foreach ($sensitiveEndpoints as $sensitive) {
        if (strpos($endpoint, $sensitive) !== false) {
            $check = $rateLimiter->check($sensitive, $clientIp);
            RateLimitMiddleware::addHeaders($check);
            
            if (!$check['allowed']) {
                http_response_code(429); // Too Many Requests
                echo json_encode([
                    'success' => false,
                    'message' => 'Rate limit exceeded. Please try again later.',
                    'retry_after' => $check['reset_at'] - time(),
                    'data' => null
                ]);
                exit;
            }
            break;
        }
    }
    
    // Pass only the 3 expected parameters to handleRoute
    $response = handleRoute($method, $uri, $params);
    
    // Validate response is array before JSON encoding
    if (!is_array($response)) {
        $response = ['success' => true, 'message' => 'Success', 'data' => $response];
    }
    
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
