<?php
return function(PDO $db): void {
    $history=json_decode(file_get_contents(__DIR__.'/../canonical-pre-people-import-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    $current=json_decode(file_get_contents(__DIR__.'/../canonical-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    if(count($history['migrations'])!==12 || array_slice($current['migrations'],0,12)!==$history['migrations']) {
        throw new RuntimeException('People import migration requires the pinned twelve-version predecessor');
    }
    $db->exec("CREATE TABLE people_imports (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        import_token CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        actor_user_id INT NOT NULL,
        school_id INT NOT NULL,
        resource ENUM('students','teachers','parents','staff') NOT NULL,
        request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        state ENUM('PREVIEWED','COMMITTED','FAILED') NOT NULL DEFAULT 'PREVIEWED',
        preview_json JSON NOT NULL,
        response_json JSON NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        committed_at TIMESTAMP NULL,
        UNIQUE KEY uq_people_import_token(import_token),
        UNIQUE KEY uq_people_import_request(actor_user_id,school_id,resource,request_hash),
        KEY idx_people_import_actor(actor_user_id,school_id,created_at),
        CONSTRAINT fk_people_import_actor FOREIGN KEY(actor_user_id) REFERENCES users(id),
        CONSTRAINT fk_people_import_school FOREIGN KEY(school_id) REFERENCES schools(id),
        CONSTRAINT ck_people_import_preview CHECK(JSON_VALID(preview_json)),
        CONSTRAINT ck_people_import_response CHECK(response_json IS NULL OR JSON_VALID(response_json))
    ) ENGINE=InnoDB");
    $db->exec("CREATE TRIGGER people_import_identity_immutable BEFORE UPDATE ON people_imports FOR EACH ROW BEGIN
        IF BINARY NEW.import_token<>BINARY OLD.import_token OR NEW.actor_user_id<>OLD.actor_user_id OR NEW.school_id<>OLD.school_id OR BINARY NEW.resource<>BINARY OLD.resource OR BINARY NEW.request_hash<>BINARY OLD.request_hash THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Import identity is immutable'; END IF;
        IF BINARY NEW.preview_json<>BINARY OLD.preview_json AND NOT (OLD.state='PREVIEWED' AND NEW.state='COMMITTED' AND JSON_UNQUOTE(JSON_EXTRACT(NEW.preview_json,'$.redacted'))='true') THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Import payload can only be redacted after commit'; END IF;
        IF OLD.state IN ('COMMITTED','FAILED') AND (NEW.state<>OLD.state OR NOT (NEW.response_json <=> OLD.response_json)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Terminal import receipt is immutable'; END IF;
    END");
};
