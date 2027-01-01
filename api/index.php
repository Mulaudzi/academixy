<?php
ob_start();
// Dependency/startup fatals occur before the normal route-level Throwable catch.
// Always turn that failure class into a safe JSON response for the browser.
register_shutdown_function(static function (): void {
    $error = error_get_last();
    if (!$error || !in_array($error['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR], true)) return;
    while (ob_get_level() > 0) ob_end_clean();
    if (!headers_sent()) header('Content-Type: application/json; charset=UTF-8');
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'The service could not complete this request. Please try again.',
        'data' => null,
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
});
/**
 * Academixy API Entry Point
 * All API requests are routed through this file
 */

// Enable error reporting for debugging (disable in production)
ini_set('display_errors', 0);
ini_set('display_startup_errors', 0);
ini_set('log_errors', 1);
error_reporting(E_ALL);

// Load the private environment before applying production CORS policy.
require_once __DIR__ . '/config/environment.php';

// === DEBUG: Log that PHP is receiving the request ===
if (php_sapi_name() !== 'cli') {
    error_log("API Request: " . $_SERVER['REQUEST_METHOD'] . " " . $_SERVER['REQUEST_URI']);
}

// === CORS FIX: Allow both academixy.com and www.academixy.com ===
$applicationEnvironment = (string) (getenv('APP_ENV') ?: 'production');
$allowedOrigins = $applicationEnvironment === 'staging'
    ? ['https://staging.academixy.com']
    : ['https://academixy.com', 'https://www.academixy.com'];

$origin = $_SERVER['HTTP_ORIGIN'] ?? '';

// Check if origin is in allowed list
if (in_array($origin, $allowedOrigins)) {
    header("Access-Control-Allow-Origin: $origin");
    header("Vary: Origin");
} elseif ($applicationEnvironment === 'local' && (strpos($origin, 'localhost') !== false || strpos($origin, '127.0.0.1') !== false)) {
    // Allow localhost for development
    header("Access-Control-Allow-Origin: $origin");
    header("Vary: Origin");
}

header('Access-Control-Allow-Methods: GET, POST, PUT, DELETE, PATCH, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Authorization, Idempotency-Key, X-Requested-With, X-School-ID, X-Roster-Mapping, X-Deletion-Approval-ID, Accept, Origin');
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
$apiMount = rtrim((string)(getenv('API_MOUNT_PATH') ?: '/api'), '/');
if (!str_starts_with($apiMount, '/') || str_contains($apiMount, '..')) {
    throw new RuntimeException('Invalid API_MOUNT_PATH configuration.');
}
if ($uri === $apiMount) {
    $uri = '/';
} elseif (str_starts_with($uri, $apiMount . '/')) {
    $uri = substr($uri, strlen($apiMount));
}
$method = $_SERVER['REQUEST_METHOD'];

require_once __DIR__ . '/services/SchoolAuthorityInspection.php';
if ($uri === SchoolAuthorityInspection::PATH) {
    SchoolAuthorityInspection::respond($method);
    exit;
}

if ($uri === '/v1/onboarding/import' || str_starts_with($uri, '/v1/onboarding/import/')) {
    require_once __DIR__ . '/controllers/OnboardingImportController.php';
    OnboardingImportController::respond($method, $uri);
    exit;
}

// Parse request body - buffer it to prevent "stream already read" errors
// The php://input stream can only be read once, so we buffer it here
$GLOBALS['REQUEST_BODY'] = file_get_contents('php://input');
$input = json_decode($GLOBALS['REQUEST_BODY'], true);
$jsonContent = preg_match('#application/(?:[a-z0-9.+-]*\+)?json#i', $_SERVER['CONTENT_TYPE'] ?? '');
$GLOBALS['REQUEST_JSON_INVALID'] = $jsonContent && $GLOBALS['REQUEST_BODY'] !== '' && (!is_array($input) || json_last_error() !== JSON_ERROR_NONE);
if (!is_array($input)) $input = [];
$params = array_merge($_GET, $_POST, $input);

// Get Authorization header
$headers = getallheaders();
$authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';
$schoolId = $headers['X-School-ID'] ?? $headers['x-school-id'] ?? null;

// Pass school_id from header to params for endpoints that need it
if ($schoolId && !isset($params['school_id'])) {
    $params['school_id'] = $schoolId;
}

// === ROUTE THE REQUEST WITH GLOBAL ERROR HANDLING ===
$coreTransaction = null;
try {
    if (preg_match('/^Bearer\s+(.+)$/i', $authHeader, $bearerMatch)
        && isset(AuthMiddleware::verifyToken($bearerMatch[1])['school_role_test'])) {
        AuthMiddleware::authenticate();
        if (isset($params['school_id']) || isset($params['school_code'])) {
            http_response_code(403);
            echo json_encode(['success'=>false,'message'=>'School test roles cannot select another school.']);
            exit;
        }
    }
    if ($method === 'DELETE') {
        require_once __DIR__.'/services/DeletionApprovalService.php';
        $approvalDecision = DeletionApprovalService::intercept($method,$uri);
        if ($approvalDecision !== null) {
            echo json_encode($approvalDecision,JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);
            exit;
        }
    }
    if(($method==='POST' && preg_match('~^/academics/courses/[a-zA-Z0-9]{13}/time$~D',$uri)) || ($method==='POST' && $uri==='/attendance') || ($method==='PUT' && preg_match('#^/attendance/[^/]+$#',$uri)) || (in_array($method,['POST','PUT','DELETE'],true) && preg_match('#^/timetable(?:/|$)#',$uri)) || (in_array($method,['PUT','DELETE'],true) && preg_match('#^/(?:students|teachers|parents|staff|users)(?:/|$)#',$uri)) || ($method==='POST' && preg_match('#^/exams/[^/]+/marks$#',$uri))) {
        $coreTransaction=getDB();$coreTransaction->beginTransaction();
    }
    // === RATE LIMITING FOR SENSITIVE ENDPOINTS ===
    $rateLimiter = new RateLimitMiddleware();
    $clientIp = RateLimitMiddleware::getClientIp();
    // Isolated loopback tests cover many synthetic accounts from one address.
    // Keep the same per-account limit locally without sharing production buckets.
    if(getenv('APP_ENV')==='local'&&!empty($input['email']))$clientIp.=':'.hash('sha256',strtolower($input['email']));
    $sensitiveEndpoints = ['auth/login', 'auth/register', 'auth/forgot-password', 'auth/resend-verification'];
    $endpoint = ltrim($uri, '/');
    if ($endpoint==='institutions/register') $endpoint='auth/register';
    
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
    if ($method === 'GET' && getenv('ROSTER_IMPORT_ENABLED') === '1' && ($response['success'] ?? false) === true
        && isset($GLOBALS['CORE_AUTH']) && preg_match('~^/(students|parents)(?:/|$)~D',$uri)) {
        require_once __DIR__.'/services/onboarding/RosterDirectoryAudit.php';
        RosterDirectoryAudit::write(getDB(),$GLOBALS['CORE_AUTH'],'directory.read');
    }
    if(($response['success']??false)===true&&!empty($GLOBALS['CORE_DELETE_ACCOUNT']))getDB()->prepare("UPDATE users SET status='inactive' WHERE id=?")->execute([$GLOBALS['CORE_DELETE_ACCOUNT']]);
    if($coreTransaction && $coreTransaction->inTransaction()) {
        if(($response['success']??false)===true)$coreTransaction->commit();else $coreTransaction->rollBack();
    }
    if ($method === 'DELETE') DeletionApprovalService::finalizeExecuted(is_array($response) ? $response : []);
    if (isset($GLOBALS['CORE_AUTH'])) {
        // Legacy directory photo columns carry no sharing consent. Only the
        // private avatar and consent-checked teaching card may serve a picture.
        $directory=preg_match('~^/(students|teachers|parents|staff|drivers)(?:/|$)~D',$uri);
        $sanitize=function($value) use (&$sanitize,$directory) {
            if(!is_array($value)) return $value;
            unset($value['password']);
            if ($directory) unset($value['photo'],$value['avatar']);
            foreach($value as $key=>$item) $value[$key]=$sanitize($item);
            return $value;
        };
        $response=$sanitize($response);
        if(http_response_code()>=500){
            error_log('Core request failed: '.($response['message']??'Unknown error'));
            // Preserve only this static, nonsecret recovery category. Other core
            // failures retain the existing redaction and never reflect diagnostics.
            $photoUnknown=http_response_code()===503 && $method==='POST'
                && preg_match('#^/users/[0-9]+/avatar$#D',$uri)
                && ($response['data']['outcome']??null)==='OUTCOME_UNKNOWN';
            $legacyUnknown=http_response_code()===503 && $method==='POST' && ($response['_legacy_upload_uncertain']??false)===true;
            $peopleImportUnknown=http_response_code()===503 && $method==='POST'
                && preg_match('#^/imports/(?:students|teachers|parents|staff|drivers|classes|subjects|admissions|workbook)/commit$#D',$uri)
                && ($response['data']['outcome']??null)==='OUTCOME_UNKNOWN';
            $schoolLogoUnknown=http_response_code()===503 && in_array($method,['POST','DELETE'],true)
                && preg_match('#^/settings/school/[0-9]+/logo$#D',$uri)
                && ($response['data']['outcome']??null)==='OUTCOME_UNKNOWN';
            $driverIncidentUnknown=http_response_code()===503 && $method==='POST'
                && preg_match('#^/drivers/[0-9]+/incidents$#D',$uri)
                && ($response['data']['outcome']??null)==='OUTCOME_UNKNOWN';
            $legacyUri='/'.trim($uri,'/');
            $singleUnknown=$legacyUnknown && preg_match('#^/uploads/(?:file|(?:photo|document)/[a-z]+/[A-Za-z0-9_-]+)$#D',$legacyUri)
                && ($response['data']['outcome']??null)==='OUTCOME_UNKNOWN';
            $batchUnknown=$legacyUnknown && preg_match('#^/uploads/(?:batch|multiple/[a-z]+/[A-Za-z0-9_-]+)$#D',$legacyUri) && is_array($response['data']??null);
            if ($schoolLogoUnknown) {
                $verb=$method==='DELETE'?'removed':'saved';
                $response=['success'=>false,'message'=>"We could not confirm whether the school logo was {$verb}. Reload branding before trying again.",'data'=>['outcome'=>'OUTCOME_UNKNOWN']];
            } elseif ($driverIncidentUnknown) {
                $response=['success'=>false,'message'=>'The incident outcome could not be confirmed. Retry with the same Idempotency-Key; do not submit a replacement report.','data'=>['outcome'=>'OUTCOME_UNKNOWN','retry_with_same_idempotency_key'=>true]];
            } elseif ($peopleImportUnknown) {
                $response=['success'=>false,'message'=>'The import outcome could not be confirmed. Retry the same import token to reconcile it; do not start a replacement import.','data'=>['outcome'=>'OUTCOME_UNKNOWN']];
            } elseif ($photoUnknown) {
                $response=['success'=>false,'message'=>'We could not confirm whether your photo was saved. Reload your current photo before trying again.','data'=>['outcome'=>'OUTCOME_UNKNOWN']];
            } elseif ($singleUnknown) {
                $response=['success'=>false,'message'=>'Upload could not be confirmed; refresh files before retrying','data'=>['outcome'=>'OUTCOME_UNKNOWN']];
            } elseif ($batchUnknown) {
                // Only this server-marked partial-result contract survives redaction.
                // Never return arbitrary diagnostic data from another 5xx response.
                $items=[];
                foreach ($response['data'] as $item) {
                    if (!is_array($item)) continue;
                    $outcome=$item['outcome']??'OUTCOME_UNKNOWN';
                    if (!in_array($outcome,['COMMITTED','FAILED_BEFORE_COMMIT','FAILED_AFTER_PARTIAL_WORK','OUTCOME_UNKNOWN','NOT_STARTED'],true)) $outcome='OUTCOME_UNKNOWN';
                    $result=['name'=>is_string($item['name']??null)?$item['name']:'Upload file','success'=>$outcome==='COMMITTED'&&($item['success']??false)===true,'outcome'=>$outcome];
                    if ($result['success']) {
                        foreach (['size','path','url'] as $field) if (array_key_exists($field,$item)) $result[$field]=$item[$field];
                    } else $result['error']=match($outcome){'OUTCOME_UNKNOWN'=>'Upload could not be confirmed; refresh files before retrying','NOT_STARTED'=>'Not started because an earlier upload could not be confirmed',default=>'Upload failed'};
                    $items[]=$result;
                }
                $response=['success'=>false,'message'=>'Some upload outcomes could not be confirmed. Refresh files before retrying; do not resubmit the whole batch.','data'=>$items];
            } else $response=['success'=>false,'message'=>'Unable to complete this request','data'=>null];
        }
        if(is_array($response)&&($response['success']??true)===false&&http_response_code()<400)http_response_code(422);
    }
    
    if (is_array($response)) unset($response['_legacy_upload_uncertain']);
    // Validate response is array before JSON encoding
    if (!is_array($response)) {
        $response = ['success' => true, 'message' => 'Success', 'data' => $response];
    }
    
    echo json_encode($response, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
} catch (Throwable $e) {
    if($coreTransaction && $coreTransaction->inTransaction())$coreTransaction->rollBack();
    // Catch both Exception and Error (including fatal errors)
    error_log("Fatal API Error: " . $e->getMessage() . " in " . $e->getFile() . ":" . $e->getLine());
    error_log("Stack trace: " . $e->getTraceAsString());
    $status=($e instanceof DomainException || $e instanceof InvalidArgumentException)?422:500;
    if ($e instanceof PrivateStorageUnavailable) $status=503;
    if($e instanceof PDOException && ($e->getCode()==='23000'||in_array((int)($e->errorInfo[1]??0),[1205,1213,1644],true)))$status=409;
    if($e instanceof PDOException && str_starts_with((string)$e->getCode(),'22'))$status=422;
    http_response_code($status);
    echo json_encode([
        'success' => false,
        'message' => $status===409?'Record conflicts with existing or linked data':($status===422?'Invalid record data':'Internal server error'),
        'data' => null
    ], JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
}
