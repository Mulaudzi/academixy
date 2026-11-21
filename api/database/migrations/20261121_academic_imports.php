<?php
return function(PDO $db): void {
    $history=json_decode(file_get_contents(__DIR__.'/../canonical-pre-academic-import-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    $current=json_decode(file_get_contents(__DIR__.'/../canonical-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    if(count($history['migrations'])!==17 || array_slice($current['migrations'],0,17)!==$history['migrations']) {
        throw new RuntimeException('Academic import migration requires the pinned seventeen-version predecessor');
    }
    $db->exec("ALTER TABLE people_imports MODIFY resource ENUM('students','teachers','parents','staff','drivers','classes','subjects','admissions') NOT NULL");
};
