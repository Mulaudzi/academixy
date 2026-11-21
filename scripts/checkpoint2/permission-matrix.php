<?php
if (PHP_SAPI!=='cli' || getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1') exit(1);
require dirname(__DIR__,2).'/api/middleware/RBACMiddleware.php';
$roles=['owner','master','developer','admin','teacher','student','parent','staff','driver'];
$permissions=(new ReflectionClass(RBACMiddleware::class))->getStaticProperties()['permissions'];
$matrix=[];
foreach ($permissions as $name=>$allowed) foreach($roles as $role) $matrix[$name][$role]=RBACMiddleware::hasPermission($role,$name);
echo json_encode(['scope'=>'Role permission is necessary but never grants school membership; owner normalizes to master','matrix'=>$matrix],JSON_PRETTY_PRINT)."\n";
