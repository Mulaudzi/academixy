<?php
// New-only synthetic reference fixtures; CLI local checkpoint only. Never an application endpoint.
if (PHP_SAPI !== 'cli' || getenv('APP_ENV') !== 'local' || getenv('ACADEMIXY_CHECKPOINT') !== 'isolated-synthetic-v1') exit(78);
require dirname(__DIR__,2).'/api/config/db.php';
require dirname(__DIR__,2).'/api/database/CanonicalMigrator.php';
$run=getenv('CHECKPOINT_RUN'); $nonce=$argv[1]??'';
if (getenv('DB_HOST')!=='127.0.0.1' || getenv('DB_NAME')!=='academixy_local_checkpoint' || !in_array(getenv('DB_PORT'),[false,'','3306'],true) || !preg_match('/^[0-9]{8}T[0-9]{6}Z$/',$run?:'') || !preg_match('/^[a-f0-9]{24}$/',$nonce) || !is_dir('/runtime')) exit(78);
$claimPath='/runtime/ref100-fixture-claim.json';$credentialsPath='/runtime/ref100-fixtures.json';
if(file_exists($credentialsPath))exit(78);
$claim=fopen($claimPath,'x');if(!$claim)exit(78);chmod($claimPath,0600);
fwrite($claim,json_encode(['run'=>$run,'nonce_sha256'=>hash('sha256',$nonce),'state'=>'claimed-no-retry']));fclose($claim);
try {
 $db=getDB();if($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==$run)throw new RuntimeException('marker');
 $schemaBefore=CanonicalMigrator::schema($db);$prefix='REF100-'.$run.'-';
 $q=$db->prepare('SELECT id FROM schools WHERE code LIKE ?');$q->execute([$prefix.'%']);if($q->fetch())throw new RuntimeException('existing fixture namespace');
 $roles=[];foreach(['admin','teacher','parent','student','staff']as$role){$q=$db->prepare('SELECT id FROM roles WHERE role_name=?');$q->execute([$role]);$ids=$q->fetchAll(PDO::FETCH_COLUMN);if(count($ids)!==1)throw new RuntimeException('existing role required');$roles[$role]=(int)$ids[0];}
 $manifest=['run'=>$run,'tag'=>$prefix,'nonce_sha256'=>hash('sha256',$nonce),'schools'=>[],'actors'=>[]];$db->beginTransaction();
 $insert=function($table,$values)use($db){$allowed=['schools','users','user_roles','classes','teachers','parents','subjects','students','staff','teacher_classes','teacher_subjects','student_parents'];if(!in_array($table,$allowed,true))throw new RuntimeException('table');$columns=array_keys($values);$db->prepare('INSERT INTO `'.$table.'` (`'.implode('`,`',$columns).'`) VALUES ('.implode(',',array_fill(0,count($columns),'?')).')')->execute(array_values($values));return(int)$db->lastInsertId();};
 $code=fn()=>substr(bin2hex(random_bytes(7)),0,13);
 $account=function($school,$role,$kind)use($insert,$roles,$prefix,$code){$email=strtolower($prefix.$school.'-'.$kind).'@ref100.test';$password=bin2hex(random_bytes(24));$userCode=$code();$id=$insert('users',['school_id'=>$school,'first_name'=>'Reference','last_name'=>'Equal','email'=>$email,'password'=>password_hash($password,PASSWORD_DEFAULT),'user_code'=>$userCode,'status'=>'active']);$insert('user_roles',['user_id'=>$id,'role_id'=>$roles[$role]]);return['id'=>$id,'school'=>$school,'role'=>$role,'email'=>$email,'password'=>$password,'code'=>$userCode];};
 foreach([0,1,99,100,101,205]as$count){
  $school=$insert('schools',['name'=>$prefix.$count,'code'=>$prefix.$count,'school_code'=>$code(),'email'=>strtolower($prefix.$count).'@ref100.test']);$admin=$account($school,'admin','admin');$ids=['classes'=>[],'teachers'=>[],'parents'=>[],'subjects'=>[],'students'=>[],'users'=>[$admin['id']]];$actors=[];
  if($count===205)foreach(['teacher','parent','student','staff']as$role){$actors[$role]=$account($school,$role,$role);$ids['users'][]=$actors[$role]['id'];}
  for($i=0;$i<$count;$i++){
   $ids['classes'][]=$insert('classes',['school_id'=>$school,'name'=>'Reference Equal','grade'=>'8','capacity'=>500,'class_code'=>$code()]);
   $ids['subjects'][]=$insert('subjects',['school_id'=>$school,'name'=>'Reference Equal','code'=>'R'.($i+1),'subject_code'=>$code()]);
   $ids['teachers'][]=$insert('teachers',['school_id'=>$school,'first_name'=>'Reference','last_name'=>'Equal','employee_id'=>$prefix.$school.'-T'.$i,'teacher_code'=>$code(),'user_id'=>$i===0?($actors['teacher']['id']??null):null]);
   $ids['parents'][]=$insert('parents',['school_id'=>$school,'first_name'=>'Reference','last_name'=>'Equal','parent_id'=>$prefix.$school.'-P'.$i,'parent_code'=>$code(),'user_id'=>$i===0?($actors['parent']['id']??null):null]);
  }
  if($count===205){
   for($i=0;$i<200;$i++){$extra=$account($school,'staff','extra'.$i);$ids['users'][]=$extra['id'];}
   foreach($ids['classes']as$i=>$class)$ids['students'][]=$insert('students',['school_id'=>$school,'class_id'=>$class,'first_name'=>'Reference','last_name'=>'Equal','student_id'=>$prefix.$school.'-S'.$i,'student_code'=>$code(),'user_id'=>$i===0?$actors['student']['id']:null,'date_of_birth'=>'2012-01-01']);
   foreach([0,204]as$i){$insert('teacher_classes',['teacher_id'=>$ids['teachers'][0],'class_id'=>$ids['classes'][$i]]);$insert('teacher_subjects',['teacher_id'=>$ids['teachers'][0],'subject_id'=>$ids['subjects'][$i]]);}
   $insert('student_parents',['student_id'=>$ids['students'][0],'parent_id'=>$ids['parents'][0],'relation'=>'guardian','is_primary'=>1]);
   $insert('staff',['school_id'=>$school,'user_id'=>$actors['staff']['id'],'first_name'=>'Reference','last_name'=>'Equal','employee_id'=>$prefix.$school.'-staff','staff_code'=>$code()]);
   $manifest['actors']=$actors;
  }
  $manifest['schools'][(string)$count]=['id'=>$school,'count'=>$count,'admin'=>$admin,'ids'=>$ids];
 }
 if(CanonicalMigrator::schema($db)!==$schemaBefore)throw new RuntimeException('schema changed');
 $db->commit();
 // Exclusive creation: a post-commit IO failure must retain claim/SQL and must never be blindly retried.
 $file=fopen($credentialsPath,'x');if(!$file)throw new RuntimeException('credential receipt failed');chmod($credentialsPath,0600);$json=json_encode($manifest,JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR);if(fwrite($file,$json)!==strlen($json))throw new RuntimeException('credential receipt incomplete');fclose($file);
 echo json_encode(['status'=>'PASS','run'=>$run,'counts'=>array_map(fn($s)=>['school_id'=>$s['id'],'reference_count'=>$s['count'],'students'=>count($s['ids']['students']),'users'=>count($s['ids']['users'])],$manifest['schools']),'schema_sha256'=>hash('sha256',json_encode($schemaBefore))],JSON_THROW_ON_ERROR)."\n";
}catch(Throwable$e){if(isset($db)&&$db->inTransaction())$db->rollBack();fwrite(STDERR,"REF100 synthetic fixture refused or failed; retain one-shot claim and inspect SQL before any recovery\n");exit(1);}
