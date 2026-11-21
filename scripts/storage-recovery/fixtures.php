<?php
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
require dirname(__DIR__,2).'/api/config/db.php';
if(getenv('DB_NAME')!=='academixy_local_checkpoint'||!in_array(getenv('DB_HOST'),['127.0.0.1','localhost'],true)||(getenv('DB_PORT')?:'3306')!=='3306')exit(78);$d=getDB();$run=getenv('CHECKPOINT_RUN');
if(!preg_match('/^\d{8}T\d{6}Z$/',(string)$run)||$d->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$d->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==$run)exit(78);
$claim=fopen('/runtime/storage-recovery-fixture-claim.json','x');if(!$claim)exit(78);fwrite($claim,json_encode(['run'=>$run,'one_shot'=>true]));fclose($claim);
$q=$d->query("SELECT id FROM roles WHERE role_name='admin'");$role=(int)$q->fetchColumn();if(!$role)exit(78);
$prefix='STORAGE-'.$run.'-';$actors=[];$code=fn()=>substr(bin2hex(random_bytes(7)),0,13);
$insert=function($table,$values)use($d){if(!in_array($table,['schools','users','user_roles','classes','students'],true))exit(78);$columns=array_keys($values);$d->prepare('INSERT INTO `'.$table.'` (`'.implode('`,`',$columns).'`) VALUES('.implode(',',array_fill(0,count($columns),'?')).')')->execute(array_values($values));return(int)$d->lastInsertId();};
try{
 $d->beginTransaction();$schools=[];
 foreach(['own','foreign']as$kind)$schools[$kind]=$insert('schools',['name'=>$prefix.$kind,'code'=>$prefix.$kind,'school_code'=>$code()]);
 foreach(['api','quota','foreign','chromium','firefox','webkit']as$label){
  $school=$schools[$label==='foreign'?'foreign':'own'];$password=bin2hex(random_bytes(24));$email=strtolower($prefix.$label).'@storage-recovery.test';$userCode=$code();
  $id=$insert('users',['school_id'=>$school,'first_name'=>'Storage','last_name'=>$label,'email'=>$email,'password'=>password_hash($password,PASSWORD_DEFAULT),'user_code'=>$userCode,'status'=>'active']);$insert('user_roles',['user_id'=>$id,'role_id'=>$role]);
  $class=$insert('classes',['school_id'=>$school,'name'=>$prefix.$label,'grade'=>'8','capacity'=>30,'class_code'=>$code()]);$studentCode=$code();$student=$insert('students',['school_id'=>$school,'class_id'=>$class,'first_name'=>'Storage','last_name'=>$label,'student_id'=>$prefix.$label,'student_code'=>$studentCode,'date_of_birth'=>'2012-01-01']);
  $actors[$label]=['id'=>$id,'school'=>$school,'email'=>$email,'password'=>$password,'role'=>'admin','code'=>$userCode,'student'=>$student,'student_code'=>$studentCode];
 }
 $d->commit();$path='/runtime/storage-recovery-accounts.json';$f=fopen($path,'x');if(!$f)throw new RuntimeException('Existing fixture credentials refused');fwrite($f,json_encode(['run'=>$run,'prefix'=>$prefix,'actors'=>$actors],JSON_PRETTY_PRINT));fclose($f);chmod($path,0600);echo 'Created only new storage recovery synthetic actors'.PHP_EOL;
}catch(Throwable $e){if($d->inTransaction())$d->rollBack();throw $e;}
