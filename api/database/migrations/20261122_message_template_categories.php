<?php
return function(PDO $db): void {
    $history=json_decode(file_get_contents(__DIR__.'/../canonical-pre-message-template-category-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    $current=json_decode(file_get_contents(__DIR__.'/../canonical-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    if(count($history['migrations'])!==19 || array_slice($current['migrations'],0,19)!==$history['migrations']) {
        throw new RuntimeException('Message-template category migration requires the pinned nineteen-version predecessor');
    }
    $db->exec("ALTER TABLE message_templates
        ADD COLUMN category VARCHAR(50) NOT NULL DEFAULT 'General' AFTER type,
        ADD INDEX idx_message_templates_school_category(school_id,category,is_active)");
};
