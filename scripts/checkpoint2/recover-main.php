<?php
if(PHP_SAPI!=='cli' || getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(1);
require '/opt/academixy/api/database/CanonicalBackup.php';
$receipts=glob('/runtime/checkpoint-2b-main-upgrade-*.json');sort($receipts);
if(count($receipts)!==1)throw new RuntimeException('An unambiguous successful main-upgrade receipt is required');
$source=json_decode(file_get_contents($receipts[0]),true);$nonce=bin2hex(random_bytes(6));$name='academixy_local_restore'.$nonce;
$secret=trim(file_get_contents('/run/secrets/root_db_password'));
$options=[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false];
$server=new PDO('mysql:host=127.0.0.1;port=3306;charset=utf8mb4','root',$secret,$options);
$q=$server->prepare('SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?');$q->execute([$name]);
if($q->fetch())throw new RuntimeException('Recovery target exists; no reset permitted');
$server->exec("CREATE DATABASE `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname='.$name.';charset=utf8mb4','root',$secret,$options);
$restore=CanonicalBackup::restore($db,'/runtime/'.$source['backup_basename']);$before=CanonicalBackup::rows($db);
$migration=CanonicalMigrator::apply($db);$after=CanonicalBackup::rows($db);
foreach($before as $table=>$digest)if($table!=='schema_migrations'&&$after[$table]!==$digest)throw new RuntimeException('Recovered rows changed during upgrade');
$directory='/runtime/private-recovery-'.$nonce;mkdir($directory,0700);
foreach($source['private_files'] as $file) {
    $relative=$file['relative_path'];
    if(str_contains($relative,'..') || str_starts_with($relative,'/'))throw new RuntimeException('Unsafe recovery file entry');
    $path=$directory.'/'.$relative;if(!is_dir(dirname($path)))mkdir(dirname($path),0700,true);
    if(!copy('/runtime/'.$source['private_backup_basename'].'/'.$relative,$path) || hash_file('sha256',$path)!==$file['sha256'])throw new RuntimeException('Recovered private bytes differ');
}
$receipt=['scope'=>'Actual restore into a new empty schema, followed by canonical upgrade; original and failed schemas retained','recovery_schema'=>$name,'restore'=>$restore,'upgrade'=>$migration,'all_original_rows_preserved'=>true,'private_files_restored'=>count($source['private_files']),'private_restore_directory'=>basename($directory),'activated'=>false];
file_put_contents('/runtime/checkpoint-2b-recovery-'.$nonce.'.json',json_encode($receipt,JSON_PRETTY_PRINT));echo json_encode($receipt,JSON_PRETTY_PRINT)."\n";
