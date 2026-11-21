<?php
if(PHP_SAPI!=='cli'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1'||getenv('APP_ENV')!=='local')exit(78);
require dirname(__DIR__,2).'/api/config/db.php';$db=getDB();
if($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint')exit(78);
$q=$db->prepare('SELECT id FROM schools WHERE code=?');$schools=[];
foreach(['linked','unlinked']as$kind){$code='CP3A-'.strtoupper($kind);$q->execute([$code]);$id=$q->fetchColumn();if(!$id){$db->prepare('INSERT INTO schools(name,code,school_code,email) VALUES(?,?,?,?)')->execute(['Synthetic 3A '.$kind,$code,substr(bin2hex(random_bytes(7)),0,13),$kind.'@checkpoint3.test']);$id=$db->lastInsertId();}$schools[$kind]=(int)$id;}
$accounts=[];
foreach(['admin','master','developer','owner','teacher','student','parent','staff','driver','target','foreign','browser-chromium','browser-firefox','browser-webkit']as$kind){
    $role=str_starts_with($kind,'browser-')?'admin':(in_array($kind,['target','foreign'],true)?'staff':$kind);$school=$kind==='foreign'?$schools['linked']:1;
    $db->prepare('INSERT IGNORE INTO roles(role_name,description) VALUES(?,?)')->execute([$role,'Synthetic checkpoint role']);
    $email='cp3a-'.$kind.'@checkpoint3.test';$password=bin2hex(random_bytes(20));$q=$db->prepare('SELECT id FROM users WHERE email=?');$q->execute([$email]);$id=$q->fetchColumn();
    if(!$id){$db->prepare("INSERT INTO users(first_name,last_name,email,password,user_code,school_id,status) VALUES(?,'Synthetic',?,?,?,?, 'active')")->execute([ucfirst($kind),$email,password_hash($password,PASSWORD_DEFAULT),substr(bin2hex(random_bytes(7)),0,13),$school]);$id=$db->lastInsertId();}
    else $db->prepare('UPDATE users SET password=? WHERE id=?')->execute([password_hash($password,PASSWORD_DEFAULT),$id]);
    $db->prepare('INSERT IGNORE INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE role_name=?')->execute([$id,$role]);
    $q=$db->prepare('SELECT user_code FROM users WHERE id=?');$q->execute([$id]);$code=$q->fetchColumn();
    $accounts[$kind]=['role'=>$role,'email'=>$email,'password'=>$password,'id'=>(int)$id,'code'=>$code,'school'=>$school];
}
$db->prepare("INSERT INTO user_school_access(user_id,school_id,access_level) VALUES(?,?,'full') ON DUPLICATE KEY UPDATE access_level='full'")->execute([$accounts['developer']['id'],$schools['linked']]);
file_put_contents('/runtime/checkpoint3-accounts.json',json_encode($accounts,JSON_PRETTY_PRINT));chmod('/runtime/checkpoint3-accounts.json',0600);
file_put_contents('/runtime/checkpoint3-schools.json',json_encode($schools));
echo "Independent synthetic 3A accounts and linked/unlinked schools ready\n";
