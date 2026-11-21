<?php
return function(PDO $db): void {
    $history=json_decode(file_get_contents(__DIR__.'/../canonical-pre-platform-workflows-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    $current=json_decode(file_get_contents(__DIR__.'/../canonical-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    if(count($history['migrations'])!==16 || array_slice($current['migrations'],0,16)!==$history['migrations']) {
        throw new RuntimeException('Platform workflow migration requires the pinned sixteen-version predecessor');
    }
    $db->exec("CREATE TABLE domain_events (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        event_uuid CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        school_id INT NOT NULL,
        actor_user_id INT NULL,
        aggregate_type VARCHAR(50) NOT NULL,
        aggregate_id VARCHAR(64) NOT NULL,
        event_type VARCHAR(100) NOT NULL,
        payload_json JSON NOT NULL,
        idempotency_key VARCHAR(191) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        state ENUM('pending','processing','processed','failed') NOT NULL DEFAULT 'pending',
        attempts SMALLINT UNSIGNED NOT NULL DEFAULT 0,
        available_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        occurred_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        processed_at TIMESTAMP NULL,
        last_error VARCHAR(500) NULL,
        UNIQUE KEY uq_domain_event_uuid(event_uuid),
        UNIQUE KEY uq_domain_event_idempotency(school_id,idempotency_key),
        KEY idx_domain_event_dispatch(state,available_at,id),
        KEY idx_domain_event_aggregate(school_id,aggregate_type,aggregate_id,id),
        CONSTRAINT fk_domain_event_school FOREIGN KEY(school_id) REFERENCES schools(id),
        CONSTRAINT fk_domain_event_actor FOREIGN KEY(actor_user_id) REFERENCES users(id),
        CONSTRAINT ck_domain_event_payload CHECK(JSON_VALID(payload_json))
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE opportunities (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        opportunity_code VARCHAR(13) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        school_id INT NOT NULL,
        title VARCHAR(180) NOT NULL,
        category ENUM('internal','competition','application','job','workshop','scholarship','volunteer','other') NOT NULL DEFAULT 'other',
        description TEXT NOT NULL,
        eligibility TEXT NULL,
        audience_roles JSON NOT NULL,
        opens_at DATETIME NULL,
        closes_at DATETIME NULL,
        application_url VARCHAR(2048) NULL,
        status ENUM('draft','published','archived') NOT NULL DEFAULT 'draft',
        created_by INT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        published_at TIMESTAMP NULL,
        UNIQUE KEY uq_opportunity_code(opportunity_code),
        KEY idx_opportunity_school_status(school_id,status,closes_at),
        CONSTRAINT fk_opportunity_school FOREIGN KEY(school_id) REFERENCES schools(id),
        CONSTRAINT fk_opportunity_creator FOREIGN KEY(created_by) REFERENCES users(id),
        CONSTRAINT ck_opportunity_audience CHECK(JSON_VALID(audience_roles)),
        CONSTRAINT ck_opportunity_dates CHECK(closes_at IS NULL OR opens_at IS NULL OR closes_at>=opens_at)
    ) ENGINE=InnoDB");
};
