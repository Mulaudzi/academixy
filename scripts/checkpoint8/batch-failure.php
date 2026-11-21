<?php
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
require dirname(__DIR__,2).'/api/config/db.php';require dirname(__DIR__,2).'/api/database/CanonicalMigrator.php';$d=getDB();$mode=$argv[1]??'';$id=$argv[2]??'';$student=$argv[3]??'';
if($d->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$d->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==getenv('CHECKPOINT_RUN')||!ctype_digit($id)||!ctype_digit($student)||!in_array($mode,['install','remove'],true))exit(78);
$q=$d->prepare("SELECT id FROM exams WHERE id=? AND school_id=1 AND name LIKE 'CP8-%'");$q->execute([$id]);if(!$q->fetchColumn())exit(78);
$statement="BEGIN IF NEW.exam_id=".(int)$id." AND NEW.student_id=".(int)$student." THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Checkpoint8 controlled later insert refusal'; END IF; END";
$q=$d->query("SELECT ACTION_STATEMENT FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME='checkpoint8_batch_failure'");$existing=$q->fetchColumn();
if($mode==='install'){if($existing!==false)exit(78);$before=CanonicalMigrator::fingerprint($d);$d->exec('CREATE TRIGGER checkpoint8_batch_failure BEFORE INSERT ON grades FOR EACH ROW '.$statement);echo json_encode(['installed'=>true,'before_schema'=>$before]);}
else{if($existing!==$statement)exit(78);$d->exec('DROP TRIGGER checkpoint8_batch_failure');echo json_encode(['removed'=>true,'after_schema'=>CanonicalMigrator::fingerprint($d)]);}
