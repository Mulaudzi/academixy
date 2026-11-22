<?php
return function(PDO $db): void {
    $history=json_decode(file_get_contents(__DIR__.'/../canonical-pre-workbook-import-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    $current=json_decode(file_get_contents(__DIR__.'/../canonical-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    $count=(int)($history['migration_count']??0);$prefix=array_slice($current['migrations']??[],0,$count);
    if($count!==21||count($prefix)!==$count||hash('sha256',json_encode($prefix,JSON_UNESCAPED_SLASHES))!==($history['migrations_sha256']??null))throw new RuntimeException('Workbook import migration requires the pinned twenty-one-version predecessor');
    $db->exec("ALTER TABLE people_imports MODIFY resource ENUM('students','teachers','parents','staff','drivers','classes','subjects','admissions','workbook') NOT NULL");
};
