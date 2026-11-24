<?php
declare(strict_types=1);
$root=dirname(__DIR__,2);
$state=$root.'/storage/local/auth-rbac-20261124';
ini_set('log_errors','1');
ini_set('error_log',$state.'/api-live.stderr.log');
putenv('APP_ENV=testing');
putenv('ACADEMIXY_ENV_FILE='.$root.'/storage/local/auth-rbac-20261124/nonexistent.env');
$databasePassword=trim((string)file_get_contents($state.'/root-password.txt'));
putenv('DB_HOST=127.0.0.1');putenv('DB_PORT=3324');putenv('DB_NAME=academixy_local_authrbac24d');putenv('DB_USERNAME=root');
putenv('DB_PASSWORD='.$databasePassword);
putenv('JWT_SECRET='.hash('sha256','academixy-auth-rbac-jwt|'.$databasePassword));
putenv('APP_URL=http://127.0.0.1:8087');putenv('FRONTEND_URL=http://127.0.0.1:8097');
putenv('AUTH_ISSUER=https://auth.ieosuia.test');
error_log('Synthetic API database target '.getenv('DB_HOST').':'.getenv('DB_PORT').'/'.getenv('DB_NAME'));
$path=parse_url($_SERVER['REQUEST_URI']??'/',PHP_URL_PATH);
if(!is_string($path)||!preg_match('#^/api(?:/|$)#',$path)||str_contains($path,'..')||str_contains($path,'\\')){
    http_response_code(404);
    header('Content-Type: application/json');
    echo json_encode(['success'=>false,'message'=>'Not found']);
    exit;
}
require $root.'/api/index.php';
