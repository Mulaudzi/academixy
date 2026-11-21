<?php
// New empty synthetic restore targets only. Never an in-place reset or production connection.
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
$run=getenv('CHECKPOINT_RUN');if(!preg_match('/^\d{8}T\d{6}Z$/',(string)$run))exit(78);
require '/opt/academixy/api/database/CanonicalBackup.php';
$options=[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false];
try {
 $secret=trim(file_get_contents('/run/secrets/root_db_password'));
 $source=new PDO('mysql:host=127.0.0.1;port=3306;dbname=academixy_local_checkpoint;charset=utf8mb4','root',$secret,$options);
 if($source->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==$run)exit(78);
} catch(Throwable $e) {echo 'FAIL isolated restore connection or marker'.PHP_EOL;exit(1);}
$nonce=bin2hex(random_bytes(6));$target='academixy_local_restore'.$nonce;
if(!preg_match('/^academixy_local_restore[a-f0-9]{12}$/',$target))exit(78);
$path='/runtime/candidate-backup-'.$nonce.'.json';$report='/runtime/candidate-restore-'.$nonce.'-results.json';$results=[];$record=['scope'=>'Actual current candidate data, private checksum backup, independent NEW schema, no DROP/reset/migration edits/provider or production access','source_database'=>'academixy_local_checkpoint','target_database'=>$target,'backup_basename'=>basename($path),'results'=>&$results];
function verifyCandidate($ok,$name,$detail=null){global $results;if(!$ok)throw new RuntimeException($name);$results[]=['name'=>$name,'status'=>'PASS','detail'=>$detail];}
try{
 $source->exec('SET SESSION TRANSACTION ISOLATION LEVEL REPEATABLE READ');$source->exec('START TRANSACTION WITH CONSISTENT SNAPSHOT');
 $rows=CanonicalBackup::rows($source);$schema=CanonicalMigrator::fingerprint($source);CanonicalBackup::foreignKeys($source);
 $saved=CanonicalBackup::save($source,$path);$source->commit();
 verifyCandidate($saved['tables']===count($rows)&&$saved['rows']===array_sum(array_column($rows,'rows')),'Consistent-snapshot backup captures every current candidate row and trigger',$saved);
 $q=$source->prepare('SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?');$q->execute([$target]);if($q->fetch())throw new RuntimeException('Generated restore target already exists; retained without reset');
 $source->exec('CREATE DATABASE `'.$target.'` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci');
 $clone=new PDO('mysql:host=127.0.0.1;port=3306;dbname='.$target.';charset=utf8mb4','root',$secret,$options);
 verifyCandidate(CanonicalMigrator::tables($clone)===[],'Independently created restore target is empty');
 $restored=CanonicalBackup::restore($clone,$path);
 verifyCandidate(($restored['verified']??false)&&CanonicalBackup::rows($clone)===$rows&&CanonicalMigrator::fingerprint($clone)===$schema,'Actual restore retains exact rows definitions and trigger signatures',$restored);
 CanonicalBackup::foreignKeys($clone);verifyCandidate(true,'Restored foreign-key relationships have no orphans');
 $versions=$clone->query('SELECT version,sha256 FROM schema_migrations ORDER BY version')->fetchAll(PDO::FETCH_KEY_PAIR);$manifest=CanonicalMigrator::manifest();
 $historical=json_decode(file_get_contents('/opt/academixy/api/database/canonical-pre-upload-manifest.json'),true);$historyIntact=count($historical['migrations'])===10&&array_slice($manifest['migrations'],0,10)===$historical['migrations'];foreach($historical['migrations']as$entry)$historyIntact=$historyIntact&&($versions[$entry['version']]??null)===$entry['sha256'];
 $replayHistory=json_decode(file_get_contents('/opt/academixy/api/database/canonical-pre-replay-manifest.json'),true);$historyIntact=$historyIntact&&count($replayHistory['migrations'])===11&&array_slice($manifest['migrations'],0,11)===$replayHistory['migrations'];
 $peopleHistory=json_decode(file_get_contents('/opt/academixy/api/database/canonical-pre-people-import-manifest.json'),true);$historyIntact=$historyIntact&&count($peopleHistory['migrations'])===12&&array_slice($manifest['migrations'],0,12)===$peopleHistory['migrations'];
 $incidentHistory=json_decode(file_get_contents('/opt/academixy/api/database/canonical-pre-driver-incidents-manifest.json'),true);$historyIntact=$historyIntact&&count($incidentHistory['migrations'])===13&&array_slice($manifest['migrations'],0,13)===$incidentHistory['migrations'];
 $driverImportHistory=json_decode(file_get_contents('/opt/academixy/api/database/canonical-pre-driver-import-manifest.json'),true);$historyIntact=$historyIntact&&count($driverImportHistory['migrations'])===14&&array_slice($manifest['migrations'],0,14)===$driverImportHistory['migrations'];
 $schoolProfileHistory=json_decode(file_get_contents('/opt/academixy/api/database/canonical-pre-school-profile-manifest.json'),true);$historyIntact=$historyIntact&&count($schoolProfileHistory['migrations'])===15&&array_slice($manifest['migrations'],0,15)===$schoolProfileHistory['migrations'];
 $workflowHistory=json_decode(file_get_contents('/opt/academixy/api/database/canonical-pre-platform-workflows-manifest.json'),true);$historyIntact=$historyIntact&&count($workflowHistory['migrations'])===16&&array_slice($manifest['migrations'],0,16)===$workflowHistory['migrations'];
 verifyCandidate($historyIntact&&count($versions)===count($manifest['migrations'])&&count($versions)===17,'All sixteen predecessor versions plus the platform-workflow successor persist in the independent clone',['versions'=>array_keys($versions)]);
 $before=CanonicalBackup::rows($clone);$refused=false;try{CanonicalBackup::restore($clone,$path);}catch(RuntimeException $e){if(!str_contains($e->getMessage(),'Restore target must be empty'))throw $e;$refused=true;}
 verifyCandidate($refused&&CanonicalBackup::rows($clone)===$before,'Nonempty restore target is refused without changing any row');
 verifyCandidate(CanonicalBackup::rows($source)===$rows&&CanonicalMigrator::fingerprint($source)===$schema,'Source candidate remains byte-identical after backup and independent restoration');
 // Independently copy the configured current upload store; no metadata/config points to it.
 $store=realpath('/private/uploads');if($store!=='/private/uploads')throw new RuntimeException('Unexpected configured private store');
 $mediaTarget='/runtime/candidate-private-restore-'.$nonce;if(file_exists($mediaTarget)||!mkdir($mediaTarget,0700))throw new RuntimeException('Private restore target already exists or cannot be created');
 $media=[];
 foreach(new RecursiveIteratorIterator(new RecursiveDirectoryIterator($store,FilesystemIterator::SKIP_DOTS))as$file){
  if($file->isLink())throw new RuntimeException('Symbolic links are not admitted to the private media restore');
  if(!$file->isFile())continue;
  $pathReal=$file->getRealPath();if(!str_starts_with($pathReal,$store.'/'))throw new RuntimeException('Private media path escaped store');
  $relative=substr($pathReal,strlen($store)+1);$targetPath=$mediaTarget.'/'.$relative;$parent=dirname($targetPath);
  if(!is_dir($parent)&&!mkdir($parent,0700,true))throw new RuntimeException('Cannot create private restore directory');
  $in=fopen($pathReal,'rb');$out=fopen($targetPath,'xb');if(!$in||!$out)throw new RuntimeException('Cannot copy private media');
  stream_copy_to_stream($in,$out);fclose($in);fclose($out);chmod($targetPath,0600);
  $digest=hash_file('sha256',$pathReal);if(hash_file('sha256',$targetPath)!==$digest)throw new RuntimeException('Restored private media bytes differ');
  $media[$relative]=['bytes'=>filesize($pathReal),'sha256'=>$digest];
 }
 verifyCandidate(count($media)>0,'Configured private media bytes restore to a separate directory with exact hashes',['files'=>count($media),'scope'=>'File-byte copy only; no served-clone or production ownership claim']);
 foreach($media as$relative=>$item)if(hash_file('sha256',$store.'/'.$relative)!==$item['sha256'])throw new RuntimeException('Source private media changed');
 verifyCandidate(true,'Source configured media remains unchanged after independent copy');
 $record['private_media_fingerprints']=$media;$record['private_media_clone_basename']=basename($mediaTarget);
 $record['status']='PASS';$record['row_fingerprints']=$rows;$record['schema_fingerprint']=$schema;
}catch(Throwable $e){if($source->inTransaction())$source->rollBack();$results[]=['name'=>'Candidate backup/restoration operation','status'=>'FAIL','message'=>$e->getMessage()];$record['status']='FAIL';}
$fp=fopen($report,'x');fwrite($fp,json_encode($record,JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR));fclose($fp);chmod($report,0600);
$pointer='/runtime/candidate-restore-latest.json';file_put_contents($pointer,json_encode(['results_file'=>basename($report),'backup_file'=>basename($path),'target_database'=>$target],JSON_THROW_ON_ERROR));
echo $record['status'].' candidate backup/restore; '.count($results).' checks; all source/clone evidence retained'.PHP_EOL;exit($record['status']==='PASS'?0:1);
