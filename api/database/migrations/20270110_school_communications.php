<?php
declare(strict_types=1);
return static function(PDO $db):void {
    $mysql=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql';
    $engine=$mysql?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':'';
    $db->exec("CREATE TABLE IF NOT EXISTS school_contact_choices (
        school_id INT NOT NULL, user_id INT NOT NULL, sms_digest CHAR(64) NULL, email_digest CHAR(64) NULL,
        updated_at DATETIME NOT NULL, PRIMARY KEY(school_id,user_id))$engine");
    $db->exec("CREATE TABLE IF NOT EXISTS school_dispatches (
        dispatch_key CHAR(32) PRIMARY KEY, school_id INT NOT NULL, author INT NOT NULL, channel VARCHAR(16) NOT NULL,
        title VARCHAR(150) NOT NULL, body TEXT NOT NULL, target_kind VARCHAR(12) NOT NULL,
        state VARCHAR(16) NOT NULL,review_digest CHAR(64) NOT NULL,request_digest CHAR(64) NOT NULL,
        totals TEXT NOT NULL,reviewed_by INT NULL,review_note VARCHAR(500) NULL,revision INT NOT NULL,
        created_at DATETIME NOT NULL,updated_at DATETIME NOT NULL,UNIQUE(school_id,author,dispatch_key))$engine");
    $db->exec("CREATE TABLE IF NOT EXISTS school_dispatch_targets (
        school_id INT NOT NULL, user_id INT NOT NULL,dispatch_key CHAR(32) NOT NULL,
        eligible INT NOT NULL, seen_at DATETIME NULL,
        PRIMARY KEY(school_id,user_id,dispatch_key),UNIQUE(school_id,dispatch_key,user_id))$engine");
};
