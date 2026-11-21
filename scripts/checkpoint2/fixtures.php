<?php
if (PHP_SAPI!=='cli' || getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1') exit(1);
require dirname(__DIR__,2).'/api/config/db.php';
require dirname(__DIR__,2).'/api/middleware/AuthMiddleware.php';
$db=getDB();
if ($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint') exit(1);
$core=json_decode(file_get_contents('/runtime/security-fixtures.json'),true);
$accounts=json_decode(file_get_contents('/runtime/test-accounts.json'),true);
$q=$db->prepare("SELECT id FROM schools WHERE code='CHECKPOINT2C'");$q->execute();$third=$q->fetchColumn();
if (!$third) { $db->exec("INSERT INTO schools(name,code,email) VALUES('Synthetic Unlinked School','CHECKPOINT2C','unlinked@example.test')"); $third=$db->lastInsertId(); }
// Preserve the original 'authorized switch' assertion by granting explicit fixture membership.
$q=$db->prepare('SELECT id FROM users WHERE email=?');$q->execute([array_values(array_filter($accounts,fn($a)=>$a['role']==='developer'))[0]['email']]);$developer=$q->fetchColumn();
$columns=$db->query('SHOW COLUMNS FROM user_school_access')->fetchAll(PDO::FETCH_COLUMN);
$db->prepare("INSERT INTO user_school_access(user_id,school_id,access_level) VALUES(?,?,'full') ON DUPLICATE KEY UPDATE access_level=VALUES(access_level)")->execute([$developer,$core['school2']]);
$extra=[];
foreach (['owner','staff','driver'] as $role) {
    $db->prepare('INSERT IGNORE INTO roles(role_name,description) VALUES(?,?)')->execute([$role,'Synthetic security fixture role']);
    $email='checkpoint2-'.$role.'@example.test';$password=bin2hex(random_bytes(20));
    $q=$db->prepare('SELECT id FROM users WHERE email=?');$q->execute([$email]);$id=$q->fetchColumn();
    if (!$id) { $db->prepare("INSERT INTO users(email,password,first_name,last_name,school_id,status) VALUES(?,?,?,'Synthetic',1,'active')")->execute([$email,password_hash($password,PASSWORD_DEFAULT),ucfirst($role)]);$id=$db->lastInsertId(); }
    else $db->prepare('UPDATE users SET password=? WHERE id=?')->execute([password_hash($password,PASSWORD_DEFAULT),$id]);
    $db->prepare('INSERT IGNORE INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE role_name=?')->execute([$id,$role]);
    $extra[]=['role'=>$role,'email'=>$email,'password'=>$password];
}
$stale=[];
foreach (array_merge($accounts,$extra) as $account) {
    $q=$db->prepare('SELECT id FROM users WHERE email=?');$q->execute([$account['email']]);$id=$q->fetchColumn();
    $stale[$account['role']]=AuthMiddleware::generateToken($id,$account['email'],$account['role'],$third);
}
$email='unlinked-target@example.test';$q=$db->prepare('SELECT id FROM users WHERE email=?');$q->execute([$email]);$target=$q->fetchColumn();
if (!$target) {$db->prepare("INSERT INTO users(email,password,school_id,status) VALUES(?,?,?,'active')")->execute([$email,password_hash(bin2hex(random_bytes(24)),PASSWORD_DEFAULT),$third]);$target=$db->lastInsertId();$db->prepare("INSERT INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE role_name='admin'")->execute([$target]);}
file_put_contents('/runtime/checkpoint2-accounts.json',json_encode(['extra'=>$extra,'unlinked_school'=>(int)$third,'unlinked_target'=>(int)$target,'stale_school_tokens'=>$stale],JSON_PRETTY_PRINT));chmod('/runtime/checkpoint2-accounts.json',0600);
echo "Synthetic role fixtures and explicit developer membership ready; unlinked school remains ungranted.\n";
