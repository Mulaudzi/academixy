<?php
return [
    'preflight'=>function(PDO $db): void {
        $manifest=json_decode(file_get_contents(__DIR__.'/../canonical-manifest.json'),true,512,JSON_THROW_ON_ERROR);
        $migrations=$manifest['migrations']??[];
        if(count($migrations)<23 || ($migrations[21]['version']??'')!=='20261122_workbook_imports' || ($migrations[22]['version']??'')!=='20261124_central_identity') {
            throw new RuntimeException('Central identity migration requires the pinned twenty-two-version predecessor');
        }
        $columnCount=(int)$db->query("SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME IN ('identity_issuer','identity_subject')")->fetchColumn();
        if($columnCount===1)throw new RuntimeException('Partial central identity columns require reviewed recovery before migration');
        if($columnCount===2){
            $duplicate=$db->query("SELECT identity_issuer,identity_subject,COUNT(*) duplicate_count FROM users WHERE identity_issuer IS NOT NULL OR identity_subject IS NOT NULL GROUP BY identity_issuer,identity_subject HAVING COUNT(*)>1 LIMIT 1")->fetch(PDO::FETCH_ASSOC);
            if($duplicate)throw new RuntimeException('Duplicate central identities require reviewed reconciliation before uniqueness can be applied');
        }
    },
    'apply'=>function(PDO $db): void {
        $db->exec("ALTER TABLE users
            ADD COLUMN identity_issuer VARCHAR(255) NULL AFTER email_verified_at,
            ADD COLUMN identity_subject VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NULL AFTER identity_issuer,
            ADD UNIQUE KEY uq_users_central_identity(identity_issuer,identity_subject)");
        $db->exec("CREATE TABLE central_signup_intents (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            issuer VARCHAR(255) NOT NULL,
            subject_uuid VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            email VARCHAR(255) NOT NULL,
            display_name VARCHAR(255) NOT NULL,
            expires_at DATETIME NOT NULL,
            consumed_at DATETIME NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
            UNIQUE KEY uq_central_signup_token(token_hash),
            UNIQUE KEY uq_central_signup_identity(issuer,subject_uuid),
            KEY idx_central_signup_expiry(expires_at,consumed_at)
        ) ENGINE=InnoDB");
    },
];
