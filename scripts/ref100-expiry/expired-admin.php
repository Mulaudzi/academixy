<?php
// One expired derivative of an already valid, exact owned synthetic admin JWT; never a web endpoint.
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
$run=getenv('CHECKPOINT_RUN');if(!preg_match('/^[0-9]{8}T[0-9]{6}Z$/',$run?:'')||!is_readable('/run/secrets/jwt_secret'))exit(78);
require '/workspace/api/config/db.php';
if(getenv('DB_HOST')!=='127.0.0.1'||getenv('DB_NAME')!=='academixy_local_checkpoint'||!in_array(getenv('DB_PORT'),[false,'','3306'],true))exit(78);
require '/workspace/api/middleware/AuthMiddleware.php';
try{
 if(strlen(JWT_SECRET)<32||!hash_equals(trim(file_get_contents('/run/secrets/jwt_secret')),JWT_SECRET))throw new RuntimeException();
 $input=stream_get_contents(STDIN,16385);if(strlen($input)>16384)throw new RuntimeException();$token=trim($input);$claims=AuthMiddleware::verifyToken($token);if(!$claims||($claims['type']??'')!=='access'||($claims['role']??'')!=='admin')throw new RuntimeException();
 $fixture=json_decode(file_get_contents('/runtime/ref100-fixtures.json'),true,512,JSON_THROW_ON_ERROR);$own=$fixture['schools']['205'];
 if($fixture['run']!==$run||$fixture['tag']!=='REF100-'.$run.'-'||(int)$claims['user_id']!==$own['admin']['id']||(int)$claims['school_id']!==$own['id']||$claims['email']!==$own['admin']['email'])throw new RuntimeException();
 $db=getDB();if($db->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$db->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==$run)throw new RuntimeException();
 $db->exec('SET TRANSACTION READ ONLY');$db->beginTransaction();
 $q=$db->prepare('SELECT id,school_id,email,status,session_version FROM users WHERE id=?');$q->execute([$own['admin']['id']]);$user=$q->fetch(PDO::FETCH_ASSOC);
 if(!$user||$user['status']!=='active'||(int)$user['school_id']!==$own['id']||$user['email']!==$claims['email']||(int)$user['session_version']!==(int)($claims['session_version']??0))throw new RuntimeException();
 $q=$db->prepare('SELECT code FROM schools WHERE id=?');$q->execute([$own['id']]);if($q->fetchColumn()!=='REF100-'.$run.'-205')throw new RuntimeException();
 $q=$db->prepare("SELECT COUNT(*) FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? AND r.role_name='admin'");$q->execute([$user['id']]);if((int)$q->fetchColumn()!==1)throw new RuntimeException();
 $q=$db->prepare('SELECT COUNT(*) FROM revoked_access_tokens WHERE token_hash=? AND expires_at>NOW()');$q->execute([hash('sha256',$token)]);if((int)$q->fetchColumn()!==0)throw new RuntimeException();$db->rollBack();
 $parts=explode('.',$token);$changed=$claims;$changed['exp']=time()-300;$encode=fn($v)=>rtrim(strtr(base64_encode($v),'+/','-_'),'=');$payload=$encode(json_encode($changed,JSON_THROW_ON_ERROR));$expired=$parts[0].'.'.$payload.'.'.$encode(hash_hmac('sha256',$parts[0].'.'.$payload,JWT_SECRET,true));
 $originalWithoutExpiry=$claims;$changedWithoutExpiry=$changed;unset($originalWithoutExpiry['exp'],$changedWithoutExpiry['exp']);if($originalWithoutExpiry!==$changedWithoutExpiry||AuthMiddleware::verifyToken($expired)!==false||$changed['exp']>=time())throw new RuntimeException();
 // Sole stdout: one already-expired token captured in caller memory, never a receipt or argument.
 echo $expired;
}catch(Throwable$e){if(isset($db)&&$db->inTransaction())$db->rollBack();fwrite(STDERR,"Synthetic expired-token derivation refused\n");exit(1);}
