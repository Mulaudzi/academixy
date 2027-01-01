<?php
declare(strict_types=1);
/** Procurement metadata only. No local balance, funding, ledger entries or delivery queue. */
return static function(PDO $db):void {
    $engine=$db->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':'';
    $db->exec("CREATE TABLE IF NOT EXISTS school_credit_requests(
        request_key CHAR(32) PRIMARY KEY, school_id INT NOT NULL,buyer INT NOT NULL,identity_ref CHAR(64) NOT NULL,
        authority_ref CHAR(64) NOT NULL, binding_ref CHAR(64) NULL, purpose VARCHAR(12) NOT NULL, quantity INT NOT NULL,
        state VARCHAR(20) NOT NULL, quoted_cents INT NULL, quote_ref VARCHAR(100) NULL, quote_expires INT NULL,
        pricing_version VARCHAR(80) NULL,receipt_ref VARCHAR(100) NULL UNIQUE,
        created_at DATETIME NOT NULL,updated_at DATETIME NOT NULL,
        UNIQUE(school_id,buyer,request_key))$engine");
};
