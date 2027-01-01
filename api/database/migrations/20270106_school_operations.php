<?php
declare(strict_types=1);

/** Additive. Never infer a school owner, manager or financial delegate from a title. */
return static function (PDO $db): void {
    $engine = $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql' ? ' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4' : '';
    foreach ([
        'school_positions' => "school_id INT NOT NULL, user_id INT NOT NULL, supervisor_id INT NULL,
            titles TEXT NOT NULL, unit VARCHAR(100) NOT NULL, starts_on DATE NOT NULL, ends_on DATE NULL,
            changed_by INT NOT NULL, PRIMARY KEY(school_id,user_id)",
        'school_access_rules' => "school_id INT NOT NULL, user_id INT NOT NULL, ability VARCHAR(64) NOT NULL,
            effect VARCHAR(12) NOT NULL, expires_on DATE NULL, granted_by INT NOT NULL, parent_ticket CHAR(32) NULL,
            ticket CHAR(32) NOT NULL UNIQUE, PRIMARY KEY(school_id,user_id,ability)",
        'school_operations_versions' => 'school_id INT PRIMARY KEY, revision INT NOT NULL',
        'school_operations_history' => 'event_key CHAR(32) PRIMARY KEY, school_id INT NOT NULL,
            actor_id INT NOT NULL, event_name VARCHAR(80) NOT NULL, target VARCHAR(80) NOT NULL,
            context TEXT NOT NULL, created_at DATETIME NOT NULL',
    ] as $name=>$columns) {
        $db->exec("CREATE TABLE IF NOT EXISTS $name ($columns)$engine");
    }
};
