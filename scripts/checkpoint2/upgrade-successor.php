<?php
if(PHP_SAPI!=='cli'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(1);
require dirname(__DIR__,2).'/api/config/db.php';
require dirname(__DIR__,2).'/api/database/CanonicalBackup.php';
$db=getDB();if($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint')exit(1);
if($db->query('SELECT run_id FROM checkpoint_environment')->fetchColumn()!==getenv('CHECKPOINT_RUN'))throw new RuntimeException('Checkpoint identity mismatch');
$nonce=bin2hex(random_bytes(6));$backup='/runtime/main-presuccessor-'.$nonce.'.json';$saved=CanonicalBackup::save($db,$backup);$before=[];
foreach(CanonicalMigrator::tables($db) as $table) {
    $columns=$db->query("SHOW COLUMNS FROM `$table`")->fetchAll(PDO::FETCH_COLUMN);
    $rows=$db->query("SELECT * FROM `$table`")->fetchAll(PDO::FETCH_ASSOC);
    $encoded=array_map(fn($row)=>json_encode($row,JSON_THROW_ON_ERROR),$rows);
    $before[$table]=['columns'=>$columns,'rows'=>$encoded];
}
$result=CanonicalMigrator::apply($db);
foreach($before as $table=>$original) {
    $columns=implode(',',array_map(fn($column)=>'`'.$column.'`',$original['columns']));
    $now=$db->query("SELECT $columns FROM `$table`")->fetchAll(PDO::FETCH_ASSOC);
    $encoded=array_map(fn($row)=>json_encode($row,JSON_THROW_ON_ERROR),$now);
    if(array_diff($original['rows'],$encoded))throw new RuntimeException('Original row or migration receipt changed during successor upgrade');
}
$receipt=['scope'=>'Additive successor with pre-change backup and projection of every original column/row','backup_basename'=>basename($backup),'backup'=>$saved,'migration'=>$result,'all_original_rows_and_receipts_preserved'=>true];
file_put_contents('/runtime/checkpoint-2b-successor-upgrade-'.$nonce.'.json',json_encode($receipt,JSON_PRETTY_PRINT));echo json_encode($receipt,JSON_PRETTY_PRINT)."\n";
