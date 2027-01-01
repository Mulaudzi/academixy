<?php
declare(strict_types=1);
return static function(PDO $db):void {
    $engine=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':'';
    $db->exec("CREATE TABLE IF NOT EXISTS school_access_states (
        school_id INT NOT NULL,user_id INT NOT NULL,generation INT NOT NULL,
        paused TINYINT NOT NULL,member_ref CHAR(64) NOT NULL,changed_by INT NOT NULL,changed_on DATETIME NOT NULL,
        PRIMARY KEY(school_id,user_id))$engine");
};
