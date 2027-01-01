<?php
declare(strict_types=1);
return static function(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS academic_module_guides (
        school_id INT NOT NULL, class_id INT NOT NULL, subject_id INT NOT NULL,
        guide JSON NOT NULL, updated_by INT NOT NULL, updated_at DATETIME NOT NULL,
        PRIMARY KEY (school_id,class_id,subject_id),
        FOREIGN KEY (school_id) REFERENCES schools(id),
        FOREIGN KEY (class_id) REFERENCES classes(id),
        FOREIGN KEY (subject_id) REFERENCES subjects(id)
    ) ENGINE=InnoDB");
};
