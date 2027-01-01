<?php
declare(strict_types=1);
return static function(PDO $db):void {
    $engine=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':'';
    $db->exec("CREATE TABLE IF NOT EXISTS school_employment_documents (
        file_key CHAR(32) PRIMARY KEY,school_id INT NOT NULL,employee_id INT NOT NULL,author_id INT NOT NULL,
        content_digest CHAR(64) NOT NULL,label VARCHAR(136) NOT NULL,bytes INT NOT NULL,body MEDIUMBLOB NOT NULL,
        created_on DATETIME NOT NULL, withdrawn_on DATETIME NULL, withdrawn_by INT NULL,
        UNIQUE(school_id,employee_id,content_digest))$engine");
};
