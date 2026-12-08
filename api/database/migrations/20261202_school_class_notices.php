<?php
declare(strict_types=1);

return static function (PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS school_class_notices (
        notice_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        class_id INT NOT NULL,
        author_id INT DEFAULT NULL,
        title VARCHAR(120) NOT NULL,
        details TEXT NOT NULL,
        event_date DATE NOT NULL,
        reply_by DATE NOT NULL,
        published_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX class_notice_order (class_id, published_at),
        FOREIGN KEY (class_id) REFERENCES classes(id) ON DELETE CASCADE,
        FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB");

    $db->exec("CREATE TABLE IF NOT EXISTS school_class_notice_recipients (
        notice_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        student_id INT NOT NULL,
        decision ENUM('approved','declined') DEFAULT NULL,
        responder_id INT DEFAULT NULL,
        responded_at DATETIME DEFAULT NULL,
        PRIMARY KEY (notice_code, student_id),
        INDEX student_notices (student_id, notice_code),
        FOREIGN KEY (notice_code) REFERENCES school_class_notices(notice_code) ON DELETE CASCADE,
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
        FOREIGN KEY (responder_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB");
};

