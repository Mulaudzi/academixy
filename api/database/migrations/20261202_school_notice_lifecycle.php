<?php
declare(strict_types=1);

return static function (PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS school_class_notice_cancellations (
        notice_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        actor_id INT NOT NULL,
        reason VARCHAR(500) NOT NULL,
        cancelled_at DATETIME NOT NULL,
        FOREIGN KEY (notice_code) REFERENCES school_class_notices(notice_code) ON DELETE CASCADE
    ) ENGINE=InnoDB");

    $db->exec("CREATE TABLE IF NOT EXISTS school_class_notice_corrections (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        notice_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        student_id INT NOT NULL,
        actor_id INT NOT NULL,
        actor_name VARCHAR(255) NOT NULL,
        previous_decision ENUM('approved','declined') NOT NULL,
        decision ENUM('approved','declined') NOT NULL,
        reason VARCHAR(500) NOT NULL,
        corrected_at DATETIME NOT NULL,
        INDEX notice_recipient_history (notice_code, student_id, id),
        FOREIGN KEY (notice_code, student_id)
            REFERENCES school_class_notice_recipients(notice_code, student_id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
};

