<?php
declare(strict_types=1);

return static function(PDO $db):void {
    $engine=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':'';
    $db->exec("CREATE TABLE IF NOT EXISTS school_sender_choices (
        school_id INT NOT NULL PRIMARY KEY, local_part VARCHAR(48) NOT NULL UNIQUE,
        signature VARCHAR(600) NOT NULL, chosen_by INT NOT NULL, revision CHAR(32) NOT NULL
    )".$engine);
    $db->exec("CREATE TABLE IF NOT EXISTS school_invite_options (
        token_hash CHAR(64) PRIMARY KEY, school_id INT NOT NULL, role_snapshot TEXT NOT NULL,
        existing_user INT NULL, delivery_state VARCHAR(20) NOT NULL
    )".$engine);
};
