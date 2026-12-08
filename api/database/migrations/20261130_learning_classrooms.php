<?php
declare(strict_types=1);

return static function (PDO $db): void {
    $q = $db->query("SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='assignments' AND column_name='rubric'");
    if (!$q->fetchColumn()) $db->exec('ALTER TABLE assignments ADD COLUMN rubric TEXT NULL');
    $db->exec("CREATE TABLE IF NOT EXISTS assignment_submission_documents (
        submission_id INT PRIMARY KEY,
        pdf MEDIUMBLOB NOT NULL,
        FOREIGN KEY (submission_id) REFERENCES assignment_submissions(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS school_learning_ai_budget (
        school_id INT NOT NULL,
        usage_day DATE NOT NULL,
        attempts INT NOT NULL DEFAULT 0,
        PRIMARY KEY (school_id,usage_day),
        FOREIGN KEY (school_id) REFERENCES schools(id)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS live_classrooms (
        room CHAR(36) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        school_id INT NOT NULL,
        class_id INT NOT NULL,
        title VARCHAR(120) NOT NULL,
        ends_at BIGINT NOT NULL,
        created_by INT NOT NULL,
        KEY live_classrooms_school(school_id, ends_at),
        FOREIGN KEY (school_id) REFERENCES schools(id),
        FOREIGN KEY (class_id) REFERENCES classes(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS live_classroom_admissions (
        room CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        user_id INT NOT NULL,
        provider_user CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        moderator TINYINT(1) NOT NULL,
        blocked_by INT NULL,
        blocked_at BIGINT NULL,
        provider_banned_at BIGINT NULL,
        PRIMARY KEY (room, user_id),
        UNIQUE KEY live_classroom_provider_user(provider_user),
        FOREIGN KEY (room) REFERENCES live_classrooms(room),
        FOREIGN KEY (user_id) REFERENCES users(id),
        FOREIGN KEY (blocked_by) REFERENCES users(id)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS live_classroom_presence (
        provider_user CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        endpoint VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        event_at BIGINT NOT NULL,
        connected TINYINT(1) NOT NULL,
        PRIMARY KEY (provider_user, endpoint),
        FOREIGN KEY (provider_user) REFERENCES live_classroom_admissions(provider_user)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS class_learning_resources (
        resource_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        school_id INT NOT NULL,
        class_id INT NOT NULL,
        title VARCHAR(120) NOT NULL,
        video_url VARCHAR(500) NULL,
        file_name VARCHAR(200) NULL,
        file_bytes MEDIUMBLOB NULL,
        created_by INT NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY class_learning_resources_scope(school_id, class_id, created_at),
        FOREIGN KEY (school_id) REFERENCES schools(id),
        FOREIGN KEY (class_id) REFERENCES classes(id),
        FOREIGN KEY (created_by) REFERENCES users(id)
    ) ENGINE=InnoDB");
};
