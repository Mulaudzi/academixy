<?php
if(PHP_SAPI!=='cli' || getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(1);
require dirname(__DIR__,2).'/api/config/db.php';
require dirname(__DIR__,2).'/api/database/CanonicalMigrator.php';
echo json_encode(CanonicalMigrator::apply(getDB()),JSON_PRETTY_PRINT)."\n";
