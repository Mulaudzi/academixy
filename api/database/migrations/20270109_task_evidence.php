<?php
declare(strict_types=1);
return static function(PDO $db):void {
    $engine=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':'';
    $db->exec("CREATE TABLE IF NOT EXISTS school_task_evidence (
        file_key CHAR(32) PRIMARY KEY,school_id INT NOT NULL,task_id INT NOT NULL,author INT NOT NULL,
        content_digest CHAR(64) NOT NULL,label VARCHAR(136) NOT NULL,bytes INT NOT NULL,body MEDIUMBLOB NOT NULL,
        created_on DATETIME NOT NULL, UNIQUE(school_id,task_id,author,content_digest))$engine");
};
