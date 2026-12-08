<?php
declare(strict_types=1);

return static function (PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS school_governance_setup (
        school_id INT PRIMARY KEY, completed_by INT NOT NULL, completed_at DATETIME NOT NULL,
        FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS school_governance_delegates (
        school_id INT NOT NULL, user_id INT NOT NULL, granted_by INT NOT NULL, granted_at DATETIME NOT NULL,
        PRIMARY KEY (school_id,user_id), FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS school_governance_rules (
        school_id INT NOT NULL, action_key VARCHAR(40) NOT NULL, minimum_role VARCHAR(16) NULL,
        revision INT NOT NULL DEFAULT 1, changed_by INT NOT NULL, changed_at DATETIME NOT NULL,
        PRIMARY KEY (school_id,action_key), FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS school_approval_credentials (
        school_id INT NOT NULL, user_id INT NOT NULL, password_hash VARCHAR(255) NOT NULL,
        failed_attempts INT NOT NULL DEFAULT 0, locked_until DATETIME NULL,
        PRIMARY KEY (school_id,user_id), FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS school_approval_requests (
        request_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        school_id INT NOT NULL, action_key VARCHAR(40) NOT NULL, target_id INT NOT NULL, target_label VARCHAR(160) NOT NULL,
        target_digest CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        requester_id INT NOT NULL, requester_role VARCHAR(16) NOT NULL, rule_revision INT NOT NULL,
        status ENUM('pending','approved','declined','used','expired') NOT NULL DEFAULT 'pending',
        requested_at DATETIME NOT NULL, expires_at DATETIME NOT NULL,
        decided_by INT NULL, decided_session_version INT NULL, decided_at DATETIME NULL, consumed_at DATETIME NULL,
        INDEX scope_request (school_id,requester_id,action_key,target_id,status),
        INDEX school_queue (school_id,status,expires_at),
        FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
};
