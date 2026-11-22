<?php
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
require_once __DIR__.'/../../api/config/environment.php';
require_once __DIR__.'/../../api/config/db.php';
require_once __DIR__.'/../../api/services/CampaignDeliveryWorker.php';
$limit=isset($argv[1])?(int)$argv[1]:100;
try{$result=(new CampaignDeliveryWorker(getDB()))->run($limit);echo json_encode(['success'=>true,'data'=>$result],JSON_PRETTY_PRINT|JSON_UNESCAPED_SLASHES).PHP_EOL;}
catch(Throwable $error){$message=$error instanceof PDOException?'Campaign worker database operation failed':$error->getMessage();fwrite(STDERR,json_encode(['success'=>false,'error'=>get_class($error),'message'=>$message],JSON_UNESCAPED_SLASHES).PHP_EOL);exit(1);}
