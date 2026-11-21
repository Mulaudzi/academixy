<?php
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
require dirname(__DIR__,2).'/api/config/db.php';$db=getDB();$run=getenv('CHECKPOINT_RUN');
if($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==$run||file_exists('/runtime/checkpoint8-fixtures.json'))exit(78);
$f=json_decode(file_get_contents('/runtime/workflow6-fixtures.json'),true,512,JSON_THROW_ON_ERROR);$code=fn()=>substr(bin2hex(random_bytes(7)),0,13);$password=bin2hex(random_bytes(20));$email='checkpoint8-'.$code().'@synthetic.test';
$db->beginTransaction();try{
$q=$db->prepare("INSERT INTO users(school_id,user_code,email,password,first_name,last_name,status) VALUES(1,?,?,?,'Checkpoint8','SecondTeacher','active')");$q->execute([$code(),$email,password_hash($password,PASSWORD_BCRYPT)]);$user=(int)$db->lastInsertId();
$q=$db->prepare("INSERT INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE role_name='teacher'");$q->execute([$user]);if($q->rowCount()!==1)throw new RuntimeException('Synthetic teacher role missing');
$q=$db->prepare("INSERT INTO teachers(school_id,user_id,employee_id,teacher_code,first_name,last_name,email,status) VALUES(1,?,?,?,'Checkpoint8','SecondTeacher',?,'active')");$q->execute([$user,'CP8'.$code(),$code(),$email]);$teacher=(int)$db->lastInsertId();
$db->prepare('INSERT INTO teacher_classes(teacher_id,class_id) VALUES(?,?)')->execute([$teacher,$f['largeClass']]);$db->prepare('INSERT INTO teacher_subjects(teacher_id,subject_id) VALUES(?,?)')->execute([$teacher,$f['subject']]);
$db->commit();file_put_contents('/runtime/checkpoint8-fixtures.json',json_encode(['second'=>['email'=>$email,'password'=>$password],'teacher'=>$teacher,'user'=>$user,'base'=>$f],JSON_THROW_ON_ERROR));echo "Prepared separate synthetic teacher and assignments; credentials retained privately\n";
}finally{if($db->inTransaction())$db->rollBack();}
