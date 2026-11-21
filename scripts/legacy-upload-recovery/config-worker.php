<?php
// CLI-only local synthetic fault adapter. No HTTP entry point or production configuration.
if (PHP_SAPI !== 'cli' || getenv('APP_ENV') !== 'local' || getenv('ACADEMIXY_CHECKPOINT') !== 'isolated-synthetic-v1') exit(78);
$root=getenv('ACADEMIXY_ROOT');if($root!=='/opt/academixy')exit(78);
require $root.'/api/config/db.php';
$run=getenv('CHECKPOINT_RUN');
if(!preg_match('/^\d{8}T\d{6}Z$/D',$run)||getenv('DB_NAME')!=='academixy_local_checkpoint'||getenv('DB_HOST')!=='127.0.0.1'||getenv('DB_PORT')!=='3306')exit(78);
$db=getDB();
if($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==$run)exit(78);
$fixture=json_decode(file_get_contents('/runtime/storage-recovery-accounts.json'),true,512,JSON_THROW_ON_ERROR);if($fixture['run']!==$run)exit(78);
$control=getenv('LEGACY_UPLOAD_CONTROL');if(!preg_match('#^/runtime/legacy-upload-(negative|fixed|browser)-1/control$#D',(string)$control)||!mkdir($control,0700))exit(78);
$config=$root.'/api/.env.local';$original=file_get_contents($config);$hash=hash('sha256',$original);
if(!str_contains($original,"DB_PORT=3306\n")||!str_contains($original,"PRIVATE_UPLOAD_PATH=/private/uploads\n"))exit(78);
file_put_contents($control.'/ready.json',json_encode(['run'=>$run,'original_config_sha256'=>$hash]));$plans=[];$deadline=microtime(true)+900;
try {
 while(!is_file($control.'/stop')&&microtime(true)<$deadline){
  $request=$control.'/request.json';if(!is_file($request)){usleep(50000);continue;}
  $p=json_decode(file_get_contents($request),true,512,JSON_THROW_ON_ERROR);$nonce=$p['nonce']??'';
  if(!preg_match('/^[a-f0-9]{24}$/D',$nonce)||file_exists($control.'/plan-'.$nonce.'.json'))throw new RuntimeException('Invalid or repeated local plan');
  rename($request,$control.'/plan-'.$nonce.'.json');$mode=$p['mode']??'';
  if($mode==='proxy')file_put_contents($config,preg_replace('/^DB_PORT=3306$/m','DB_PORT=3307',$original));
  elseif($mode==='restore')file_put_contents($config,$original);
  else throw new RuntimeException('Unsupported local plan');
  $result=['mode'=>$mode,'config_sha256'=>hash_file('sha256',$config),'canonical_config_restored'=>hash_file('sha256',$config)===$hash];
  $plans[]=$result;file_put_contents($control.'/response-'.$nonce.'.json',json_encode($result));
 }
} finally {
 file_put_contents($config,$original);$ok=hash_file('sha256',$config)===$hash;
 file_put_contents($control.'/finished.json',json_encode(['run'=>$run,'restored_exact_original_config'=>$ok,'original_config_sha256'=>$hash,'plans'=>$plans],JSON_PRETTY_PRINT));if(!$ok)exit(1);
}
