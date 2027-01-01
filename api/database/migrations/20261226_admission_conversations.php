<?php
declare(strict_types=1);

return static function (PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS admission_conversation_access (
        admission_id INT NOT NULL PRIMARY KEY,
        school_id INT NOT NULL,
        applicant_user_id INT NOT NULL,
        assigned_staff_user_id INT NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        KEY applicant_lookup (school_id, applicant_user_id),
        KEY staff_lookup (school_id, assigned_staff_user_id),
        FOREIGN KEY (admission_id) REFERENCES admissions(id) ON DELETE CASCADE,
        FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
        FOREIGN KEY (applicant_user_id) REFERENCES users(id),
        FOREIGN KEY (assigned_staff_user_id) REFERENCES users(id) ON DELETE SET NULL
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS admission_conversation_messages (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        admission_id INT NOT NULL,
        sender_user_id INT NOT NULL,
        body VARCHAR(4000) NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY conversation_order (admission_id,id),
        FOREIGN KEY (admission_id) REFERENCES admission_conversation_access(admission_id) ON DELETE CASCADE,
        FOREIGN KEY (sender_user_id) REFERENCES users(id)
    ) ENGINE=InnoDB");
};

