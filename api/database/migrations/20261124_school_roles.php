<?php
return [
    'preflight'=>function(PDO $db): void {
        $manifest=json_decode(file_get_contents(__DIR__.'/../canonical-manifest.json'),true,512,JSON_THROW_ON_ERROR);
        $migrations=$manifest['migrations']??[];
        if(count($migrations)<24 || ($migrations[22]['version']??'')!=='20261124_central_identity' || ($migrations[23]['version']??'')!=='20261124_school_roles') {
            throw new RuntimeException('School role migration requires the pinned central-identity predecessor');
        }
    },
    'apply'=>function(PDO $db): void {
        $db->exec("CREATE TABLE school_custom_roles (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            role_code CHAR(13) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            school_id INT NOT NULL,
            name VARCHAR(100) NOT NULL,
            description VARCHAR(500) NULL,
            person_type ENUM('student','parent','teacher','staff','driver','admin') NOT NULL,
            status ENUM('active','archived') NOT NULL DEFAULT 'active',
            created_by INT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uq_school_custom_role_code(role_code),
            UNIQUE KEY uq_school_custom_role_name(school_id,name),
            CONSTRAINT fk_custom_role_school FOREIGN KEY(school_id) REFERENCES schools(id),
            CONSTRAINT fk_custom_role_creator FOREIGN KEY(created_by) REFERENCES users(id)
        ) ENGINE=InnoDB");
        $db->exec("CREATE TABLE school_custom_role_permissions (
            role_id BIGINT UNSIGNED NOT NULL,
            permission_key VARCHAR(120) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            PRIMARY KEY(role_id,permission_key),
            CONSTRAINT fk_custom_role_permission_role FOREIGN KEY(role_id) REFERENCES school_custom_roles(id) ON DELETE CASCADE
        ) ENGINE=InnoDB");
        $db->exec("CREATE TABLE user_school_custom_roles (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            user_id INT NOT NULL,
            school_id INT NOT NULL,
            role_id BIGINT UNSIGNED NOT NULL,
            scope_type ENUM('school','class','subject','own','children') NOT NULL DEFAULT 'school',
            scope_id INT NOT NULL DEFAULT 0,
            created_by INT NOT NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_user_custom_role_scope(user_id,school_id,role_id,scope_type,scope_id),
            KEY idx_user_custom_role_authority(user_id,school_id,scope_type,scope_id),
            CONSTRAINT fk_user_custom_role_user FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE,
            CONSTRAINT fk_user_custom_role_school FOREIGN KEY(school_id) REFERENCES schools(id),
            CONSTRAINT fk_user_custom_role_role FOREIGN KEY(role_id) REFERENCES school_custom_roles(id) ON DELETE CASCADE,
            CONSTRAINT fk_user_custom_role_creator FOREIGN KEY(created_by) REFERENCES users(id)
        ) ENGINE=InnoDB");
    },
];
