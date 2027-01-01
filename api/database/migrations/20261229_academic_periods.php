<?php
declare(strict_types=1);
return static function(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS academic_periods (
        school_id INT NOT NULL, academic_year SMALLINT NOT NULL, term TINYINT NOT NULL,
        starts DATE NOT NULL, ends DATE NOT NULL, opens DATE NOT NULL,
        PRIMARY KEY(school_id,academic_year,term),
        FOREIGN KEY(school_id) REFERENCES schools(id)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS timetable_overrides (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, school_id INT NOT NULL, timetable_id INT NOT NULL,
        actor_id INT NOT NULL, conflict VARCHAR(250) NOT NULL, reason VARCHAR(500) NOT NULL,
        created_at DATETIME NOT NULL, INDEX(school_id,timetable_id)
    ) ENGINE=InnoDB");
};
