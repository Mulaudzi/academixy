<?php
/** Additive core-module migration. No accounting or communications tables. */
return function (PDO $db): void {
    $root = dirname(__DIR__);
    $db->exec(file_get_contents($root . '/migration_tasks_table.sql'));
    // Reuse the driver's canonical declaration only, not transportation payroll.
    $transport = file_get_contents($root . '/migration_transportation_system.sql');
    if (!preg_match('/CREATE TABLE IF NOT EXISTS drivers\s*\(.*?\);/s', $transport, $driver)) throw new RuntimeException('Driver definition missing.');
    $db->exec($driver[0]);
    $db->exec("CREATE TABLE IF NOT EXISTS user_school_access (id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, school_id INT NOT NULL, role_in_school VARCHAR(40) DEFAULT 'admin', is_primary BOOLEAN DEFAULT FALSE, access_level VARCHAR(20) DEFAULT 'full', access_expires_at DATETIME NULL, UNIQUE KEY user_school(user_id,school_id), FOREIGN KEY(user_id) REFERENCES users(id), FOREIGN KEY(school_id) REFERENCES schools(id))");
    $db->exec("CREATE TABLE IF NOT EXISTS school_groups (id INT AUTO_INCREMENT PRIMARY KEY, name VARCHAR(255) NOT NULL, group_code VARCHAR(13) UNIQUE, status VARCHAR(20) DEFAULT 'active', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
    $db->exec("CREATE TABLE IF NOT EXISTS password_resets (id INT AUTO_INCREMENT PRIMARY KEY, user_id INT NOT NULL, token VARCHAR(128) NOT NULL UNIQUE, expires_at DATETIME NOT NULL, used_at DATETIME NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, FOREIGN KEY(user_id) REFERENCES users(id))");
    $db->exec("CREATE TABLE IF NOT EXISTS uploaded_files (id INT AUTO_INCREMENT PRIMARY KEY, school_id INT NOT NULL, user_id INT NOT NULL, entity_type VARCHAR(40) NOT NULL, entity_id INT NOT NULL, file_category VARCHAR(40), file_name VARCHAR(255), file_path TEXT, relative_path TEXT, file_size BIGINT, mime_type VARCHAR(150), access_level VARCHAR(20) DEFAULT 'private', uploaded_by INT, deleted_at DATETIME NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
    $columns = [
        'users'=>['user_code'=>'VARCHAR(13) NULL','title'=>'VARCHAR(100) NULL','bio'=>'TEXT NULL'],
        'roles'=>['role_code'=>'VARCHAR(13) NULL'],
        'user_roles'=>['user_role_code'=>'VARCHAR(13) NULL'],
        'schools'=>['school_code'=>'VARCHAR(13) NULL','city'=>'VARCHAR(100) NULL','state'=>'VARCHAR(100) NULL','province'=>'VARCHAR(100) NULL','country'=>"VARCHAR(100) DEFAULT 'South Africa'",'postal_code'=>'VARCHAR(20) NULL','school_group_id'=>'INT NULL'],
        'students'=>['student_code'=>'VARCHAR(13) NULL'], 'teachers'=>['teacher_code'=>'VARCHAR(13) NULL'],
        'parents'=>['parent_code'=>'VARCHAR(13) NULL'], 'staff'=>['staff_code'=>'VARCHAR(13) NULL'],
        'classes'=>['class_code'=>'VARCHAR(13) NULL'], 'subjects'=>['subject_code'=>'VARCHAR(13) NULL'],
        'exams'=>['exam_code'=>'VARCHAR(13) NULL'], 'grades'=>['grade_code'=>'VARCHAR(13) NULL'],
        'assignments'=>['assignment_code'=>'VARCHAR(13) NULL','assignment_type'=>"VARCHAR(30) DEFAULT 'homework'"],
        'tasks'=>['task_code'=>'VARCHAR(13) NULL'], 'timetables'=>['timetable_code'=>'VARCHAR(13) NULL'],
        'attendance'=>['attendance_code'=>'VARCHAR(13) NULL'], 'library_books'=>['book_code'=>'VARCHAR(13) NULL'],
        'library_issues'=>['library_issues_code'=>'VARCHAR(13) NULL'], 'drivers'=>['drivers_code'=>'VARCHAR(13) NULL'],
        'health_records'=>['health_code'=>'VARCHAR(13) NULL'], 'discipline_records'=>['discipline_code'=>'VARCHAR(13) NULL'],
        'events'=>['event_code'=>'VARCHAR(13) NULL'], 'alumni'=>['alumni_code'=>'VARCHAR(13) NULL'],
        'admissions'=>['admission_code'=>'VARCHAR(13) NULL'],
        'audit_logs'=>['log_code'=>'VARCHAR(13) NULL','details'=>'TEXT NULL','action_type'=>'VARCHAR(100) NULL','status'=>"VARCHAR(20) DEFAULT 'success'"],
        'student_parents'=>['student_parent_code'=>'VARCHAR(13) NULL','relationship_code'=>'VARCHAR(13) NULL'],
    ];
    foreach ($columns as $table=>$definitions) {
        $existing = $db->query("SHOW COLUMNS FROM `{$table}`")->fetchAll(PDO::FETCH_COLUMN);
        foreach ($definitions as $column=>$definition) {
            if (!in_array($column,$existing,true)) $db->exec("ALTER TABLE `{$table}` ADD COLUMN `{$column}` {$definition}");
            if (str_ends_with($column,'_code')) {
                $rows=$db->query("SELECT id FROM `{$table}` WHERE `{$column}` IS NULL OR `{$column}`=''")->fetchAll(PDO::FETCH_COLUMN);
                $update=$db->prepare("UPDATE `{$table}` SET `{$column}`=? WHERE id=?");
                foreach($rows as $id) $update->execute([substr(bin2hex(random_bytes(7)),0,13),$id]);
            }
        }
    }
    // Existing controllers use both audit event vocabularies. Neither should prevent the record write.
    $db->exec("ALTER TABLE audit_logs MODIFY action VARCHAR(100) NULL");
    $db->exec("INSERT IGNORE INTO roles(role_name,description) VALUES ('staff','School staff'),('driver','Transport driver'),('owner','Platform owner')");
    $db->exec("INSERT IGNORE INTO user_school_access(user_id,school_id,is_primary) SELECT id,school_id,1 FROM users WHERE school_id IS NOT NULL");
};
