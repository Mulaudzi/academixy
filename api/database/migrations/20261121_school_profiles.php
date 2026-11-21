<?php
return function(PDO $db): void {
    $history=json_decode(file_get_contents(__DIR__.'/../canonical-pre-school-profile-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    $current=json_decode(file_get_contents(__DIR__.'/../canonical-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    if(count($history['migrations'])!==15 || array_slice($current['migrations'],0,15)!==$history['migrations']) {
        throw new RuntimeException('School profile migration requires the pinned fifteen-version predecessor');
    }
    $db->exec("ALTER TABLE schools ADD COLUMN school_type ENUM('primary','high_school','combined','college','university') NULL AFTER name");
    $db->exec("CREATE INDEX idx_schools_type ON schools(school_type)");
};
