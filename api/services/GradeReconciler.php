<?php
require_once __DIR__.'/ExamGradeWriter.php';
require_once __DIR__.'/../database/CanonicalBackup.php';
/** Offline synthetic-clone reconciliation. No HTTP exposure or automatic winner selection. */
class GradeReconciler {
    private static function scope(PDO $db):string {
        $name=(string)$db->query('SELECT DATABASE()')->fetchColumn();
        if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1'||!preg_match('/^academixy_local_ck7[a-z0-9]+$/',$name))throw new RuntimeException('Reconciliation requires an isolated checkpoint7 clone');
        if($db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==getenv('CHECKPOINT_RUN'))throw new RuntimeException('Clone custody marker mismatch');
        return $name;
    }
    public static function fingerprint(PDO $db):array {
        $rows=$db->query('SELECT * FROM grades ORDER BY id')->fetchAll(PDO::FETCH_ASSOC);
        $encoded=array_map(fn($row)=>json_encode($row,JSON_THROW_ON_ERROR),$rows);sort($encoded,SORT_STRING);
        return ['rows'=>count($rows),'sha256'=>hash('sha256',json_encode($encoded))];
    }
    private static function backup(string $path):array {
        $receipt=json_decode(file_get_contents($path),true,512,JSON_THROW_ON_ERROR);
        if(hash('sha256',json_encode($receipt['payload'],JSON_THROW_ON_ERROR))!==$receipt['sha256'])throw new RuntimeException('Backup checksum mismatch');
        return $receipt;
    }
    private static function groups(PDO $db,bool $lock=false):array {
        $groups=$db->query('SELECT school_id,exam_id,student_id FROM grades WHERE exam_id IS NOT NULL GROUP BY school_id,exam_id,student_id HAVING COUNT(*)>1 ORDER BY school_id,exam_id,student_id')->fetchAll(PDO::FETCH_ASSOC);$out=[];
        foreach($groups as$g){$q=$db->prepare('SELECT * FROM grades WHERE school_id=? AND exam_id=? AND student_id=? ORDER BY id'.($lock?' FOR UPDATE':''));$q->execute(array_values($g));$out[implode(':',array_values($g))]=$q->fetchAll(PDO::FETCH_ASSOC);}
        return $out;
    }
    public static function plan(PDO $db,array $decisions,string $backupPath,string $reviewer):array {
        $name=self::scope($db);$backup=self::backup($backupPath);
        if($reviewer===''||strlen($reviewer)>120)throw new RuntimeException('Explicit reviewer label required');
        if(self::fingerprint($db)!==$backup['payload']['row_fingerprints']['grades'])throw new RuntimeException('Clone grade rows differ from pinned original backup');
        $groups=self::groups($db);$seen=[];
        foreach($decisions as&$d){
            foreach(['school_id','exam_id','student_id','keeper_id']as$key)if(!isset($d[$key])||!is_int($d[$key])||$d[$key]<=0)throw new RuntimeException('Invalid decision identity');
            if(!isset($d['reason'])||!is_string($d['reason'])||trim($d['reason'])===''||strlen($d['reason'])>4000||!isset($d['normalize_calculation'])||!is_bool($d['normalize_calculation']))throw new RuntimeException('Explicit reason and calculation decision required');
            $key=$d['school_id'].':'.$d['exam_id'].':'.$d['student_id'];
            if(isset($seen[$key])||!isset($groups[$key])||!in_array($d['keeper_id'],array_map(fn($r)=>(int)$r['id'],$groups[$key]),true))throw new RuntimeException('Decision does not identify one exact existing keeper');
            $seen[$key]=true;$d['group_sha256']=hash('sha256',json_encode($groups[$key],JSON_THROW_ON_ERROR));
        }unset($d);
        if(count($seen)!==count($groups)||!$groups)throw new RuntimeException('Plan must explicitly cover every current duplicate group');
        return ['format'=>1,'database'=>$name,'run_id'=>getenv('CHECKPOINT_RUN'),'reviewer'=>$reviewer,'source_backup_sha256'=>$backup['sha256'],'schema_sha256'=>CanonicalMigrator::fingerprint($db),'grades_before'=>self::fingerprint($db),'decisions'=>$decisions];
    }
    public static function apply(PDO $db,array $plan,string $expectedSha,string $backupPath,?callable $fault=null):array {
        $name=self::scope($db);
        if($db->inTransaction())throw new RuntimeException('Independent reconciliation transaction required');
        if(hash('sha256',json_encode($plan,JSON_THROW_ON_ERROR))!==$expectedSha)throw new RuntimeException('Reviewed plan checksum mismatch');
        if(($plan['database']??null)!==$name||($plan['run_id']??null)!==getenv('CHECKPOINT_RUN'))throw new RuntimeException('Plan target mismatch');
        $backup=self::backup($backupPath);if($backup['sha256']!==$plan['source_backup_sha256'])throw new RuntimeException('Pinned backup changed');
        $lock='academixy-migrate-'.$name;$q=$db->prepare('SELECT GET_LOCK(?,0)');$q->execute([$lock]);if((int)$q->fetchColumn()!==1)throw new RuntimeException('Migration/reconciliation already running');
        try {
            if(CanonicalMigrator::fingerprint($db)!==$plan['schema_sha256'])throw new RuntimeException('Plan schema changed');
            $q=$db->prepare('SELECT id FROM grade_reconciliations WHERE plan_sha256=?');$q->execute([$expectedSha]);if($q->fetch())throw new RuntimeException('Plan already applied; inspect its immutable receipt');
            // The clone is not wired to any web API; row locks also fence direct concurrent DML.
            $db->beginTransaction();$db->query('SELECT id FROM grades ORDER BY id FOR UPDATE')->fetchAll();
            if(self::fingerprint($db)!==$plan['grades_before']||$plan['grades_before']!==$backup['payload']['row_fingerprints']['grades'])throw new RuntimeException('Plan grade snapshot changed');
            if($db->query("SELECT 1 FROM information_schema.KEY_COLUMN_USAGE WHERE REFERENCED_TABLE_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME='grades' LIMIT 1")->fetchColumn())throw new RuntimeException('Grade dependants require reviewed reference handling');
            $groups=self::groups($db,true);$seen=[];$journal=[];$removed=0;
            foreach($plan['decisions']as$i=>$d){
                $key=$d['school_id'].':'.$d['exam_id'].':'.$d['student_id'];
                if(isset($seen[$key])||!isset($groups[$key])||hash('sha256',json_encode($groups[$key],JSON_THROW_ON_ERROR))!==$d['group_sha256'])throw new RuntimeException('Plan group changed');$seen[$key]=true;
                $rows=$groups[$key];$keep=null;foreach($rows as$row)if((int)$row['id']===$d['keeper_id'])$keep=$row;
                if(!$keep)throw new RuntimeException('Keeper no longer exists');
                $q=$db->prepare('SELECT * FROM exams WHERE id=? AND school_id=? FOR UPDATE');$q->execute([$d['exam_id'],$d['school_id']]);$exam=$q->fetch(PDO::FETCH_ASSOC);
                if(!$exam||(int)$keep['class_id']!==(int)$exam['class_id']||(int)$keep['subject_id']!==(int)$exam['subject_id'])throw new RuntimeException('Keeper exam context is invalid');
                [$score,$pct,$letter]=ExamGradeWriter::score($keep['marks_obtained'],(float)$exam['total_marks']);
                if((float)$keep['percentage']!==$pct||$keep['grade_letter']!==$letter){
                    if(!$d['normalize_calculation'])throw new RuntimeException('Calculation correction needs an explicit decision');
                    $db->prepare('UPDATE grades SET percentage=?,grade_letter=?,updated_at=NOW() WHERE id=?')->execute([$pct,$letter,$d['keeper_id']]);
                }
                $q=$db->prepare('SELECT * FROM grades WHERE id=?');$q->execute([$d['keeper_id']]);$after=$q->fetch(PDO::FETCH_ASSOC);
                $original=json_encode($rows,JSON_THROW_ON_ERROR);$afterJson=json_encode($after,JSON_THROW_ON_ERROR);$id=bin2hex(random_bytes(16));
                $db->prepare('INSERT INTO grade_reconciliations(id,plan_sha256,school_id,exam_id,student_id,keeper_id,reviewer,reason,source_backup_sha256,before_rows,before_sha256,after_row,after_sha256) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)')->execute([$id,$expectedSha,$d['school_id'],$d['exam_id'],$d['student_id'],$d['keeper_id'],$plan['reviewer'],$d['reason'],$backup['sha256'],$original,hash('sha256',$original),$afterJson,hash('sha256',$afterJson)]);
                if($fault)$fault('after_archive',$i,$db);
                foreach($rows as$row)if((int)$row['id']!==$d['keeper_id']){$q=$db->prepare('DELETE FROM grades WHERE id=? AND school_id=? AND exam_id=? AND student_id=?');$q->execute([$row['id'],$d['school_id'],$d['exam_id'],$d['student_id']]);if($q->rowCount()!==1)throw new RuntimeException('Superseded row changed');$removed++;}
                if($fault)$fault('after_delete',$i,$db);$journal[]=$id;
            }
            if(count($seen)!==count($groups)||self::groups($db))throw new RuntimeException('Unreviewed duplicate group remains');
            $db->commit();return ['plan_sha256'=>$expectedSha,'journal_ids'=>$journal,'superseded_rows_archived'=>$removed,'active_grades'=>self::fingerprint($db),'source_backup_sha256'=>$backup['sha256'],'isolated_clone_only'=>true];
        }finally{if($db->inTransaction())$db->rollBack();$q=$db->prepare('SELECT RELEASE_LOCK(?)');$q->execute([$lock]);}
    }
}
