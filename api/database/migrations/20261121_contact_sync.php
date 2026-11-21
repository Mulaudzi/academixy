<?php
return function(PDO $db): void {
    $history=json_decode(file_get_contents(__DIR__.'/../canonical-pre-contact-sync-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    $current=json_decode(file_get_contents(__DIR__.'/../canonical-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    if(count($history['migrations'])!==18 || array_slice($current['migrations'],0,18)!==$history['migrations']) throw new RuntimeException('Contact synchronization migration requires the pinned eighteen-version predecessor');
    $db->exec("ALTER TABLE contacts
        ADD COLUMN source_type ENUM('student','parent','teacher','staff','driver','manual','external') NULL AFTER user_id,
        ADD COLUMN source_id BIGINT UNSIGNED NULL AFTER source_type,
        ADD COLUMN source_active BOOLEAN NOT NULL DEFAULT TRUE AFTER source_id,
        MODIFY phone VARCHAR(50) NULL");
    $db->exec("UPDATE contacts SET source_type=IF(contact_type='external','external','manual') WHERE source_type IS NULL");
    $db->exec("ALTER TABLE contacts MODIFY source_type ENUM('student','parent','teacher','staff','driver','manual','external') NOT NULL DEFAULT 'manual', ADD UNIQUE KEY uq_contacts_source(school_id,source_type,source_id), ADD INDEX idx_contacts_source_active(school_id,source_active)");
};
