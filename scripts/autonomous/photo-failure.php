<?php
// Isolated disposable test trigger for one explicitly synthetic subject; never a web route.
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
require (getenv('ACADEMIXY_ROOT')?:dirname(__DIR__,2)).'/api/config/db.php';$db=getDB();$run=getenv('CHECKPOINT_RUN');
if(!preg_match('/^\d{8}T\d{6}Z$/',$run)||$db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==$run)exit(78);
$subject=json_decode(file_get_contents('/runtime/photo-failure-subject.json'),true,512,JSON_THROW_ON_ERROR);$id=(int)$subject['id'];
$q=$db->prepare('SELECT email,user_code FROM users WHERE id=?');$q->execute([$id]);$row=$q->fetch(PDO::FETCH_ASSOC);
if(!$row||$row['user_code']!==$subject['code']||!preg_match('/^photo-failure-\d+@checkpoint4\.test$/',$row['email']))exit(78);
$name='photo_failure_'.strtolower($run).'_'.$id;$body="BEGIN IF NEW.user_id={$id} THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Synthetic photo persistence failure'; END IF; END";
$q=$db->prepare('SELECT ACTION_STATEMENT FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME=?');$q->execute([$name]);$existing=$q->fetchColumn();
if(($argv[1]??'')==='install'){
 if($existing)exit(78);
 $db->exec("CREATE TRIGGER `{$name}` BEFORE INSERT ON uploaded_files FOR EACH ROW {$body}");
 $q->execute([$name]);$actual=$q->fetchColumn();file_put_contents('/runtime/photo-failure-trigger.json',json_encode(['name'=>$name,'id'=>$id,'body_sha256'=>hash('sha256',$actual)]));
}elseif(($argv[1]??'')==='remove'){
 $marker=json_decode(file_get_contents('/runtime/photo-failure-trigger.json'),true,512,JSON_THROW_ON_ERROR);
 if($marker['name']!==$name||$marker['id']!==$id||!$existing||$marker['body_sha256']!==hash('sha256',$existing))exit(78);
 $db->exec("DROP TRIGGER `{$name}`");
}else exit(78);
echo json_encode(['scope'=>'Guarded current synthetic database/subject only','operation'=>$argv[1],'success'=>true]);
