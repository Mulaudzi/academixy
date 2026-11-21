<?php
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
ob_start();require dirname(__DIR__,2).'/api/config/db.php';ob_end_clean();$db=getDB();
if($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint')exit(78);
$input=json_decode(stream_get_contents(STDIN),true,512,JSON_THROW_ON_ERROR);$school=(int)($input['school_id']??0);if($school<1)exit(78);
$check=$db->prepare('SELECT id FROM schools WHERE id=?');$check->execute([$school]);if(!$check->fetchColumn())exit(78);
$code=substr(bin2hex(random_bytes(7)),0,13);$statement=$db->prepare("INSERT INTO classes(school_id,name,grade,class_code,status) VALUES(?,?,?,?,'active')");
$statement->execute([$school,'Ambiguous import A '.bin2hex(random_bytes(3)),'Synthetic',$code]);$statement->execute([$school,'Ambiguous import B '.bin2hex(random_bytes(3)),'Synthetic',$code]);
echo json_encode(['class_code'=>$code],JSON_THROW_ON_ERROR);
