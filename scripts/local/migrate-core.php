<?php
if (PHP_SAPI !== 'cli') exit(1);
putenv('APP_ENV=local');
putenv('ACADEMIXY_CHECKPOINT=isolated-synthetic-v1');
$root=dirname(__DIR__,2);
require $root.'/api/config/db.php';
require $root.'/api/database/CanonicalMigrator.php';
$db=getDB();
$result=CanonicalMigrator::apply($db);
echo json_encode($result,JSON_PRETTY_PRINT|JSON_THROW_ON_ERROR)."\n";
