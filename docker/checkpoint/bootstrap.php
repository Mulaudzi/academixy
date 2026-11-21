<?php
// Only a fresh, explicitly named Docker checkpoint database may be initialized.
if(PHP_SAPI!=='cli'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1'||getenv('DB_NAME')!=='academixy_local_checkpoint')throw new RuntimeException('Isolated checkpoint required');
$db=new PDO('mysql:host=127.0.0.1;port=3306;charset=utf8mb4','root',trim(file_get_contents('/run/secrets/root_db_password')),[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$db->exec('CREATE DATABASE IF NOT EXISTS academixy_local_checkpoint CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
$db->exec('USE academixy_local_checkpoint');
$tables=$db->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN);
if($tables){
    if(!in_array('checkpoint_environment',$tables,true))throw new RuntimeException('Nonempty database without checkpoint marker; refused without changing data');
    $marker=$db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn();
    if($marker!==getenv('CHECKPOINT_RUN')||!is_file('/runtime/test-accounts.json'))throw new RuntimeException('Checkpoint identity or private fixture receipt mismatch; existing data retained');
    echo "Existing synthetic checkpoint retained; no schema or fixtures reapplied.\n";exit;
}
foreach(['runtime','migrator'] as $kind){
    $user='academixy_checkpoint_'.$kind;$secret=trim(file_get_contents('/run/secrets/'.($kind==='runtime'?'runtime':'migration').'_db_password'));
    $db->exec('CREATE USER IF NOT EXISTS '.$db->quote($user)."@'%' IDENTIFIED BY ".$db->quote($secret));
    $privileges=$kind==='runtime'?'SELECT, INSERT, UPDATE, DELETE':'ALL PRIVILEGES';
    $db->exec("GRANT {$privileges} ON academixy_local_checkpoint.* TO ".$db->quote($user)."@'%'");
}
$root='/opt/academixy';
require $root.'/api/database/CanonicalMigrator.php';
$canonical=CanonicalMigrator::apply($db);
$db->prepare("INSERT INTO schools(name,code,email,subscription_tier,school_code) VALUES('Synthetic Docker School','DOCKER001','school@academixy.local.test','legacy',?)")->execute([substr(bin2hex(random_bytes(7)),0,13)]);
$school=(int)$db->lastInsertId();$accounts=[];$password=bin2hex(random_bytes(20));
foreach(['admin','teacher','developer','master','student','parent'] as $role){
    $email=$role.'@academixy.local.test';$q=$db->prepare("INSERT INTO users(email,password,first_name,last_name,school_id,status,user_code) VALUES(?,?,?,'Docker Fixture',?,'active',?)");
    $q->execute([$email,password_hash($password,PASSWORD_DEFAULT),ucfirst($role),$school,substr(bin2hex(random_bytes(7)),0,13)]);$id=(int)$db->lastInsertId();
    $db->prepare('INSERT INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE role_name=?')->execute([$id,$role]);
    $accounts[]=['email'=>$email,'role'=>$role,'password'=>$password];
}
$db->exec("INSERT IGNORE INTO user_school_access(user_id,school_id,is_primary) SELECT id,school_id,1 FROM users WHERE school_id IS NOT NULL");
$manifest=$db->query('SELECT version,sha256 FROM schema_migrations ORDER BY version')->fetchAll(PDO::FETCH_KEY_PAIR);
$db->exec('CREATE TABLE checkpoint_environment(run_id VARCHAR(100) PRIMARY KEY,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
$db->prepare('INSERT INTO checkpoint_environment(run_id) VALUES(?)')->execute([getenv('CHECKPOINT_RUN')]);
file_put_contents('/runtime/test-accounts.json',json_encode($accounts,JSON_PRETTY_PRINT));
chmod('/runtime/test-accounts.json',0600);
file_put_contents('/runtime/bootstrap.json',json_encode(['synthetic'=>true,'run'=>getenv('CHECKPOINT_RUN'),'schema_sha256'=>hash_file('sha256',$root.'/api/database/schema.sql'),'migrations'=>$manifest,'tables'=>count($db->query('SHOW TABLES')->fetchAll()),'runtime_grants'=>'SELECT, INSERT, UPDATE, DELETE on academixy_local_checkpoint.*','database_version'=>$db->query('SELECT VERSION()')->fetchColumn()],JSON_PRETTY_PRINT));
echo "Fresh isolated synthetic database initialized with the complete canonical migration manifest.\n";
