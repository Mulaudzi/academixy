<?php
return function(PDO $db):void {
    $columns=$db->query('SHOW COLUMNS FROM users')->fetchAll(PDO::FETCH_COLUMN);
    if(!in_array('session_version',$columns,true))$db->exec('ALTER TABLE users ADD COLUMN session_version INT NOT NULL DEFAULT 0');
    $db->exec('CREATE TABLE IF NOT EXISTS revoked_access_tokens(token_hash CHAR(64) PRIMARY KEY,expires_at DATETIME NOT NULL,INDEX expiry(expires_at))');
};
