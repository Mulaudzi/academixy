<?php
declare(strict_types=1);

return static function(PDO $db):void {
    $db->exec("CREATE TABLE IF NOT EXISTS school_join_links (
        request_key CHAR(32) PRIMARY KEY,
        token_hash CHAR(64) NOT NULL UNIQUE,
        school_id INT NOT NULL,
        school_record INT NULL,
        supervisor_id INT NULL,
        confirmation_name VARCHAR(120) NOT NULL
    )");
};
