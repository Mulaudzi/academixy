<?php
declare(strict_types=1);

/** Reference for resuming a Portal setup decision across sign-ins. No balance,
 * payer credential, provider grant or payment state is stored here. */
return static function(PDO $db):void {
    $engine=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':'';
    $db->exec("CREATE TABLE IF NOT EXISTS school_billing_setup (
        school_id INT NOT NULL, buyer INT NOT NULL, identity_ref CHAR(64) NOT NULL,
        request_id CHAR(32) NOT NULL UNIQUE, created_at DATETIME NOT NULL,
        PRIMARY KEY(school_id,buyer,identity_ref))$engine");
};
