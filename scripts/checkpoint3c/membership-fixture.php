<?php
// Test-only service exercise, never a web endpoint or arbitrary SQL writer.
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
require dirname(__DIR__,2).'/api/services/MultiSchoolUserService.php';
$db=getDB();
if($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==getenv('CHECKPOINT_RUN'))exit(78);
$subject=json_decode(file_get_contents('/runtime/checkpoint3c-subject.json'),true,512,JSON_THROW_ON_ERROR);
$q=$db->prepare('SELECT email,user_code FROM users WHERE id=?');$q->execute([$subject['id']]);$row=$q->fetch();
if(!$row||$row['user_code']!==$subject['code']||!preg_match('/^cp3c-membership-[0-9]+@checkpoint3\.test$/',$row['email']))exit(78);
$schools=json_decode(file_get_contents('/runtime/checkpoint3-schools.json'),true,512,JSON_THROW_ON_ERROR);
$service=new MultiSchoolUserService();$action=$argv[1]??'';
if($action==='grant')$result=$service->addUserToSchool($subject['id'],$schools['linked'],'staff',false,'full');
elseif($action==='remove')$result=$service->removeUserFromSchool($subject['id'],$schools['linked']);
else exit(78);
if(empty($result['success']))exit(1);
echo json_encode(['success'=>true,'scope'=>'Synthetic subject only; real service and MariaDB']);
