<?php
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class SystemHealthController {
    public function check() {
        $ok = false;
        try { $ok = (int)getDB()->query('SELECT 1')->fetchColumn() === 1; }
        catch (Throwable $e) { error_log('Health dependency unavailable'); }
        if (!$ok) http_response_code(503);
        return ['success'=>$ok, 'message'=>'System health', 'data'=>[
            'status'=>$ok?'healthy':'unhealthy',
            'checks'=>['database'=>['status'=>$ok?'pass':'fail']]
        ]];
    }

    public function detailed() {
        RBACMiddleware::requirePermission('diagnostics.view');
        // Deliberately expose no secrets, environment values, hostnames or paths.
        $health = $this->check();
        $health['data']['runtime'] = ['php_supported'=>PHP_VERSION_ID >= 80300,
            'pdo_mysql'=>extension_loaded('pdo_mysql'), 'mbstring'=>extension_loaded('mbstring'),
            'gd'=>extension_loaded('gd'), 'zip'=>extension_loaded('zip')];
        return $health;
    }

    public function ping() { return ['pong'=>true]; }
}
