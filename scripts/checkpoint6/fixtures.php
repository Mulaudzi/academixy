<?php
// CLI-only, exact current synthetic database marker. No real credentials/data or migration changes.
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
require dirname(__DIR__,2).'/api/config/db.php';$db=getDB();$run=getenv('CHECKPOINT_RUN');
if(!preg_match('/^\d{8}T\d{6}Z$/',$run)||$db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==$run||file_exists('/runtime/workflow6-fixtures.json'))exit(78);
$data=json_decode(file_get_contents('/runtime/workflow5-fixtures.json'),true,512,JSON_THROW_ON_ERROR);
$code=fn()=>substr(bin2hex(random_bytes(7)),0,13);
$db->beginTransaction();
try {
$q=$db->prepare("INSERT INTO subjects(school_id,name,code,subject_code,status) VALUES(1,'WF6 Unassigned Subject',?,?,'active')");$q->execute(['WF6-'.$code(),$code()]);$data['unassignedSubject']=(int)$db->lastInsertId();
$q=$db->prepare("INSERT INTO students(school_id,student_id,student_code,first_name,last_name,date_of_birth,grade,class_id,status) VALUES(1,?,?,'WF6Unassigned','Synthetic','2012-01-01','9',?,'active')");$q->execute(['WF6'.$code(),$code(),$data['otherClass']]);$data['unassignedStudent']=(int)$db->lastInsertId();
$q=$db->prepare('INSERT INTO teacher_subjects(teacher_id,subject_id) SELECT ?,? WHERE NOT EXISTS(SELECT 1 FROM teacher_subjects WHERE teacher_id=? AND subject_id=?)');
$q->execute([$data['core']['teacher'],$data['subject'],$data['core']['teacher'],$data['subject']]);
$db->commit();
file_put_contents('/runtime/workflow6-fixtures.json',json_encode($data,JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT));
echo "Guarded synthetic subject assignment and unassigned-class fixtures prepared\n";
}finally{if($db->inTransaction())$db->rollBack();}
