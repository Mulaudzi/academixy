<?php
return [
    'apply' => static function (PDO $db): void {
        $db->exec("CREATE TABLE school_authority_grants (
            workload_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            grant_id VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            operation VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            service_client_id VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            school_id INT NOT NULL,
            school_code CHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            actor_id INT NOT NULL,
            actor_sub VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            version INT UNSIGNED NOT NULL,
            consent_reference VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            consented_at DATETIME NOT NULL COMMENT 'UTC',
            expires_at DATETIME NOT NULL COMMENT 'UTC',
            revoked_at DATETIME NULL COMMENT 'UTC',
            PRIMARY KEY(workload_id,grant_id,operation),
            CONSTRAINT fk_school_authority_school FOREIGN KEY (school_id) REFERENCES schools(id),
            CONSTRAINT fk_school_authority_actor FOREIGN KEY (actor_id) REFERENCES users(id),
            CONSTRAINT ck_school_authority_grant CHECK(version > 0 AND expires_at > consented_at AND consent_reference <> '')
        ) ENGINE=InnoDB");
        $db->exec("CREATE TABLE school_authority_receipts (
            workload_id VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            request_id CHAR(24) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            school_code CHAR(20) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            grant_id VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            grant_version BIGINT UNSIGNED NOT NULL,
            operation VARCHAR(48) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            allowed TINYINT UNSIGNED NOT NULL,
            checked_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY(workload_id,request_id),
            KEY idx_school_authority_receipt_audit(school_code,checked_at)
        ) ENGINE=InnoDB");
    },
];
