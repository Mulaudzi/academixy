<?php
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
require dirname(__DIR__,2).'/api/config/db.php';
$db=getDB();$run=getenv('CHECKPOINT_RUN');
if(!preg_match('/^\d{8}T\d{6}Z$/D',(string)$run)||getenv('DB_NAME')!=='academixy_local_checkpoint'||$db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==$run)exit(78);
$input=json_decode(stream_get_contents(STDIN),true,512,JSON_THROW_ON_ERROR);$fixture=json_decode(file_get_contents('/runtime/storage-recovery-accounts.json'),true,512,JSON_THROW_ON_ERROR);
if($fixture['run']!==$run)exit(78);$actor=$fixture['actors']['api'];$key=$input['key']??'';
if(!preg_match('/^[0-9a-f-]{36}$/D',$key))exit(78);$hash=hash('sha256','explicit:'.$key);$trigger='replay_probe_'.substr(hash('sha256',$run.'|'.$key),0,20);
if(($input['mode']??'')==='install') {
 $db->exec("CREATE TRIGGER `$trigger` BEFORE UPDATE ON upload_replay_receipts FOR EACH ROW BEGIN IF NEW.actor_user_id=".(int)$actor['id']." AND NEW.school_id=".(int)$actor['school']." AND NEW.replay_key=".$db->quote($hash)." AND LOCATE('\"outcome\":\"COMMITTED\"',NEW.response_json)>0 THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Synthetic replay commit failure'; END IF; END");echo json_encode(['installed'=>true]);
}elseif($input['mode']==='drop'){$db->exec("DROP TRIGGER IF EXISTS `$trigger`");echo json_encode(['dropped'=>true]);}
elseif($input['mode']==='constraints'){
 $q=$db->prepare("SELECT * FROM upload_replay_receipts WHERE actor_user_id=? AND school_id=? AND replay_key=? AND state='DONE'");$q->execute([$actor['id'],$actor['school'],$hash]);$row=$q->fetch(PDO::FETCH_ASSOC);if(!$row)exit(78);
 $tests=[];$db->beginTransaction();try{foreach(['request_hash'=>str_repeat('0',64),'response_json'=>'{}','state'=>'IN_PROGRESS'] as $column=>$value){try{$db->prepare("UPDATE upload_replay_receipts SET `$column`=? WHERE id=?")->execute([$value,$row['id']]);throw new RuntimeException('Immutable receipt changed');}catch(PDOException $error){if($error->getCode()!=='45000')throw $error;$tests[]=$column;}}}finally{$db->rollBack();}echo json_encode(['immutable'=>$tests]);
}else exit(78);
