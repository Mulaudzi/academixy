<?php
// Synthetic school-row barrier and same-runtime-user SQL observer; no data/schema writes.
if (PHP_SAPI !== 'cli' || getenv('APP_ENV') !== 'local' || getenv('ACADEMIXY_CHECKPOINT') !== 'isolated-synthetic-v1' || getenv('DB_NAME') !== 'academixy_local_checkpoint' || !is_readable('/run/secrets/runtime_db_password')) exit(78);
$mode=$argv[1]??'';$a=$argv[2]??'';$b=$argv[3]??'';$tag=$argv[4]??'';$run=getenv('CHECKPOINT_RUN');
if (!preg_match('/^[0-9]{8}T[0-9]{6}Z$/',$run?:'') || !in_array($mode,['hold','observe'],true) || !ctype_digit($a) || !ctype_digit($b) || $a===$b || !preg_match('/^[A-Za-z0-9-]+$/',$tag) || !str_starts_with($tag,'ADB-'.$run.'-')) exit(78);
try {
    $db=new PDO('mysql:host=127.0.0.1;port=3306;dbname=academixy_local_checkpoint;charset=utf8mb4','academixy_checkpoint_runtime',trim(file_get_contents('/run/secrets/runtime_db_password')),[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
    if ($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint' || $db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==$run) exit(78);
    $q=$db->prepare("SELECT id,first_name,school_id,status FROM admissions WHERE id IN (?,?) AND school_id=1 AND first_name LIKE ?");$q->execute([(int)$a,(int)$b,$tag.'%']);$rows=$q->fetchAll();
    if(count($rows)!==2 || array_filter($rows,fn($r)=>$r['status']!=='accepted'))exit(78);
    if($mode==='observe'){
        $all=$db->query('SELECT ID,STATE,INFO FROM information_schema.PROCESSLIST WHERE ID<>CONNECTION_ID() AND DB=DATABASE() AND INFO IS NOT NULL')->fetchAll();$out=[];
        foreach($all as$row){$sql=$row['INFO'];
            if(preg_match('/\bINSERT\s+INTO\s+students\b/i',$sql)){$row['kind']='student_insert';$out[]=$row;}
            elseif(preg_match('/\bFROM\s+schools\b[\s\S]*FOR\s+UPDATE/i',$sql)){$row['kind']='school_lock';$out[]=$row;}
        }
        echo json_encode($out,JSON_THROW_ON_ERROR);exit;
    }
    $db->beginTransaction();$q=$db->query('SELECT id FROM schools WHERE id=1 FOR UPDATE');if(!$q->fetchColumn())throw new RuntimeException();
    echo "LOCKED\n";flush();fgets(STDIN);$db->rollBack();echo "RELEASED\n";
}catch(Throwable$e){if(isset($db)&&$db->inTransaction())$db->rollBack();fwrite(STDERR,"Synthetic admissions barrier failed\n");exit(1);}
