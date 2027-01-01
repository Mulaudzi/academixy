<?php
declare(strict_types=1);

return static function(PDO $db):void {
    $engine=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':'';
    foreach ([
        'school_work_links'=>"task_id INT PRIMARY KEY,school_id INT NOT NULL,recipient INT NOT NULL,
            direction VARCHAR(16) NOT NULL, stage VARCHAR(20) NOT NULL, parent_task INT NULL, meeting_key CHAR(32) NULL,
            revision INT NOT NULL,updated_on DATETIME NOT NULL",
        'school_work_notes'=>"note_key CHAR(32) PRIMARY KEY,school_id INT NOT NULL, task_id INT NOT NULL,
            author INT NOT NULL, action_name VARCHAR(24) NOT NULL, comment TEXT NOT NULL, created_on DATETIME NOT NULL",
        'school_meetings'=>"meeting_key CHAR(32) PRIMARY KEY, school_id INT NOT NULL, creator INT NOT NULL,
            title VARCHAR(140) NOT NULL, agenda TEXT NOT NULL, venue VARCHAR(300) NOT NULL, starts_at DATETIME NOT NULL,
            duration INT NOT NULL, revision INT NOT NULL,cancelled INT NOT NULL DEFAULT 0",
        'school_attendees'=>"meeting_key CHAR(32) NOT NULL,school_id INT NOT NULL, user_id INT NOT NULL, response VARCHAR(12) NOT NULL,
            PRIMARY KEY(school_id,meeting_key,user_id)",
    ] as $table=>$columns) $db->exec("CREATE TABLE IF NOT EXISTS $table ($columns)$engine");
};
