<?php
return function(PDO $db): void {
    $history=json_decode(file_get_contents(__DIR__.'/../canonical-pre-driver-import-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    $current=json_decode(file_get_contents(__DIR__.'/../canonical-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    if(count($history['migrations'])!==14 || array_slice($current['migrations'],0,14)!==$history['migrations']) {
        throw new RuntimeException('Driver import migration requires the pinned fourteen-version predecessor');
    }
    $db->exec("ALTER TABLE people_imports MODIFY resource ENUM('students','teachers','parents','staff','drivers') NOT NULL");
};
