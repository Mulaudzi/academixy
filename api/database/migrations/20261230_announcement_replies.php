<?php
declare(strict_types=1);
return static function(PDO $db): void {
    $db->exec("ALTER TABLE school_announcements
        ADD COLUMN IF NOT EXISTS reply_mode VARCHAR(12) NOT NULL DEFAULT 'confirm',
        ADD COLUMN IF NOT EXISTS reply_options JSON NULL,
        ADD COLUMN IF NOT EXISTS reply_by DATETIME NULL");
    $db->exec("ALTER TABLE school_announcement_acknowledgements ADD COLUMN IF NOT EXISTS choice VARCHAR(100) NULL");
    $db->exec("CREATE TABLE IF NOT EXISTS school_announcement_threads (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        notice_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        recipient_id INT NOT NULL, author_id INT NOT NULL, body VARCHAR(2000) NOT NULL,
        sent_at DATETIME NOT NULL,
        FOREIGN KEY (notice_code,recipient_id) REFERENCES school_announcement_acknowledgements(notice_code,user_id) ON DELETE CASCADE,
        FOREIGN KEY (author_id) REFERENCES users(id),
        INDEX (notice_code,recipient_id,id)
    ) ENGINE=InnoDB");
};
