<?php
declare(strict_types=1);
return static function(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS academic_folders (
        school_id INT NOT NULL, class_id INT NOT NULL, subject_id INT NOT NULL, folders JSON NOT NULL,
        PRIMARY KEY(school_id,class_id,subject_id)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS academic_materials (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, school_id INT NOT NULL, class_id INT NOT NULL,
        subject_id INT NOT NULL, folder VARCHAR(32) NOT NULL, title VARCHAR(180) NOT NULL,
        mime VARCHAR(128) NOT NULL, bytes INT UNSIGNED NOT NULL, link VARCHAR(2048),
        visible_at DATETIME NULL, author_id INT NOT NULL,
        INDEX(school_id,class_id,subject_id,folder)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS academic_material_parts (
        material BIGINT UNSIGNED NOT NULL, part INT NOT NULL, payload MEDIUMBLOB NOT NULL,
        PRIMARY KEY(material,part), FOREIGN KEY(material) REFERENCES academic_materials(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS academic_material_views (
        material BIGINT UNSIGNED NOT NULL, viewer INT NOT NULL,
        PRIMARY KEY(material,viewer), FOREIGN KEY(material) REFERENCES academic_materials(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
};
