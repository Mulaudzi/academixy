<?php
if(PHP_SAPI!=='cli' || getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(1);
require '/opt/academixy/api/database/CanonicalMigrator.php';
require '/opt/academixy/api/database/CanonicalBackup.php';
$secret=trim(file_get_contents('/run/secrets/root_db_password'));
$options=[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false];
$root=new PDO('mysql:host=127.0.0.1;port=3306;charset=utf8mb4','root',$secret,$options);
$nonce=bin2hex(random_bytes(5));$schemas=[];$results=[];$manifest=CanonicalMigrator::manifest();
register_shutdown_function(function(){global $nonce,$schemas,$results;$error=error_get_last();if($error&&in_array($error['type'],[E_ERROR,E_PARSE,E_CORE_ERROR,E_COMPILE_ERROR],true)){$results[]=['name'=>'Migration test process completed','status'=>'FAIL','message'=>'Fatal test failure; raw command log retained'];file_put_contents('/runtime/checkpoint-2b-migration-tests-'.$nonce.'.json',json_encode(['scope'=>'Isolated synthetic scenarios retained','schemas'=>$schemas,'results'=>$results],JSON_PRETTY_PRINT));}});
function database($case):PDO {
    global $root,$nonce,$schemas,$secret,$options;
    $name='academixy_local_ck2'.$nonce.$case;
    $q=$root->prepare('SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?');$q->execute([$name]);
    if($q->fetch())throw new RuntimeException('Scenario schema already exists; retained without reset');
    $root->exec("CREATE DATABASE `$name` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci");$schemas[$case]=$name;
    return new PDO('mysql:host=127.0.0.1;port=3306;dbname='.$name.';charset=utf8mb4','root',$secret,$options);
}
function expect($condition,$message='Assertion failed'):void {if(!$condition)throw new RuntimeException($message);}
function refused($fn,$needle):void {try{$fn();}catch(Throwable $e){expect(str_contains($e->getMessage(),$needle),'Unexpected refusal: '.$e->getMessage());return;}throw new RuntimeException('Operation unexpectedly succeeded');}
function test($name,$fn):void {global $results;try{$detail=$fn();$results[]=['name'=>$name,'status'=>'PASS','detail'=>$detail];echo "PASS $name\n";}catch(Throwable $e){$results[]=['name'=>$name,'status'=>'FAIL','message'=>$e->getMessage()];echo "FAIL $name: ".$e->getMessage()."\n";}}
function ledger(PDO $db):void {$db->exec('CREATE TABLE schema_migrations(version VARCHAR(100) PRIMARY KEY,sha256 CHAR(64) NOT NULL,applied_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)');}

$fresh=database('fresh');
test('Empty synthetic initialization uses the complete manifest',function()use($fresh,$manifest){
 $r=CanonicalMigrator::apply($fresh);expect(count($r['migrations'])===count($manifest['migrations']));
 // Preserve every historical table delta before checking the additive import successor.
 $historicalPath='/opt/academixy/api/database/canonical-pre-upload-manifest.json';
 expect(hash_file('sha256',$historicalPath)==='5a49a13b691c9feb6c549b19adf2d176482f580e3ea2f38108432481f695d3ec','Historical manifest changed');
 $historical=json_decode(file_get_contents($historicalPath),true,512,JSON_THROW_ON_ERROR);
 expect(count($historical['migrations'])===10&&array_slice($manifest['migrations'],0,10)===$historical['migrations']);
 $predecessor=database('predecessor');CanonicalMigrator::apply($predecessor,$historical);
 $replayHistoryPath='/opt/academixy/api/database/canonical-pre-replay-manifest.json';
 expect(hash_file('sha256',$replayHistoryPath)==='cd4c0d8fe5979ec6504aec8278e206f28d017b6c8529f86a86c21e83fa40204f','Pre-replay manifest changed');
 $replayHistory=json_decode(file_get_contents($replayHistoryPath),true,512,JSON_THROW_ON_ERROR);
 expect(count($replayHistory['migrations'])===11&&array_slice($manifest['migrations'],0,11)===$replayHistory['migrations']);
 $uploadPredecessor=database('uploadpredecessor');CanonicalMigrator::apply($uploadPredecessor,$replayHistory);
 $peopleHistoryPath='/opt/academixy/api/database/canonical-pre-people-import-manifest.json';
 expect(hash_file('sha256',$peopleHistoryPath)==='d3c22d28ae4186e793dac48770f802f9fb807b2cd82a632eee5b02da07768e7e','Pre-import manifest changed');
 $peopleHistory=json_decode(file_get_contents($peopleHistoryPath),true,512,JSON_THROW_ON_ERROR);
 expect(count($peopleHistory['migrations'])===12&&array_slice($manifest['migrations'],0,12)===$peopleHistory['migrations']);
 $peoplePredecessor=database('peoplepredecessor');CanonicalMigrator::apply($peoplePredecessor,$peopleHistory);
 $incidentHistoryPath='/opt/academixy/api/database/canonical-pre-driver-incidents-manifest.json';
 expect(hash_file('sha256',$incidentHistoryPath)==='fb21282730e2a6292c368f630b99de50fdb93d7548ef0bce40dc729bd63f1445','Pre-driver-incident manifest changed');
 $incidentHistory=json_decode(file_get_contents($incidentHistoryPath),true,512,JSON_THROW_ON_ERROR);
 expect(count($incidentHistory['migrations'])===13&&array_slice($manifest['migrations'],0,13)===$incidentHistory['migrations']);
 $incidentPredecessor=database('incidentpredecessor');CanonicalMigrator::apply($incidentPredecessor,$incidentHistory);
 $driverImportHistoryPath='/opt/academixy/api/database/canonical-pre-driver-import-manifest.json';
 expect(hash_file('sha256',$driverImportHistoryPath)==='f5533a28b3771380167947d0d6c36b16fe938d5736c1b197c91549c36cd814af','Pre-driver-import manifest changed');
 $driverImportHistory=json_decode(file_get_contents($driverImportHistoryPath),true,512,JSON_THROW_ON_ERROR);
 expect(count($driverImportHistory['migrations'])===14&&array_slice($manifest['migrations'],0,14)===$driverImportHistory['migrations']);
 $driverImportPredecessor=database('driverimportpredecessor');CanonicalMigrator::apply($driverImportPredecessor,$driverImportHistory);
 $old=CanonicalMigrator::tables($predecessor);$previous=CanonicalMigrator::tables($uploadPredecessor);$replay=CanonicalMigrator::tables($peoplePredecessor);$people=CanonicalMigrator::tables($incidentPredecessor);$incidents=CanonicalMigrator::tables($driverImportPredecessor);$current=CanonicalMigrator::tables($fresh);
 expect(count($old)===119,'Unexpected historical canonical table count');
 expect(count($previous)===120&&array_values(array_diff($previous,$old))===['upload_operations']&&array_diff($old,$previous)===[],'Unexpected upload successor table delta');
 expect(count($replay)===121&&array_values(array_diff($replay,$previous))===['upload_replay_receipts']&&array_diff($previous,$replay)===[],'Unexpected replay successor table delta');
 expect(count($people)===122&&array_values(array_diff($people,$replay))===['people_imports']&&array_diff($replay,$people)===[],'Unexpected people import successor table delta');
 expect(count($incidents)===123&&array_values(array_diff($incidents,$people))===['driver_incident_requests']&&array_diff($people,$incidents)===[],'Unexpected driver incident successor table delta');
 expect($current===$incidents,'Driver import successor must not add or remove tables');
 foreach(CanonicalMigrator::schema($driverImportPredecessor)as$table=>$sha)if($table!=='people_imports')expect((CanonicalMigrator::schema($fresh)[$table]??null)===$sha,'Pre-driver-import definition changed: '.$table);
 expect(CanonicalMigrator::schema($driverImportPredecessor)['people_imports']!==CanonicalMigrator::schema($fresh)['people_imports'],'Driver import resource definition did not change');
 $resource=$fresh->query("SHOW COLUMNS FROM people_imports LIKE 'resource'")->fetch();expect(str_contains($resource['Type'],"'drivers'"),'Driver import resource is unavailable');
 $definitions=CanonicalMigrator::schema($fresh);foreach(CanonicalMigrator::schema($predecessor)as$table=>$sha)expect(($definitions[$table]??null)===$sha,'Historic definition changed: '.$table);
 expect($r['ddl_transactional']===false);return $r;
});
$driverUpgrade=database('driverimportupgrade');$driverHistory=json_decode(file_get_contents('/opt/academixy/api/database/canonical-pre-driver-import-manifest.json'),true,512,JSON_THROW_ON_ERROR);CanonicalMigrator::apply($driverUpgrade,$driverHistory);
$driverUpgrade->exec("INSERT INTO schools(name,code,school_code,email) VALUES('Driver import upgrade','DRIVERUPGRADE','DRVUPGRADE001','driver-upgrade@example.test')");
$driverUpgrade->prepare("INSERT INTO users(first_name,last_name,email,password,user_code,school_id,status) VALUES('Driver','Upgrade','driver-upgrade-user@example.test',?,?,1,'active')")->execute([password_hash(bin2hex(random_bytes(20)),PASSWORD_DEFAULT),'DRVUSER000001']);
$driverUpgrade->prepare("INSERT INTO people_imports(import_token,actor_user_id,school_id,resource,request_hash,state,preview_json,response_json) VALUES(?,1,1,'students',?,'PREVIEWED',?,NULL),(?,1,1,'staff',?,'COMMITTED','{\"redacted\":true}',?)")->execute(['00000000-0000-4000-8000-000000000001',str_repeat('1',64),'{"resource":"students","rows":[]}','00000000-0000-4000-8000-000000000002',str_repeat('2',64),'{"status":201,"body":{"success":true}}']);
$driverUpgradeBefore=$driverUpgrade->query('SELECT * FROM people_imports ORDER BY id')->fetchAll(PDO::FETCH_ASSOC);
test('Driver import enum upgrade preserves receipts, constraints and all five resource values',function()use($driverUpgrade,$driverUpgradeBefore){
 CanonicalMigrator::apply($driverUpgrade);expect($driverUpgrade->query('SELECT * FROM people_imports ORDER BY id')->fetchAll(PDO::FETCH_ASSOC)===$driverUpgradeBefore,'Existing import receipts changed during enum upgrade');
 $indexes=$driverUpgrade->query("SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='people_imports'")->fetchAll(PDO::FETCH_COLUMN);expect(in_array('uq_people_import_token',$indexes,true)&&in_array('uq_people_import_request',$indexes,true),'Import unique indexes were not preserved');
 $trigger=$driverUpgrade->query("SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE() AND TRIGGER_NAME='people_import_identity_immutable'")->fetchColumn();expect((int)$trigger===1,'Import identity trigger was not preserved');
 foreach(['teachers','parents','drivers']as$offset=>$resource){$token=sprintf('00000000-0000-4000-8000-%012d',$offset+3);$driverUpgrade->prepare('INSERT INTO people_imports(import_token,actor_user_id,school_id,resource,request_hash,preview_json) VALUES(?,1,1,?,?,?)')->execute([$token,$resource,str_repeat((string)($offset+3),64),json_encode(['resource'=>$resource,'rows'=>[]],JSON_THROW_ON_ERROR)]);}
 expect($driverUpgrade->query('SELECT COUNT(DISTINCT resource) FROM people_imports')->fetchColumn()==5,'Not all import resource values are accepted');
 try{$driverUpgrade->exec("UPDATE people_imports SET request_hash='".str_repeat('9',64)."' WHERE id=1");throw new RuntimeException('Import identity trigger accepted mutation');}catch(PDOException $e){expect($e->getCode()==='45000','Unexpected identity trigger refusal');}
 try{$driverUpgrade->prepare("INSERT INTO people_imports(import_token,actor_user_id,school_id,resource,request_hash,preview_json) VALUES('00000000-0000-4000-8000-000000000099',1,1,'students',?,'{}')")->execute([str_repeat('1',64)]);throw new RuntimeException('Import request uniqueness accepted duplicate');}catch(PDOException $e){expect($e->getCode()==='23000','Unexpected unique request refusal');}
});
test('Repeat execution preserves every row and definition',function()use($fresh){$before=CanonicalBackup::rows($fresh);$schema=CanonicalMigrator::fingerprint($fresh);$r=CanonicalMigrator::apply($fresh);expect(CanonicalBackup::rows($fresh)===$before);expect(CanonicalMigrator::fingerprint($fresh)===$schema);expect(count(array_filter($r['migrations'],fn($m)=>$m['status']!=='ALREADY_APPLIED'))===0);});

$legacy=database('upgrade');$base=file_get_contents('/opt/academixy/api/database/schema.sql');$legacy->exec(substr($base,0,strpos($base,'-- DEMO DATA')));
$legacy->exec("INSERT INTO schools(name,code) VALUES('Synthetic upgrade school','UPGRADE001')");
$legacy->prepare("INSERT INTO users(email,password,school_id,status,first_name,last_name) VALUES(?,?,1,'active','Synthetic','Upgrade')")->execute(['upgrade@example.test',password_hash(bin2hex(random_bytes(20)),PASSWORD_DEFAULT)]);
$legacy->exec("INSERT INTO classes(school_id,name,grade) VALUES(1,'Synthetic class','8')");
$legacy->exec("INSERT INTO students(school_id,student_id,first_name,last_name,class_id) VALUES(1,'UPGRADE-STUDENT','Synthetic','Learner',1)");
$legacy->exec("INSERT INTO parents(school_id,parent_id,first_name,last_name,user_id) VALUES(1,'UPGRADE-PARENT','Synthetic','Guardian',1)");
$legacy->exec("INSERT INTO student_parents(student_id,parent_id,relation) VALUES(1,1,'guardian')");ledger($legacy);
foreach(['20261110_core','20261110_core_integrity','20261110_core_sessions'] as $version){$file='/opt/academixy/api/database/migrations/'.$version.'.php';$fn=require $file;$fn($legacy);$legacy->prepare('INSERT INTO schema_migrations(version,sha256) VALUES(?,?)')->execute([$version,hash_file('sha256',$file)]);}
test('Existing verified core upgrades without changing original rows or relationships',function()use($legacy){$before=CanonicalBackup::rows($legacy);$r=CanonicalMigrator::apply($legacy);$after=CanonicalBackup::rows($legacy);foreach($before as $table=>$digest)if($table!=='schema_migrations')expect($after[$table]===$digest,'Existing rows changed in '.$table);expect($legacy->query('SELECT COUNT(*) FROM student_parents WHERE student_id=1 AND parent_id=1')->fetchColumn()==1);return $r;});

$partial=database('partial');
test('Interrupted DDL remains visible and is not called rollback',function()use($partial){refused(fn()=>CanonicalMigrator::apply($partial,null,function($version,$step){if($version==='20261111_modules'&&$step===1)throw new RuntimeException('Synthetic interruption');}),'Synthetic interruption');expect(in_array('documents',CanonicalMigrator::tables($partial),true),'Committed DDL evidence missing');$state=$partial->query("SELECT status,step_count FROM canonical_migration_runs WHERE version='20261111_modules'")->fetch();expect($state['status']==='FAILED'&&(int)$state['step_count']===1);return ['ddl_remains'=>true,'state'=>$state];});
test('Failed partial migration refuses automatic retry without changing evidence',function()use($partial){$before=CanonicalBackup::rows($partial);$schema=CanonicalMigrator::fingerprint($partial);refused(fn()=>CanonicalMigrator::apply($partial),'Interrupted, failed');expect(CanonicalBackup::rows($partial)===$before&&CanonicalMigrator::fingerprint($partial)===$schema);});
$started=database('started');ledger($started);
$started->exec("CREATE TABLE canonical_migration_runs(version VARCHAR(100) PRIMARY KEY,sha256 CHAR(64),status VARCHAR(20),step_count INT,started_at DATETIME,finished_at DATETIME,schema_fingerprint CHAR(64),error_code VARCHAR(100))");
$started->prepare("INSERT INTO canonical_migration_runs(version,sha256,status) VALUES(?,?,'STARTED')")->execute([$manifest['migrations'][0]['version'],$manifest['migrations'][0]['sha256']]);
test('Unfinished STARTED marker refuses continuation',function()use($started){$before=CanonicalBackup::rows($started);refused(fn()=>CanonicalMigrator::apply($started),'Interrupted, failed');expect(CanonicalBackup::rows($started)===$before);});

foreach(['unknown','changed'] as $kind){$db=database($kind);ledger($db);$db->exec('CREATE TABLE sentinel(id INT PRIMARY KEY,value VARCHAR(50))');$db->exec("INSERT INTO sentinel VALUES(1,'synthetic preservation marker')");$version=$kind==='unknown'?'unknown_version':'20261110_core';$db->prepare('INSERT INTO schema_migrations(version,sha256) VALUES(?,?)')->execute([$version,str_repeat('0',64)]);test($kind.' applied ledger identity is rejected before writes',function()use($db){$before=CanonicalBackup::rows($db);$schema=CanonicalMigrator::fingerprint($db);refused(fn()=>CanonicalMigrator::apply($db),'Unknown applied version or changed applied checksum');expect(CanonicalBackup::rows($db)===$before&&CanonicalMigrator::fingerprint($db)===$schema);});}
$source=database('source');$bad=$manifest;$bad['migrations'][0]['sha256']=str_repeat('0',64);
test('Changed migration source hash is rejected before any DDL',function()use($source,$bad){refused(fn()=>CanonicalMigrator::apply($source,$bad),'Migration source checksum drift');expect(CanonicalMigrator::tables($source)===[]);});
$prerequisite=database('prerequisite');$prerequisite->exec('CREATE TABLE sentinel(id INT PRIMARY KEY)');$prerequisite->exec('INSERT INTO sentinel VALUES(1)');
test('Untracked pre-existing data and missing prerequisites are preserved',function()use($prerequisite){$before=CanonicalBackup::rows($prerequisite);refused(fn()=>CanonicalMigrator::apply($prerequisite),'Pre-existing schema lacks');expect(CanonicalBackup::rows($prerequisite)===$before);});
test('Production-style environment is refused without data changes',function()use($fresh){$before=CanonicalBackup::rows($fresh);putenv('APP_ENV=production');try{refused(fn()=>CanonicalMigrator::apply($fresh),'Local synthetic migration scope required');}finally{putenv('APP_ENV=local');}expect(CanonicalBackup::rows($fresh)===$before);});
test('Production-style backup is refused before writing a file',function()use($fresh,$nonce){$path='/runtime/refused-backup-'.$nonce.'.json';putenv('APP_ENV=production');try{refused(fn()=>CanonicalBackup::save($fresh,$path),'Isolated backup/restore scope required');}finally{putenv('APP_ENV=local');}expect(!file_exists($path));});

test('Concurrent migration lock refuses another executor',function()use($fresh,$secret,$options){$name=$fresh->query('SELECT DATABASE()')->fetchColumn();$other=new PDO('mysql:host=127.0.0.1;port=3306;dbname='.$name,'root',$secret,$options);$lock='academixy-migrate-'.$name;$q=$other->prepare('SELECT GET_LOCK(?,0)');$q->execute([$lock]);try{refused(fn()=>CanonicalMigrator::apply($fresh),'Migration already running');}finally{$q=$other->prepare('SELECT RELEASE_LOCK(?)');$q->execute([$lock]);}});
$drift=database('drift');CanonicalMigrator::apply($drift);$drift->exec('ALTER TABLE contacts ADD COLUMN unexpected_value INT NULL');
test('Applied schema drift is rejected without compensating DDL',function()use($drift){$before=CanonicalMigrator::fingerprint($drift);refused(fn()=>CanonicalMigrator::apply($drift),'Applied schema drift');expect(CanonicalMigrator::fingerprint($drift)===$before);});

test('Ordinary web database credentials cannot CREATE or ALTER schema',function()use($options){$password=trim(file_get_contents('/run/secrets/runtime_db_password'));$runtime=new PDO('mysql:host=127.0.0.1;port=3306;dbname=academixy_local_checkpoint','academixy_checkpoint_runtime',$password,$options);foreach(['CREATE TABLE ck2_forbidden_schema_probe(id INT)','ALTER TABLE schools ADD COLUMN ck2_forbidden_column INT NULL'] as $sql){try{$runtime->exec($sql);}catch(PDOException $e){expect(in_array($e->errorInfo[1]??0,[1044,1142,1227],true),'Expected privilege denial');continue;}throw new RuntimeException('Web credentials unexpectedly changed schema; evidence retained');}});

// Seed real module relationships for the backup and trigger acceptance, using only synthetic rows.
$legacy->exec("INSERT INTO schools(name,code) VALUES('Synthetic second upgrade school','UPGRADE002')");
$legacy->exec("INSERT INTO contacts(school_id,first_name,email) VALUES(1,'Own','own@example.test'),(2,'Foreign','foreign@example.test')");
$legacy->exec("INSERT INTO contact_groups(school_id,name,created_by) VALUES(1,'Own group',1),(2,'Foreign group',1)");
$legacy->exec("INSERT INTO campaigns(school_id,campaign_type,name,message,created_by) VALUES(1,'email','Own campaign','Synthetic only',1),(2,'email','Foreign campaign','Synthetic only',1)");
$legacy->exec('INSERT INTO contact_group_members(group_id,contact_id) VALUES(1,1)');
$legacy->exec('INSERT INTO campaign_groups(campaign_id,group_id) VALUES(1,1)');
$legacy->exec('INSERT INTO campaign_recipients(campaign_id,contact_id) VALUES(1,1)');
$legacy->exec("INSERT INTO payroll_periods(school_id,name,start_date,end_date,pay_date) VALUES(1,'Synthetic','2026-11-01','2026-11-30','2026-12-01'),(2,'Foreign','2026-11-01','2026-11-30','2026-12-01')");
$legacy->exec("INSERT INTO payroll_records(school_id,period_id,employee_id,gross_pay,net_pay) VALUES(1,1,1,100,100)");
test('Database triggers reject cross-school module associations and ownership changes',function()use($legacy){foreach(['INSERT INTO contact_group_members(group_id,contact_id) VALUES(1,2)','INSERT INTO campaign_groups(campaign_id,group_id) VALUES(1,2)','INSERT INTO campaign_recipients(campaign_id,contact_id) VALUES(1,2)','UPDATE contacts SET school_id=2 WHERE id=1','INSERT INTO payroll_records(school_id,period_id,employee_id,gross_pay,net_pay) VALUES(1,2,1,1,1)'] as $sql){try{$legacy->exec($sql);}catch(PDOException $e){expect($e->getCode()==='45000');continue;}throw new RuntimeException('Cross-school database association accepted');}});
$backup='/runtime/canonical-backup-'.$nonce.'.json';
test('Logical backup captures actual rows, schema, triggers and checksum',fn()=>CanonicalBackup::save($legacy,$backup));
$restored=database('restore');
test('Actual restore to a new empty schema preserves every row and relationship',function()use($restored,$backup,$legacy){$r=CanonicalBackup::restore($restored,$backup);expect(CanonicalBackup::rows($restored)===CanonicalBackup::rows($legacy));CanonicalMigrator::apply($restored);return $r;});
test('Restore refuses a nonempty target without changing it',function()use($legacy,$backup){$before=CanonicalBackup::rows($legacy);refused(fn()=>CanonicalBackup::restore($legacy,$backup),'Restore target must be empty');expect(CanonicalBackup::rows($legacy)===$before);});

$report=['scope'=>'New isolated synthetic schemas only; no resets, drops, production connections or DDL rollback claims','schemas'=>$schemas,'backup_basename'=>basename($backup),'results'=>$results];
file_put_contents('/runtime/checkpoint-2b-migration-tests-'.$nonce.'.json',json_encode($report,JSON_PRETTY_PRINT));
exit(count(array_filter($results,fn($r)=>$r['status']==='FAIL'))?1:0);
