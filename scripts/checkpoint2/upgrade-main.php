<?php
if(PHP_SAPI!=='cli' || getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(1);
require dirname(__DIR__,2).'/api/config/db.php';
require dirname(__DIR__,2).'/api/database/CanonicalMigrator.php';
require dirname(__DIR__,2).'/api/database/CanonicalBackup.php';
require dirname(__DIR__,2).'/api/services/UploadPathService.php';
$db=getDB();
if($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint' || $db->query('SELECT run_id FROM checkpoint_environment')->fetchColumn()!==getenv('CHECKPOINT_RUN'))throw new RuntimeException('Checkpoint identity mismatch');
$nonce=bin2hex(random_bytes(6));$path='/runtime/main-precanonical-'.$nonce.'.json';
$backup=CanonicalBackup::save($db,$path);$before=CanonicalBackup::rows($db);
$fileRoot='/runtime/main-private-backup-'.$nonce;mkdir($fileRoot,0700);
$paths=new UploadPathService($db);$files=[];
foreach($db->query('SELECT id,file_path FROM uploaded_files WHERE deleted_at IS NULL')->fetchAll(PDO::FETCH_ASSOC) as $file) {
    $source=$paths->resolveStoredFile($file['file_path']);
    if(!$source)throw new RuntimeException('Active document missing before backup');
    $relative=$paths->getRelativePath(dirname($source),basename($source));$target=$fileRoot.'/'.$relative;
    if(!is_dir(dirname($target)))mkdir(dirname($target),0700,true);
    if(!copy($source,$target) || hash_file('sha256',$source)!==hash_file('sha256',$target))throw new RuntimeException('Private file backup differs');
    $files[]=['relative_path'=>$relative,'sha256'=>hash_file('sha256',$source)];
}
$result=CanonicalMigrator::apply($db);$after=CanonicalBackup::rows($db);
foreach($before as $table=>$digest)if($table!=='schema_migrations'&&$after[$table]!==$digest)throw new RuntimeException('Original row content changed during upgrade');
CanonicalBackup::foreignKeys($db);
$receipt=['scope'=>'Explicit upgrade of this already-verified synthetic checkpoint only','backup_basename'=>basename($path),'backup'=>$backup,'original_tables'=>count($before),'original_rows'=>array_sum(array_column($before,'rows')),'original_rows_preserved'=>true,'migration'=>$result,'private_backup_basename'=>basename($fileRoot),'private_files'=>$files];
file_put_contents('/runtime/checkpoint-2b-main-upgrade-'.$nonce.'.json',json_encode($receipt,JSON_PRETTY_PRINT));
echo json_encode($receipt,JSON_PRETTY_PRINT)."\n";
