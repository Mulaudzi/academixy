<?php
if (PHP_SAPI !== 'cli') exit(1);
require_once __DIR__.'/../../api/database/CanonicalMigrator.php';
require_once __DIR__.'/../../api/services/ContactSyncService.php';

$host=getenv('DB_HOST');$port=(int)getenv('DB_PORT');$name=getenv('DB_NAME');$out=getenv('CHECKPOINT_ARTIFACT_DIR');
if($host!=='127.0.0.1'||$port<1024||!preg_match('/^academixy_local_[a-z0-9]+$/',$name)||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')throw new RuntimeException('Isolated synthetic MariaDB scope required');
if(!$out||!is_dir($out))throw new RuntimeException('Existing checkpoint artifact directory required');
$db=new PDO("mysql:host={$host};port={$port};dbname={$name};charset=utf8mb4",getenv('DB_USERNAME')?:'root',getenv('DB_PASSWORD')?:'',[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);
$migration=CanonicalMigrator::apply($db);
$last=end($migration['migrations']);
if(($last['version']??null)!=='20261121_contact_sync'||!in_array($last['status']??null,['APPLIED','ALREADY_APPLIED'],true))throw new RuntimeException('Contact migration was not applied');

$db->prepare("INSERT INTO schools(name,code,email,status) VALUES(?,?,?,'active')")->execute(['Contact Lifecycle Test School','CONTACT-LIFECYCLE','contact-lifecycle@synthetic.test']);$school=(int)$db->lastInsertId();
$db->prepare("INSERT INTO users(email,password,first_name,last_name,phone,school_id,status) VALUES(?,?,?,?,?,?,'active')")->execute(['student@contact.synthetic.test',password_hash(bin2hex(random_bytes(32)),PASSWORD_DEFAULT),'Ada','Lovelace','+27110000000',$school]);$user=(int)$db->lastInsertId();
$db->prepare("INSERT INTO students(student_id,user_id,school_id,first_name,last_name,status) VALUES(?,?,?,?,?,'active')")->execute(['CONTACT-STUDENT',$user,$school,'Ada','Lovelace']);$student=(int)$db->lastInsertId();
$sync=new ContactSyncService($db);
$db->beginTransaction();$contact=$sync->syncSourceRecord($school,$user,'student',$student);$db->commit();
$db->prepare("UPDATE contacts SET is_opted_out=TRUE,opted_out_reason='Synthetic consent test' WHERE id=?")->execute([$contact]);
$db->prepare('UPDATE users SET email=?,phone=? WHERE id=?')->execute(['updated@contact.synthetic.test','+27110000001',$user]);
$db->prepare('UPDATE students SET first_name=? WHERE id=? AND school_id=?')->execute(['Augusta',$student,$school]);
$db->beginTransaction();$same=$sync->syncSourceRecord($school,$user,'student',$student);$db->commit();
$row=$db->query('SELECT * FROM contacts WHERE id='.(int)$contact)->fetch();
if($same!==$contact||$row['first_name']!=='Augusta'||$row['email']!=='updated@contact.synthetic.test'||!(int)$row['is_opted_out']||$row['opted_out_reason']!=='Synthetic consent test')throw new RuntimeException('Identity synchronization or consent preservation failed');
if((int)$db->query("SELECT COUNT(*) FROM contacts WHERE school_id={$school} AND source_type='student' AND source_id={$student}")->fetchColumn()!==1)throw new RuntimeException('Contact synchronization duplicated its source');
$db->prepare("UPDATE students SET status='inactive' WHERE id=? AND school_id=?")->execute([$student,$school]);$db->beginTransaction();$sync->syncSourceRecord($school,$user,'student',$student);$db->commit();
if((int)$db->query('SELECT source_active FROM contacts WHERE id='.(int)$contact)->fetchColumn()!==0)throw new RuntimeException('Archived source remained active');
$db->prepare("UPDATE students SET status='active' WHERE id=? AND school_id=?")->execute([$student,$school]);$db->beginTransaction();$sync->syncSourceRecord($school,$user,'student',$student);$db->commit();
$row=$db->query('SELECT source_active,is_opted_out FROM contacts WHERE id='.(int)$contact)->fetch();if(!(int)$row['source_active']||!(int)$row['is_opted_out'])throw new RuntimeException('Reactivation failed or changed consent');
$columns=$db->query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='contacts' AND COLUMN_NAME IN ('source_type','source_id','source_active') ORDER BY COLUMN_NAME")->fetchAll(PDO::FETCH_COLUMN);
if($columns!==['source_active','source_id','source_type'])throw new RuntimeException('Contact source columns are incomplete');
$result=['status'=>'PASS','database'=>$name,'migrations'=>count($migration['migrations']),'tables'=>$migration['tables'],'schema_fingerprint'=>$migration['schema_fingerprint'],'contact_id'=>$contact,'source_columns'=>$columns,'checks'=>['canonical migration applied','source contact created once','identity synchronized','opt-out preserved','archive hidden','reactivation restored without consent change']];
file_put_contents($out.'/result.json',json_encode($result,JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES),LOCK_EX);
echo json_encode($result,JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES)."\n";
