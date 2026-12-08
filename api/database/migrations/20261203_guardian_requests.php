<?php
declare(strict_types=1);

return static function (PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS guardian_requests (
        request_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        school_id INT NOT NULL,
        student_id INT NOT NULL,
        parent_id INT NOT NULL,
        requested_by INT NOT NULL,
        kind ENUM('absence','contact') NOT NULL,
        absence_date DATE DEFAULT NULL,
        note VARCHAR(1000) DEFAULT NULL,
        proposed_email VARCHAR(255) DEFAULT NULL,
        proposed_phone VARCHAR(20) DEFAULT NULL,
        previous_email VARCHAR(255) DEFAULT NULL,
        previous_phone VARCHAR(50) DEFAULT NULL,
        status ENUM('pending','approved','declined') NOT NULL DEFAULT 'pending',
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        reviewed_by INT DEFAULT NULL,
        reviewed_at DATETIME DEFAULT NULL,
        review_note VARCHAR(500) DEFAULT NULL,
        INDEX guardian_history (school_id,requested_by,created_at),
        INDEX school_queue (school_id,status,created_at),
        FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
        FOREIGN KEY (parent_id) REFERENCES parents(id) ON DELETE CASCADE,
        FOREIGN KEY (requested_by) REFERENCES users(id) ON DELETE CASCADE,
        FOREIGN KEY (reviewed_by) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
};
