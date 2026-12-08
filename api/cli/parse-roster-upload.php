<?php
declare(strict_types=1);

if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require_once __DIR__.'/../services/onboarding/RosterParser.php';

try {
    [$self,$file,$format,$columns] = $argv + [null,null,null,null];
    $root = (string)getenv('ROSTER_IMPORT_TMP_DIR');
    if (!is_string($file) || !is_string($format) || !is_string($columns) || realpath($file) !== $file
        || dirname($file) !== $root || !preg_match('/^acxroster-[a-f0-9]{32}$/D',basename($file))
        || !is_file($file) || !in_array($format,['zip','mdb','xml','csv','xlsx'],true)) exit(2);
    $mapping = json_decode($columns,true,8,JSON_THROW_ON_ERROR);
    if (!is_array($mapping)) exit(2);
    $parser = new RosterParser(RosterScratch::fromEnvironment());
    echo json_encode(['parsed'=>$parser->parse($file,$format,$mapping)],JSON_THROW_ON_ERROR);
} catch (DomainException $error) {
    $code = $error->getCode();
    if (!in_array($code,[413,415,422,503],true)) exit(2);
    echo json_encode(['error'=>$error->getMessage(),'code'=>$code],JSON_THROW_ON_ERROR);
} catch (Throwable) {
    exit(2);
}
