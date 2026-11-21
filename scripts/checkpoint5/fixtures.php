<?php
// CLI-only, exact current synthetic database marker. No real credentials/data or migration changes.
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
require dirname(__DIR__,2).'/api/config/db.php';$db=getDB();$run=getenv('CHECKPOINT_RUN');
if(!preg_match('/^\d{8}T\d{6}Z$/',$run)||$db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==$run||file_exists('/runtime/workflow5-fixtures.json'))exit(78);
$accounts=json_decode(file_get_contents('/runtime/checkpoint3-accounts.json'),true,512,JSON_THROW_ON_ERROR);
$core=json_decode(file_get_contents('/runtime/security-fixtures.json'),true,512,JSON_THROW_ON_ERROR);
$code=fn()=>substr(bin2hex(random_bytes(7)),0,13);$prefix='WF5-'.substr($run,9,6);$out=['prefix'=>$prefix,'core'=>$core];
$db->beginTransaction();
try{
    foreach(['large'=>'8','other'=>'9']as$key=>$grade){
        $q=$db->prepare("INSERT INTO classes(school_id,name,grade,capacity,academic_year,class_code,status) VALUES(1,?,?,5000,?,?,'active')");$q->execute([$prefix.' '.$key,$grade,date('Y'),$code()]);$out[$key.'Class']=(int)$db->lastInsertId();
    }
    $db->prepare('INSERT INTO teacher_classes(teacher_id,class_id) VALUES(?,?)')->execute([$core['teacher'],$out['largeClass']]);
    $q=$db->prepare("INSERT INTO subjects(school_id,name,code,subject_code,status) VALUES(1,?,?,?,'active')");$q->execute([$prefix.' Subject','WF5-'.$code(),$code()]);$out['subject']=(int)$db->lastInsertId();
    $db->prepare('INSERT IGNORE INTO teacher_subjects(teacher_id,subject_id) VALUES(?,?)')->execute([$core['teacher'],$out['subject']]);

    $insert=$db->prepare("INSERT INTO students(school_id,student_id,student_code,first_name,last_name,date_of_birth,grade,class_id,status) VALUES(1,?,?,?,'Synthetic','2012-01-01','8',?,'active')");
    $out['students']=[];
    for($i=1;$i<=101;$i++){$insert->execute(['WF5'.$code(),$code(),sprintf('WF5Student%03d',$i),$out['largeClass']]);$out['students'][]=(int)$db->lastInsertId();}
    $insert->execute(['WF5'.$code(),$code(),'WF5Peer',$core['class']]);$out['peer']=(int)$db->lastInsertId();
    foreach(['large'=>$out['largeClass'],'family'=>$core['class'],'other'=>$out['otherClass'],'legacy'=>$out['largeClass']]as$key=>$class){
        $q=$db->prepare("INSERT INTO exams(school_id,name,exam_type,subject_id,class_id,date,total_marks,passing_marks,term,academic_year,exam_code,status,created_by) VALUES(1,?,'class_test',?,?,CURDATE(),100,40,4,?,?,'scheduled',?)");
        $q->execute([$prefix.' '.$key.' exam',$out['subject'],$class,date('Y'),$code(),$accounts['admin']['id']]);$out[$key.'Exam']=(int)$db->lastInsertId();$out[$key.'Name']=$prefix.' '.$key.' exam';
    }
    $out['constraint_enforced']=(bool)$db->query("SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='grades' AND INDEX_NAME='uq_grades_school_exam_student' AND NON_UNIQUE=0 LIMIT 1")->fetchColumn();
    $q=$db->prepare('INSERT INTO grades(school_id,student_id,exam_id,subject_id,class_id,marks_obtained,grade_letter,percentage,term,academic_year,graded_by) VALUES(1,?,?,?,?,?,?,?,4,?,?)');
    foreach([[$out['students'][0],$out['legacyExam'],$out['largeClass'],11],[$out['students'][0],$out['legacyExam'],$out['largeClass'],22],[$out['students'][0],$out['largeExam'],$out['largeClass'],61],[$out['students'][1],$out['largeExam'],$out['largeClass'],35],[$core['student'],$out['familyExam'],$core['class'],83],[$out['peer'],$out['familyExam'],$core['class'],27]]as[$student,$exam,$class,$value]){
        $values=[$student,$exam,$out['subject'],$class,$value,$value>=80?'A':'F',$value,date('Y'),$accounts['admin']['id']];
        if($out['constraint_enforced']&&$exam===$out['legacyExam']&&$value===22){
            try{$q->execute($values);throw new RuntimeException('Database accepted a constrained duplicate');}catch(PDOException $error){if($error->getCode()!=='23000'||!str_contains($error->getMessage(),'uq_grades_school_exam_student'))throw $error;$out['constraint_duplicate_rejected']=true;}
        }else $q->execute($values);
    }
    $db->commit();
    file_put_contents('/runtime/workflow5-fixtures.json',json_encode($out,JSON_THROW_ON_ERROR|JSON_PRETTY_PRINT));
    echo "Guarded workflow fixtures created: 101-student roster, assigned teacher and family/foreign-class checks\n";
}catch(Throwable $e){if($db->inTransaction())$db->rollBack();fwrite(STDERR,"Synthetic workflow fixture creation failed: ".$e->getMessage()."\n");exit(1);}
