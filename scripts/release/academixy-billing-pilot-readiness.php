<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }

$private = '/home/sxndfomx/academixy-private-config';
$api = '/home/sxndfomx/public_html/api';
try {
    if (realpath(__DIR__) !== $private || realpath($api) !== $api ||
        (fileperms($private) & 0077) !== 0) throw new RuntimeException();
    putenv('APP_ENV=production');
    require $api.'/config/db.php';
    require_once $api.'/services/ProviderDisableGuard.php';
    if (getenv('APP_ENV') !== 'production' || getenv('AUTH_ISSUER') !== 'https://auth.ieosuia.com' ||
        !preg_match('/\Asxndfomx_(?!.*(?:stage|restore))[A-Za-z0-9_]+\z/i', (string)getenv('DB_NAME')) ||
        ProviderDisableGuard::deliveryEnabled() || ProviderDisableGuard::configuration()['finance']) throw new RuntimeException();
    $db = getDB();
    $db->exec('START TRANSACTION READ ONLY');
    $query = $db->prepare("SELECT s.id,s.name,u.id AS user_id, EXISTS (
        SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id
        WHERE ur.user_id=u.id AND r.role_name IN ('admin','master','developer')
    ) AS billing_role FROM schools s JOIN users u ON u.school_id=s.id
        WHERE BINARY s.school_code=? AND s.status='active' AND BINARY LOWER(u.email)=?
          AND u.status='active' AND u.email_verified_at IS NOT NULL");
    $query->execute(['cdb8e45382e08', 'vendaboy.lm@gmail.com']);
    $schools = $query->fetchAll(PDO::FETCH_ASSOC);
    if (count($schools) !== 1 || !(int)$schools[0]['billing_role']) throw new RuntimeException();
    $school = $schools[0];
    $query = $db->prepare("SELECT s.name, m.role_in_school AS role, m.access_level FROM user_school_access m
        JOIN schools s ON s.id=m.school_id AND s.status='active'
        JOIN roles r ON BINARY r.role_name=BINARY m.role_in_school
        WHERE m.user_id=? AND m.school_id<>? AND (m.access_expires_at IS NULL OR m.access_expires_at>NOW())
        AND m.access_level IN ('view','edit','full') ORDER BY s.name");
    $query->execute([$school['user_id'],$school['id']]);
    $secondary = $query->fetchAll(PDO::FETCH_ASSOC);
    $runtime = null;
    if (method_exists(ProviderDisableGuard::class, 'pilotFinanceAvailable')) {
        $other = $db->prepare("SELECT id FROM schools WHERE status='active' AND id<>? ORDER BY id LIMIT 1");
        $other->execute([$school['id']]);
        $otherId = $other->fetchColumn();
        $runtime = [
            'pilot_admin_allowed'=>ProviderDisableGuard::pilotFinanceAvailable(['role'=>'admin','school_id'=>$school['id']]),
            'pilot_staff_allowed'=>ProviderDisableGuard::pilotFinanceAvailable(['role'=>'staff','school_id'=>$school['id']]),
            'other_school_admin_allowed'=>$otherId === false ? null :
                ProviderDisableGuard::pilotFinanceAvailable(['role'=>'admin','school_id'=>$otherId]),
        ];
    }
    $db->rollBack();
    echo json_encode(['status'=>'BILLING_PILOT_IDENTIFIED','school_code'=>'cdb8e45382e08',
        'school_name'=>$school['name'],'pilot_admin_active'=>true,'secondary_schools'=>$secondary,'runtime'=>$runtime,
        'finance_enabled'=>false,'messaging_enabled'=>false],JSON_THROW_ON_ERROR).PHP_EOL;
} catch(Throwable $failure) {
    if (isset($db) && $db->inTransaction()) $db->rollBack();
    echo json_encode(['status'=>'BILLING_PILOT_READBACK_STOPPED','type'=>get_class($failure)]).PHP_EOL;
    exit(1);
}
