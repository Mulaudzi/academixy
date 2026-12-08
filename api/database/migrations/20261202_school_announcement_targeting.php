<?php
declare(strict_types=1);

return static function (PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS school_announcements (
        notice_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        school_id INT NOT NULL,
        author_id INT DEFAULT NULL,
        audience ENUM('school','grade','group') NOT NULL,
        grade VARCHAR(50) DEFAULT NULL,
        group_id INT DEFAULT NULL,
        audience_label VARCHAR(255) NOT NULL,
        title VARCHAR(120) NOT NULL,
        details TEXT NOT NULL,
        published_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX school_published (school_id,published_at,notice_code),
        FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
        FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE SET NULL,
        FOREIGN KEY (group_id) REFERENCES contact_groups(id) ON DELETE SET NULL
    ) ENGINE=InnoDB");
};

