<?php
declare(strict_types=1);

return static function (PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS school_invitations (
        token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        school_id INT NOT NULL,
        inviter_id INT NOT NULL,
        email VARCHAR(254) NOT NULL,
        role_name VARCHAR(40) NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        expires_at DATETIME NOT NULL,
        accepted_by INT NULL,
        accepted_at DATETIME NULL,
        INDEX invitation_school_created(school_id, created_at),
        INDEX invitation_recipient(school_id, email, created_at),
        FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
        FOREIGN KEY (inviter_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (accepted_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS user_default_schools (
        user_id INT PRIMARY KEY,
        school_id INT NOT NULL,
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
};
