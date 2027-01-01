<?php
declare(strict_types=1);
return static function(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS timetable_digests (
        school_id INT NOT NULL, user_id INT NOT NULL, fingerprint CHAR(64) NOT NULL,
        notification_id INT NULL, PRIMARY KEY(school_id,user_id),
        FOREIGN KEY(school_id) REFERENCES schools(id), FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
};
