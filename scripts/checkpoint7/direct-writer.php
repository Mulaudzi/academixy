<?php
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
$input=json_decode(stream_get_contents(STDIN),true,512,JSON_THROW_ON_ERROR);$name=$input['database'];if(!preg_match('/^academixy_local_ck7[a-z0-9]+$/',$name))exit(78);
$db=new PDO('mysql:host=127.0.0.1;port=3306;dbname='.$name.';charset=utf8mb4','root',trim(file_get_contents('/run/secrets/root_db_password')),[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION]);
if($db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==getenv('CHECKPOINT_RUN'))exit(78);
$row=$input['row'];unset($row['id']);$row['grade_code']=substr(bin2hex(random_bytes(7)),0,13);foreach(array_keys($row)as$key)if(!preg_match('/^[a-z0-9_]+$/',$key))exit(78);
while(microtime(true)<$input['release_at'])usleep(1000);
try{$db->beginTransaction();$names=implode(',',array_map(fn($n)=>'`'.$n.'`',array_keys($row)));$db->prepare('INSERT INTO grades('.$names.') VALUES('.implode(',',array_fill(0,count($row),'?')).')')->execute(array_values($row));$id=$db->lastInsertId();$db->commit();echo json_encode(['status'=>'inserted','id'=>$id]);}
catch(PDOException $e){if($db->inTransaction())$db->rollBack();if($e->getCode()==='23000'&&str_contains($e->getMessage(),'uq_grades_school_exam_student'))echo json_encode(['status'=>'rejected_duplicate']);else{echo json_encode(['status'=>'FAIL','message'=>$e->getMessage()]);exit(1);}}
