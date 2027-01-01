<?php
declare(strict_types=1);
return static function(PDO $db):void {
    $engine=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':'';
    $db->exec("CREATE TABLE IF NOT EXISTS school_material_receipts (
        school_id INT NOT NULL, author INT NOT NULL, fingerprint CHAR(64) NOT NULL, material_id INT NOT NULL,
        PRIMARY KEY(school_id,author,fingerprint))$engine");
};
