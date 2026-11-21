<?php
if (PHP_SAPI !== 'cli') exit(1);
putenv('APP_ENV=local');
$root=dirname(__DIR__,2);
require $root.'/api/config/db.php';
$db=getDB();
$db->exec('CREATE TABLE IF NOT EXISTS schema_migrations (version VARCHAR(100) PRIMARY KEY, sha256 CHAR(64) NOT NULL, applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');
foreach(['20261110_core','20261110_core_integrity','20261110_core_sessions']as$version){
$path=$root.'/api/database/migrations/'.$version.'.php'; $hash=hash_file('sha256',$path);
$q=$db->prepare('SELECT sha256 FROM schema_migrations WHERE version=?');$q->execute([$version]);$saved=$q->fetchColumn();
if ($saved) { if($saved!==$hash) throw new RuntimeException('Applied migration identity changed. Create a successor migration.'); echo $version." already applied.\n"; continue; }
// Retain a local schema/data snapshot before applying additive DDL.
$backup=$root.'/storage/local/pre-'.$version.'-'.gmdate('Ymd-His').'.sql';
$fp=fopen($backup,'x');
foreach($db->query('SHOW TABLES')->fetchAll(PDO::FETCH_COLUMN) as $table){
 $create=$db->query("SHOW CREATE TABLE `{$table}`")->fetch(PDO::FETCH_NUM);fwrite($fp,$create[1].";\n");
 foreach($db->query("SELECT * FROM `{$table}`") as $row){$vals=array_map(fn($v)=>$v===null?'NULL':$db->quote((string)$v),array_values($row));fwrite($fp,"INSERT INTO `{$table}` VALUES (".implode(',',$vals).");\n");}
}
fclose($fp);
$migration=require $path;$migration($db);
$db->prepare('INSERT INTO schema_migrations(version,sha256) VALUES(?,?)')->execute([$version,$hash]);
echo "Core migration applied; pre-change local snapshot preserved.\n";
}
