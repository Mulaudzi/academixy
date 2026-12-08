<?php
declare(strict_types=1);

return static function (PDO $db): void {
    $db->exec('ALTER TABLE students ADD COLUMN IF NOT EXISTS middle_name VARCHAR(100) NULL');
    foreach (['classes','students','parents'] as $table) {
        $db->exec("ALTER TABLE $table ADD UNIQUE INDEX IF NOT EXISTS roster_school_entity (school_id,id)");
    }
    $db->exec("CREATE TABLE IF NOT EXISTS roster_dpa_acceptances (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, school_id INT NOT NULL, accepted_by INT NOT NULL,
        agreement_version VARCHAR(50) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        agreement_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        lawful_basis ENUM('competent_person_consent','legal_authority') NOT NULL,
        accepted_ip VARBINARY(16) NOT NULL, accepted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY roster_agreement (school_id,agreement_version,agreement_sha256),
        UNIQUE KEY roster_school_acceptance (school_id,id),
        FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
    foreach (['learner'=>'students','guardian'=>'parents','class'=>'classes'] as $kind=>$table) {
        $db->exec("CREATE TABLE IF NOT EXISTS roster_{$kind}_identities (
            school_id INT NOT NULL, entity_id INT NOT NULL,
            namespace VARCHAR(40) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            external_id VARBINARY(160) NOT NULL,
            PRIMARY KEY (school_id,namespace,external_id),
            INDEX roster_entity (school_id,entity_id),
            FOREIGN KEY (school_id,entity_id) REFERENCES $table(school_id,id) ON DELETE CASCADE
        ) ENGINE=InnoDB");
    }
    foreach (['learner'=>'students','guardian'=>'parents'] as $kind=>$table) {
        $db->exec("CREATE TABLE IF NOT EXISTS roster_{$kind}_private (
            school_id INT NOT NULL, entity_id INT NOT NULL, ciphertext BLOB NOT NULL,
            PRIMARY KEY (school_id,entity_id),
            FOREIGN KEY (school_id,entity_id) REFERENCES $table(school_id,id) ON DELETE CASCADE
        ) ENGINE=InnoDB");
    }
    $db->exec("CREATE TABLE IF NOT EXISTS roster_import_jobs (
        school_id INT NOT NULL, actor_id INT NOT NULL, acceptance_id BIGINT UNSIGNED NOT NULL,
        ticket CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        source VARCHAR(30) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        state ENUM('preview','committed') NOT NULL DEFAULT 'preview',
        ciphertext MEDIUMBLOB, receipt_json JSON, expires_at DATETIME NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (school_id,ticket), INDEX roster_expiry (expires_at),
        FOREIGN KEY (school_id,acceptance_id) REFERENCES roster_dpa_acceptances(school_id,id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS roster_audit_events (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, school_id INT NOT NULL, actor_id INT NOT NULL,
        action VARCHAR(50) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        record_count INT UNSIGNED NOT NULL, occurred_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        case_reference CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
        INDEX roster_audit_school (school_id,occurred_at)
    ) ENGINE=InnoDB");
    foreach (['UPDATE','DELETE'] as $event) {
        $trigger = 'roster_audit_no_'.strtolower($event);
        $db->exec("CREATE TRIGGER IF NOT EXISTS $trigger BEFORE $event ON roster_audit_events FOR EACH ROW
            SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Roster audit is append-only'");
    }
};
