<?php
declare(strict_types=1);

return static function (PDO $db): void {
    $db->exec("ALTER TABLE school_announcements
        ADD COLUMN IF NOT EXISTS scheduled_at DATETIME NULL");
    $db->exec("CREATE TABLE IF NOT EXISTS school_announcement_files (
        notice_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        file_name VARCHAR(180) NOT NULL,
        file_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        file_data MEDIUMBLOB NOT NULL,
        FOREIGN KEY (notice_code) REFERENCES school_announcements(notice_code) ON DELETE CASCADE
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS school_announcement_acknowledgements (
        notice_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        user_id INT NOT NULL,
        acknowledged_at DATETIME NOT NULL,
        PRIMARY KEY (notice_code,user_id),
        FOREIGN KEY (notice_code) REFERENCES school_announcements(notice_code) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
};
