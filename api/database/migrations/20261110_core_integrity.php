<?php
/** Account onboarding and core integrity additions; no financial mutations. */
return function(PDO $db): void {
    $columns=['user_school_access'=>['department'=>'VARCHAR(100) NULL','updated_at'=>'TIMESTAMP NULL DEFAULT NULL'],
        'school_groups'=>['code'=>'VARCHAR(50) NULL','description'=>'TEXT NULL','subscription_tier'=>"VARCHAR(20) DEFAULT 'essential'",'province'=>'VARCHAR(100) NULL','city'=>'VARCHAR(100) NULL','address'=>'TEXT NULL'],
        'schools'=>['registration_number'=>'VARCHAR(100) NULL','principal_name'=>'VARCHAR(255) NULL','student_count'=>'VARCHAR(50) NULL','year_founded'=>'INT NULL','website'=>'VARCHAR(255) NULL','is_headquarters'=>'TINYINT DEFAULT 0'],
        'users'=>['registration_completed_at'=>'DATETIME NULL','registration_step'=>"VARCHAR(50) DEFAULT 'complete'"],
        'audit_logs'=>['description'=>'TEXT NULL']];
    foreach($columns as$table=>$fields){$existing=$db->query("SHOW COLUMNS FROM `{$table}`")->fetchAll(PDO::FETCH_COLUMN);foreach($fields as$column=>$definition)if(!in_array($column,$existing,true))$db->exec("ALTER TABLE `{$table}` ADD COLUMN `{$column}` {$definition}");}
    $db->exec('CREATE TABLE IF NOT EXISTS school_group_members(id INT AUTO_INCREMENT PRIMARY KEY, school_group_id INT NOT NULL,school_id INT NOT NULL,is_headquarters TINYINT DEFAULT 0,UNIQUE KEY group_school(school_group_id,school_id))');
    $db->exec("CREATE TABLE IF NOT EXISTS school_group_users(id INT AUTO_INCREMENT PRIMARY KEY,user_id INT NOT NULL,school_group_id INT NOT NULL,group_role VARCHAR(50),can_manage_schools TINYINT DEFAULT 0,can_manage_users TINYINT DEFAULT 0,UNIQUE KEY group_user(user_id,school_group_id))");
    $db->exec("CREATE TABLE IF NOT EXISTS subscriptions(id INT AUTO_INCREMENT PRIMARY KEY,school_id INT NOT NULL UNIQUE,tier VARCHAR(20),status VARCHAR(20) DEFAULT 'trial',trial_ends_at DATE,subscription_starts_at DATETIME,billing_email VARCHAR(255),created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
    $db->exec("CREATE TABLE IF NOT EXISTS registration_metadata(id INT AUTO_INCREMENT PRIMARY KEY,school_id INT NOT NULL UNIQUE,registration_source VARCHAR(100),completed_setup TINYINT DEFAULT 0,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
    $db->exec("CREATE TABLE IF NOT EXISTS trial_usage(id INT AUTO_INCREMENT PRIMARY KEY,school_id INT NOT NULL UNIQUE,created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)");
};
