<?php
// Test-only HTTP harness for permissions with no current public action binding.
// Exercises the real middleware and MariaDB-backed sessions, without executing money/message actions.
if (PHP_SAPI!=='cli-server' || getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1' || ($_SERVER['REMOTE_ADDR']??'')!=='127.0.0.1') exit;
require dirname(__DIR__,2).'/api/middleware/RBACMiddleware.php';
$permission=ltrim(parse_url($_SERVER['REQUEST_URI'],PHP_URL_PATH),'/');
if (!in_array($permission,['analytics.view','discipline.notify','payments.refund','payroll.create','payroll.process','payroll.view','reports.financial'],true)) { http_response_code(404);exit; }
RBACMiddleware::requirePermission($permission);
header('Content-Type: application/json');echo json_encode(['allowed'=>true]);
