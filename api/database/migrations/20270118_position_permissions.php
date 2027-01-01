<?php
declare(strict_types=1);

/** One school, one named appointment and optionally one department. No implicit role conversion. */
return static function (PDO $db): void {
    $mysql=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql';
    $engine=$mysql?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':'';
    $db->exec("CREATE TABLE IF NOT EXISTS school_position_rules (
        school_id INT NOT NULL, audience CHAR(64) NOT NULL, ability VARCHAR(64) NOT NULL,
        title VARCHAR(60) NOT NULL, unit VARCHAR(100) NOT NULL, effect VARCHAR(12) NOT NULL,
        expires_on DATE NULL, changed_by INT NOT NULL, PRIMARY KEY(school_id,audience,ability)
    )$engine");
    $hasScope=$mysql
        ? $db->query("SHOW COLUMNS FROM school_access_rules LIKE 'unit_scope'")->fetchColumn()
        : in_array('unit_scope',array_column($db->query('PRAGMA table_info(school_access_rules)')->fetchAll(PDO::FETCH_ASSOC),'name'),true);
    if (!$hasScope) $db->exec('ALTER TABLE school_access_rules ADD COLUMN unit_scope VARCHAR(100) NULL');
};
