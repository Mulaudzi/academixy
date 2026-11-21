<?php
if(PHP_SAPI!=='cli'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(1);
require dirname(__DIR__,2).'/api/config/db.php';$db=getDB();
if($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint')throw new RuntimeException('Wrong test database');
$tables=[];foreach($db->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN) as $table){
    $columns=$db->query("SHOW COLUMNS FROM `{$table}`")->fetchAll(PDO::FETCH_ASSOC);
    $tables[$table]=['columns'=>array_map(fn($c)=>['name'=>$c['Field'],'type'=>$c['Type'],'nullable'=>$c['Null']],$columns),'rows'=>(int)$db->query("SELECT COUNT(*) FROM `{$table}`")->fetchColumn()];
}
$runtime=new PDO('mysql:host=127.0.0.1;port=3306;dbname=academixy_local_checkpoint','academixy_checkpoint_runtime',trim(file_get_contents('/run/secrets/runtime_db_password')),[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
$grants=array_map(fn($g)=>preg_replace('/ IDENTIFIED BY .*/','',$g),$runtime->query('SHOW GRANTS')->fetchAll(PDO::FETCH_COLUMN));
$data=['database'=>'academixy_local_checkpoint','version'=>$db->query('SELECT VERSION()')->fetchColumn(),'tables'=>$tables,'runtime_grants'=>$grants,'migrations'=>$db->query('SELECT version,sha256 FROM schema_migrations ORDER BY version')->fetchAll(PDO::FETCH_ASSOC)];
echo json_encode($data,JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES)."\n";
