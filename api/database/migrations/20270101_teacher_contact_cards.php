<?php
declare(strict_types=1);
return static function(PDO $db):void {
    $db->exec("CREATE TABLE IF NOT EXISTS teacher_contact_cards (
        school_id BIGINT UNSIGNED NOT NULL, user_id BIGINT UNSIGNED NOT NULL,
        office_hours VARCHAR(120) NOT NULL DEFAULT '', shared_avatar VARCHAR(255) NULL,
        updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        PRIMARY KEY(school_id,user_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
};
