<?php
declare(strict_types=1);

return ['apply' => static function (PDO $db): void {
    $db->exec("CREATE TABLE school_authority_commands (
        school_id INT NOT NULL,
        actor_id INT NOT NULL,
        request_key VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        fingerprint CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        result_json JSON NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY(school_id, actor_id, request_key)
    ) ENGINE=InnoDB");
}];
