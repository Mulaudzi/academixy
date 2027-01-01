<?php
declare(strict_types=1);
return static function(PDO $db): void {
    $mysql=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql';
    $engine=$mysql?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':'';
    $db->exec("CREATE TABLE IF NOT EXISTS school_assessment_reviews (
        school_id INT NOT NULL, quiz_code CHAR(32) NOT NULL, student_id INT NOT NULL,
        teacher_id INT NOT NULL, marks TEXT NOT NULL, feedback TEXT NOT NULL, revision INT NOT NULL,
        updated_at DATETIME NOT NULL, released_at DATETIME NULL, PRIMARY KEY(school_id,quiz_code,student_id)
    )$engine");
};
