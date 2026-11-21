<?php
// Root CLI inside this exact disposable web container; no HTTP debug endpoint.
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1'||getenv('ACADEMIXY_STORAGE_FAULTS')!=='isolated-reviewed-v1')exit(78);
$root=getenv('ACADEMIXY_ROOT');if($root!=='/opt/academixy')exit(78);require $root.'/api/config/db.php';if(getenv('DB_NAME')!=='academixy_local_checkpoint'||!in_array(getenv('DB_HOST'),['127.0.0.1','localhost'],true)||(getenv('DB_PORT')?:'3306')!=='3306')exit(78);$d=getDB();$run=getenv('CHECKPOINT_RUN');
if($d->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$d->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==$run)exit(78);
$f=json_decode(file_get_contents('/runtime/storage-recovery-accounts.json'),true);if($f['run']!==$run)exit(78);
$control='/runtime/storage-recovery-control';if(!is_dir($control))mkdir($control,0700);$config=$root.'/api/.env.local';$original=file_get_contents($config);$originalHash=hash('sha256',$original);$readOnly=null;$results=[];
if(!str_contains($original,"PRIVATE_UPLOAD_PATH=/private/uploads\n"))exit(78);
file_put_contents($control.'/ready.json',json_encode(['run'=>$run,'original_config_sha256'=>$originalHash]));$deadline=microtime(true)+900;
try{
 while(!is_file($control.'/stop')&&microtime(true)<$deadline){
  $request=$control.'/request.json';if(!is_file($request)){usleep(100000);continue;}
  $p=json_decode(file_get_contents($request),true,512,JSON_THROW_ON_ERROR);$nonce=$p['nonce']??'';if(!preg_match('/^[a-f0-9]{24}$/D',$nonce))throw new RuntimeException('Invalid plan');$archived=$control.'/plan-'.$nonce.'.json';if(file_exists($archived))throw new RuntimeException('Repeated plan refused');rename($request,$archived);
  $mode=$p['mode']??'';$a=$f['actors'][$p['actor']??'api']??null;if(!$a)throw new RuntimeException('Fixture actor required');$result=['nonce'=>$nonce,'mode'=>$mode];
  if($mode==='disk'||$mode==='readonly'){
   $selected='/checkpoint-upload-disk';if(realpath($selected)!==$selected)throw new RuntimeException('Bounded private mount missing');
   $changed=preg_replace('/^PRIVATE_UPLOAD_PATH=.*$/m','PRIVATE_UPLOAD_PATH='.$selected,$original);file_put_contents($config,$changed);
   if($mode==='readonly'){
    $readOnly=$selected.'/school_group_'.$a['school'].'/'.$a['school'].'/users/'.$a['id'].'/document';if(!is_dir($readOnly))mkdir($readOnly,0700,true);
    $path=$selected;foreach(explode('/',substr($readOnly,strlen($selected)+1))as$segment){$path.='/'.$segment;chown($path,33);chgrp($path,33);chmod($path,0700);}chmod($readOnly,0500);
   }
   $result['selected_private_root']=$selected;
  }elseif($mode==='restore'){
   if($readOnly!==null){chmod($readOnly,0700);$readOnly=null;}file_put_contents($config,$original);$result['canonical_config_restored']=hash_file('sha256',$config)===$originalHash;
  }elseif($mode==='snapshot'){
   $result['files']=[];foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator('/checkpoint-upload-disk',FilesystemIterator::SKIP_DOTS))as$file){if($file->isLink())throw new RuntimeException('Unexpected bounded-store symlink');if($file->isFile())$result['files'][]=['relative'=>substr($file->getPathname(),strlen('/checkpoint-upload-disk/')),'bytes'=>$file->getSize(),'sha256'=>hash_file('sha256',$file->getPathname())];}
  }elseif($mode==='kill-staged'){
   $key=$p['key']??'';if(!preg_match('/^[a-f0-9-]{36}$/D',$key))throw new RuntimeException('Operation key required');$q=$d->prepare("SELECT * FROM upload_operations WHERE actor_user_id=? AND school_id=? AND operation_key=? AND status='IN_PROGRESS'");$q->execute([$a['id'],$a['school'],$key]);$row=$q->fetch();if(!$row)throw new RuntimeException('No owned in-progress operation');
   $body=json_decode($row['request_json'],true);if(!str_starts_with($body['file_name'],$f['prefix']))throw new RuntimeException('Fixture filename required');$events=file('/runtime/upload-operation-trace.jsonl',FILE_IGNORE_NEW_LINES);$chosen=null;
   foreach($events as$line){$event=json_decode($line,true);if(($event['run']??null)===$run&&(int)($event['operation_row']??0)===(int)$row['id']&&($event['phase']??null)==='stage_verified')$chosen=$event;}
   if(!$chosen||microtime(true)-$chosen['wall_time']>10)throw new RuntimeException('Recent matching staged worker required');$pid=(int)$chosen['pid'];if($pid<2||!str_contains(file_get_contents('/proc/'.$pid.'/cmdline'),'apache2'))throw new RuntimeException('Only the exact local Apache child may be stopped');
   exec('/bin/kill -9 '.$pid,$unused,$code);if($code!==0)throw new RuntimeException('Owned worker signal failed');$result+=['stopped_matching_apache_child'=>$pid,'operation_row'=>(int)$row['id'],'stage_verified_event'=>$chosen];
  }else throw new RuntimeException('Unknown local plan');
  $result['config_sha256']=hash_file('sha256',$config);$results[]=$result;file_put_contents($control.'/response-'.$nonce.'.json',json_encode($result));
 }
}finally{
 if($readOnly!==null)chmod($readOnly,0700);file_put_contents($config,$original);
 $ok=hash_file('sha256',$config)===$originalHash;file_put_contents($control.'/finished.json',json_encode(['run'=>$run,'restored_exact_original_config'=>$ok,'original_config_sha256'=>$originalHash,'plans'=>$results],JSON_PRETTY_PRINT));if(!$ok)exit(1);
}
