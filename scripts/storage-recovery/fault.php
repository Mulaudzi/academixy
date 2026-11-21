<?php
// Local-only trigger/lock probes. No application route, external target or unconstrained SQL.
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
require dirname(__DIR__,2).'/api/config/db.php';if(getenv('DB_NAME')!=='academixy_local_checkpoint'||!in_array(getenv('DB_HOST'),['127.0.0.1','localhost'],true)||(getenv('DB_PORT')?:'3306')!=='3306')exit(78);$d=getDB();$run=getenv('CHECKPOINT_RUN');
if($d->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$d->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==$run)exit(78);
$fixtures=json_decode(file_get_contents('/runtime/storage-recovery-accounts.json'),true);if($fixtures['run']!==$run)exit(78);
$i=json_decode(stream_get_contents(STDIN),true,512,JSON_THROW_ON_ERROR);$actor=$fixtures['actors'][$i['actor']??'api']??null;if(!$actor)exit(78);
$mode=$i['mode']??'';$name=$i['name']??'';$key=$i['key']??'';
if(!is_string($name)||!str_starts_with($name,$fixtures['prefix'])||strlen($name)>200||preg_match('/[^A-Za-z0-9._-]/',$name))exit(78);
$kind=$i['kind']??'metadata';if(!in_array($kind,['metadata','audit','pause','reserve'],true))exit(78);
$trigger='sr_'.substr(hash('sha256',$run.$actor['id'].$name.$kind),0,24);$receipt='/runtime/'.$trigger.'.json';
if($mode==='install'){
 if(getenv('ACADEMIXY_STORAGE_FAULTS')!=='isolated-reviewed-v1'||file_exists($receipt))exit(78);
 $q=$d->prepare('SELECT TRIGGER_NAME FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME=?');$q->execute([$trigger]);if($q->fetch())exit(78);
 $match='NEW.file_name='.$d->quote($name).' AND NEW.user_id='.(int)$actor['id'].' AND NEW.school_id='.(int)$actor['school'];$table='uploaded_files';
 if($kind==='audit'){$table='audit_logs';$match="NEW.action='uploaded' AND NEW.entity_type='uploaded_file' AND EXISTS(SELECT 1 FROM uploaded_files f WHERE f.id=NEW.entity_id AND f.file_name=".$d->quote($name).' AND f.user_id='.(int)$actor['id'].' AND f.school_id='.(int)$actor['school'].')';}
 if($kind==='reserve'){if(!preg_match('/^[0-9a-f-]{36}$/D',$key))exit(78);$table='upload_operations';$match='NEW.operation_key='.$d->quote($key).' AND NEW.actor_user_id='.(int)$actor['id'].' AND NEW.school_id='.(int)$actor['school'];}
 $effect=in_array($kind,['pause','reserve'],true)?'DO SLEEP(20)':"SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Synthetic storage fault'";
 $body="BEGIN IF $match THEN $effect; END IF; END";$hash=hash('sha256',$body);$out=['run'=>$run,'trigger'=>$trigger,'sha256'=>$hash,'table'=>$table,'prepared_before_ddl'=>true];
 $bytes=json_encode($out,JSON_THROW_ON_ERROR);$saved=fopen($receipt,'x');if(!$saved)exit(78);try{if(fwrite($saved,$bytes)!==strlen($bytes)||!fflush($saved)||(function_exists('fsync')&&!fsync($saved)))throw new RuntimeException('Fault custody receipt could not be persisted');}finally{fclose($saved);}
 $d->exec("CREATE TRIGGER `$trigger` BEFORE INSERT ON `$table` FOR EACH ROW $body");
 $q=$d->prepare('SELECT ACTION_STATEMENT FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME=?');$q->execute([$trigger]);if(!hash_equals($hash,hash('sha256',$q->fetchColumn())))throw new RuntimeException('Installed owned trigger changed');echo json_encode($out);
}elseif($mode==='drop'){
 if(getenv('ACADEMIXY_STORAGE_FAULTS')!=='isolated-reviewed-v1')exit(78);$saved=json_decode(file_get_contents($receipt),true);if($saved['run']!==$run||$saved['trigger']!==$trigger)exit(78);
 $q=$d->prepare('SELECT ACTION_STATEMENT FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME=?');$q->execute([$trigger]);$body=$q->fetchColumn();if($body===false){echo json_encode(['owned_trigger_absent'=>$trigger]);exit(0);}if(!is_string($body)||!hash_equals($saved['sha256'],hash('sha256',$body)))exit(78);
 $d->exec("DROP TRIGGER `$trigger`");echo json_encode(['removed_exact_owned_trigger'=>$trigger]);
}elseif($mode==='terminal-reject'){
 $d->beginTransaction();try{$q=$d->prepare('SELECT id,status FROM upload_operations WHERE actor_user_id=? AND school_id=? AND operation_key=? FOR UPDATE');$q->execute([$actor['id'],$actor['school'],$key]);$op=$q->fetch();if(!$op||!str_starts_with($op['status'],'FAILED_'))exit(78);try{$d->prepare("UPDATE upload_operations SET status='IN_PROGRESS' WHERE id=?")->execute([$op['id']]);throw new RuntimeException('Terminal receipt was changed');}catch(PDOException $e){if($e->getCode()!=='45000')throw $e;echo json_encode(['terminal_transition_denied'=>true]);}}finally{if($d->inTransaction())$d->rollBack();}
}else exit(78);
