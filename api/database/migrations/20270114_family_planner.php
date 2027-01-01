<?php
declare(strict_types=1);
return static function(PDO $db):void {
    $engine=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':'';
    $db->exec("CREATE TABLE IF NOT EXISTS school_family_links (
        school_id INT NOT NULL, user_id INT NOT NULL, guardian_id INT NOT NULL,
        reviewer INT NOT NULL, ticket CHAR(32) NOT NULL UNIQUE, identity_key CHAR(64) NOT NULL,
        accepted INT NOT NULL DEFAULT 0, expires_on DATE NOT NULL,
        PRIMARY KEY (school_id,user_id), UNIQUE(school_id,guardian_id)
    )$engine");
    $db->exec("CREATE TABLE IF NOT EXISTS school_family_meetings (
        school_id INT NOT NULL, meeting_key CHAR(32) NOT NULL,
        student_id INT NOT NULL, class_id INT NOT NULL, guardian_id INT NOT NULL,
        PRIMARY KEY (school_id,meeting_key)
    )$engine");
};
