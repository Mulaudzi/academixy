<?php
declare(strict_types=1);

return static function (PDO $db): void {
    foreach (['live_classrooms','class_learning_resources'] as $table) {
        $q=$db->prepare("SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? AND column_name='subject_id'");
        $q->execute([$table]);
        if (!$q->fetchColumn()) $db->exec("ALTER TABLE `$table` ADD COLUMN subject_id INT NULL, ADD FOREIGN KEY (subject_id) REFERENCES subjects(id)");
    }
    $db->exec("CREATE TABLE IF NOT EXISTS academic_course_subjects (
        class_id INT NOT NULL, subject_id INT NOT NULL, credits SMALLINT UNSIGNED NULL,
        nqf_level TINYINT UNSIGNED NULL, study_period VARCHAR(40) NULL,
        PRIMARY KEY (class_id,subject_id),
        FOREIGN KEY (class_id) REFERENCES classes(id), FOREIGN KEY (subject_id) REFERENCES subjects(id)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS academic_course_covers (
        class_id INT PRIMARY KEY, cover JSON NOT NULL,
        FOREIGN KEY (class_id) REFERENCES classes(id)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS academic_recordings (
        code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, school_id INT NOT NULL,
        class_id INT NOT NULL, subject_id INT NULL, title VARCHAR(120) NOT NULL, uploaded_by INT NOT NULL,
        file_path VARCHAR(900) NOT NULL, byte_count BIGINT NOT NULL, created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        INDEX academic_recording_class (school_id,class_id,subject_id,created_at),
        FOREIGN KEY (school_id) REFERENCES schools(id), FOREIGN KEY (class_id) REFERENCES classes(id),
        FOREIGN KEY (subject_id) REFERENCES subjects(id), FOREIGN KEY (uploaded_by) REFERENCES users(id)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS academic_quizzes (
        code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY, school_id INT NOT NULL,
        class_id INT NOT NULL, subject_id INT NULL, title VARCHAR(120) NOT NULL, created_by INT NOT NULL,
        questions JSON NOT NULL, settings JSON NOT NULL, max_marks DECIMAL(8,2) NOT NULL,
        published_at DATETIME NULL, updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX academic_quiz_class (school_id,class_id,subject_id),
        FOREIGN KEY (school_id) REFERENCES schools(id), FOREIGN KEY (class_id) REFERENCES classes(id),
        FOREIGN KEY (subject_id) REFERENCES subjects(id), FOREIGN KEY (created_by) REFERENCES users(id)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS academic_quiz_attempts (
        quiz_code CHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL, student_id INT NOT NULL,
        started_at BIGINT NOT NULL, deadline BIGINT NOT NULL, submitted_at BIGINT NULL,
        version INT NOT NULL DEFAULT 0, answers JSON NOT NULL, grading JSON NULL, focus_changes SMALLINT UNSIGNED NOT NULL DEFAULT 0,
        reviewed_by INT NULL, reviewed_at DATETIME NULL, ai_requested_at BIGINT NULL, ai_suggestions JSON NULL,
        PRIMARY KEY (quiz_code,student_id),
        FOREIGN KEY (quiz_code) REFERENCES academic_quizzes(code), FOREIGN KEY (student_id) REFERENCES students(id),
        FOREIGN KEY (reviewed_by) REFERENCES users(id)
    ) ENGINE=InnoDB");
};
