<?php
declare(strict_types=1);

// Run through the protected server CLI after publishing the verified, disabled overlay.
if (PHP_SAPI !== 'cli') exit;
$private = '/home/sxndfomx/academixy-private-config';
$api = '/home/sxndfomx/public_html/api';
$env = $private.'/api.env';
if (realpath(__DIR__) !== $private || (fileperms($private) & 0077) !== 0
    || realpath($api) !== $api || realpath($env) !== $env || (fileperms($env) & 0077) !== 0
    || ($argv[1] ?? '') !== 'cdb8e45382e08'
    || !defined('ACADEMIXY_ROLE_TEST_OVERLAY_VERIFIED') || ACADEMIXY_ROLE_TEST_OVERLAY_VERIFIED !== true) {
    throw new RuntimeException('Run only from the protected Academixy operator directory for the exact test school.');
}
$pointer = $api.'/config/environment.path';
if (is_link($pointer) || (is_file($pointer) && trim((string)file_get_contents($pointer)) !== $env)) {
    throw new RuntimeException('Unexpected Academixy configuration pointer.');
}
$before = file_get_contents($env);
if ($before === false || preg_match('/^\s*ACADEMIXY_SCHOOL_ROLE_TEST_(?:ENABLED|OWNER_SUB|PROFILES)\s*=/m', $before)) {
    throw new RuntimeException('Role test configuration already exists or could not be read.');
}
foreach (array_keys(getenv()) as $key) {
    if (preg_match('/\A(?:APP_|ACADEMIXY_|DB_|AUTH_)/', $key)) putenv($key);
}
putenv('APP_ENV=production');
require_once $api.'/config/db.php';

$roles = ['owner','master','admin','developer','teacher','staff','driver','student','parent'];
if (getenv('APP_ENV') !== 'production' || getenv('AUTH_ISSUER') !== 'https://auth.ieosuia.com'
    || !in_array(getenv('DB_HOST'), ['localhost','127.0.0.1'], true)) {
    throw new RuntimeException('Unexpected Academixy identity or database configuration.');
}
$db = getDB();
$db->beginTransaction();
try {
    $owner = $db->prepare("SELECT s.id,u.identity_subject FROM schools s JOIN users u ON u.school_id=s.id WHERE BINARY s.school_code=? AND s.status='active'
        AND BINARY u.email='vendaboy.lm@gmail.com' AND u.identity_issuer='https://auth.ieosuia.com'
        AND u.status='active' AND u.email_verified_at IS NOT NULL
        AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.role_name IN ('admin','master','owner'))
        FOR UPDATE");
    $owner->execute([$argv[1]]);
    $owners = $owner->fetchAll(PDO::FETCH_ASSOC);
    $subject = $owners[0]['identity_subject'] ?? '';
    if (count($owners) !== 1 || !preg_match('/\A[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\z/i', $subject)) {
        throw new RuntimeException('Test school and Central owner did not match exactly.');
    }
    $school = (int)$owners[0]['id'];
    $mapping = [];
    foreach ($roles as $role) {
        $email = "qa-$role@academixy.invalid";
        $code = 'q'.substr(hash('sha256', $argv[1].':'.$role), 0, 12);
        $existing = $db->prepare('SELECT id,user_code,email,password,school_id,status,email_verified_at,identity_issuer,identity_subject
            FROM users WHERE email=? OR user_code=? FOR UPDATE');
        $existing->execute([$email, $code]);
        $rows = $existing->fetchAll(PDO::FETCH_ASSOC);
        if ($rows === []) {
            $db->prepare("INSERT INTO users (user_code,email,password,first_name,last_name,school_id,status) VALUES (?,?,?,'Test',?,?,'active')")
                ->execute([$code, $email, '!qa-disabled!', ucfirst($role), $school]);
            $id = (int)$db->lastInsertId();
            $assignment = $db->prepare('INSERT INTO user_roles (user_id,role_id) SELECT ?,id FROM roles WHERE role_name=?');
            $assignment->execute([$id, $role]);
            if ($assignment->rowCount() !== 1) throw new RuntimeException('Expected built-in role is missing.');
        } else {
            $row = $rows[0];
            if (count($rows) !== 1 || $row['user_code'] !== $code || $row['email'] !== $email
                || (int)$row['school_id'] !== $school || $row['status'] !== 'active' || $row['password'] !== '!qa-disabled!'
                || $row['email_verified_at'] !== null || $row['identity_issuer'] !== null || $row['identity_subject'] !== null) {
                throw new RuntimeException('Existing test profile differs from the original scoped profile.');
            }
            $assignment = $db->prepare('SELECT r.role_name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=?');
            $assignment->execute([$row['id']]);
            if ($assignment->fetchAll(PDO::FETCH_COLUMN) !== [$role]) throw new RuntimeException('Existing test profile role differs.');
            $membership = $db->prepare('SELECT 1 FROM user_school_access WHERE user_id=? AND school_id<>?');
            $membership->execute([$row['id'], $school]);
            if ($membership->fetchColumn()) throw new RuntimeException('Existing test profile can access another school.');
        }
        $mapping[$role] = $code;
    }
    $db->commit();
} catch (Throwable $error) {
    $db->rollBack();
    throw $error;
}

$id = bin2hex(random_bytes(10));
$backup = "$private/role-test-env-$id.before";
$tmp = "$private/role-test-env-$id.new";
$next = $before.(str_ends_with($before, "\n") ? '' : "\n")."ACADEMIXY_SCHOOL_ROLE_TEST_ENABLED=true\n"
    ."ACADEMIXY_SCHOOL_ROLE_TEST_OWNER_SUB=$subject\n"
    .'ACADEMIXY_SCHOOL_ROLE_TEST_PROFILES='.json_encode($mapping, JSON_THROW_ON_ERROR)."\n";
umask(0077);
foreach ([$backup=>$before,$tmp=>$next] as $path=>$data) {
    $handle = fopen($path, 'xb');
    if (!$handle) throw new RuntimeException('Could not reserve private release file.');
    try {
        if (fwrite($handle, $data) !== strlen($data) || !fflush($handle) || !fsync($handle)) {
            throw new RuntimeException('Could not persist private release bytes.');
        }
    } finally { fclose($handle); }
}
if (file_get_contents($env) !== $before || !rename($tmp, $env) || file_get_contents($env) !== $next) {
    throw new RuntimeException('Could not confirm private activation.');
}
echo json_encode(['status'=>'ROLE_TEST_ACTIVATED','profiles'=>count($mapping),'private_rollback'=>basename($backup)], JSON_THROW_ON_ERROR).PHP_EOL;
