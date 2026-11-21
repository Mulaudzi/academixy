<?php
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
require dirname(__DIR__,2).'/api/config/db.php';if(getenv('DB_NAME')!=='academixy_local_checkpoint'||!in_array(getenv('DB_HOST'),['127.0.0.1','localhost'],true)||(getenv('DB_PORT')?:'3306')!=='3306')exit(78);$d=getDB();$run=getenv('CHECKPOINT_RUN');$f=json_decode(file_get_contents('/runtime/storage-recovery-accounts.json'),true);$a=$f['actors'][$argv[1]??'api']??null;
if(!$a||$f['run']!==$run||$d->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$d->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==$run)exit(78);
try{$d->beginTransaction();$q=$d->prepare('SELECT id FROM users WHERE id=? FOR UPDATE');$q->execute([$a['id']]);if(!$q->fetch())exit(78);echo "LOCKED\n";flush();$r=[STDIN];$w=[];$e=[];stream_select($r,$w,$e,25);}finally{if($d->inTransaction())$d->rollBack();}echo "RELEASED\n";
