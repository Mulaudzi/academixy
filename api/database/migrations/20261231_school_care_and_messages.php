<?php
declare(strict_types=1);
return static function(PDO $db):void {
    $db->exec("CREATE TABLE IF NOT EXISTS learner_sharing(
        school_id INT NOT NULL,student_id INT NOT NULL,student_user INT NOT NULL,parent_user INT NOT NULL,
        granted TINYINT NOT NULL,updated_at DATETIME NOT NULL,
        PRIMARY KEY(school_id,student_id,student_user,parent_user)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS learner_care(
        school_id INT NOT NULL,student_id INT NOT NULL,revision INT NOT NULL,
        payload MEDIUMTEXT NOT NULL,editor INT NOT NULL,consent_at DATETIME NOT NULL,
        PRIMARY KEY(school_id,student_id,revision)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS care_events(
        id BIGINT AUTO_INCREMENT PRIMARY KEY,school_id INT NOT NULL,student_id INT NOT NULL,
        actor_id INT NOT NULL,action VARCHAR(50) NOT NULL,occurred_at DATETIME NOT NULL,
        INDEX(school_id,student_id,occurred_at)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS care_nurses(
        school_id INT NOT NULL,user_id INT NOT NULL,PRIMARY KEY(school_id,user_id)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS notice_saved(
        id INT AUTO_INCREMENT PRIMARY KEY,school_id INT NOT NULL,user_id INT NOT NULL,
        kind VARCHAR(12) NOT NULL,content TEXT NOT NULL,updated_at DATETIME NOT NULL,
        INDEX(school_id,user_id,kind)
    ) ENGINE=InnoDB");
    $db->exec("ALTER TABLE school_announcements ADD COLUMN IF NOT EXISTS target_json TEXT NULL,
        ADD COLUMN IF NOT EXISTS reminded_at DATETIME NULL");
    $db->exec("CREATE TABLE IF NOT EXISTS notice_targets(
        notice_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,user_id INT NOT NULL,
        PRIMARY KEY(notice_code,user_id),FOREIGN KEY(notice_code) REFERENCES school_announcements(notice_code) ON DELETE CASCADE
    ) ENGINE=InnoDB");
};
