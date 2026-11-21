<?php
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
require dirname(__DIR__,2).'/api/config/db.php';$d=getDB();if($d->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$d->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==getenv('CHECKPOINT_RUN'))exit(78);$id=$argv[1]??'';if(!ctype_digit($id))exit(78);
$d->beginTransaction();$q=$d->prepare('SELECT id FROM exams WHERE id=? AND school_id=1 FOR UPDATE');$q->execute([$id]);if(!$q->fetchColumn())exit(78);echo "LOCKED\n";flush();fgets(STDIN);$d->rollBack();
