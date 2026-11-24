<?php
return [
    'preflight'=>function(PDO $db):void{
        $manifest=json_decode(file_get_contents(__DIR__.'/../canonical-manifest.json'),true,512,JSON_THROW_ON_ERROR);
        $migrations=$manifest['migrations']??[];
        if(count($migrations)<25||($migrations[23]['version']??'')!=='20261124_school_roles'||($migrations[24]['version']??'')!=='20261124_invoice_integration')throw new RuntimeException('Invoices integration migration requires the pinned school-role predecessor');
    },
    'apply'=>function(PDO $db):void{
        $db->exec("CREATE TABLE invoice_integration_pending (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            state_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,state_ciphertext TEXT NULL,
            school_id INT NOT NULL,user_id INT NOT NULL,
            idempotency_key VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            request_fingerprint CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            provider_request_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NULL,
            provider_authorization_url VARCHAR(2048) NULL,
            verifier_ciphertext TEXT NULL,scopes_json JSON NOT NULL,
            external_organization VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            identity_issuer VARCHAR(255) NOT NULL,identity_account_type VARCHAR(32) NOT NULL,
            identity_subject VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            return_path VARCHAR(255) NOT NULL,
            status ENUM('PENDING','PROCESSING','COMPLETED','FAILED') NOT NULL DEFAULT 'PENDING',
            expires_at DATETIME NOT NULL,terminal_at DATETIME NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uq_invoice_pending_state(state_hash),UNIQUE KEY uq_invoice_pending_idempotency(school_id,user_id,idempotency_key),KEY idx_invoice_pending_expiry(status,expires_at),
            CONSTRAINT fk_invoice_pending_school FOREIGN KEY(school_id) REFERENCES schools(id),CONSTRAINT fk_invoice_pending_user FOREIGN KEY(user_id) REFERENCES users(id)
        ) ENGINE=InnoDB");
        $db->exec("CREATE TABLE invoice_integrations (
            id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
            connection_code CHAR(13) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            school_id INT NOT NULL,connected_by INT NOT NULL,
            provider_connection_id CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            external_organization VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            identity_issuer VARCHAR(255) NOT NULL,identity_account_type VARCHAR(32) NOT NULL,
            identity_subject VARCHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            company_reference VARCHAR(128) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            company_name VARCHAR(255) NOT NULL,company_currency CHAR(3) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            scopes_json JSON NOT NULL,access_token_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
            access_token_ciphertext TEXT NULL,token_expires_at DATETIME NOT NULL,
            status ENUM('ACTIVE','EXPIRED','REVOKED','ERROR') NOT NULL DEFAULT 'ACTIVE',last_verified_at DATETIME NULL,revoked_at DATETIME NULL,
            created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY uq_invoice_connection_code(connection_code),UNIQUE KEY uq_invoice_school(school_id),UNIQUE KEY uq_invoice_provider_connection(provider_connection_id),UNIQUE KEY uq_invoice_external_org(external_organization),
            CONSTRAINT fk_invoice_connection_school FOREIGN KEY(school_id) REFERENCES schools(id),CONSTRAINT fk_invoice_connection_user FOREIGN KEY(connected_by) REFERENCES users(id)
        ) ENGINE=InnoDB");
    },
];
