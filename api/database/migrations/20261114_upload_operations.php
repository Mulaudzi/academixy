<?php
return function(PDO $db): void {
    $history=json_decode(file_get_contents(__DIR__.'/../canonical-pre-upload-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    $applied=$db->query('SELECT version,sha256 FROM schema_migrations')->fetchAll(PDO::FETCH_KEY_PAIR);
    if(count($history['migrations'])!==10)throw new RuntimeException('Ten historical versions required');
    foreach($history['migrations']as$entry)if(($applied[$entry['version']]??null)!==$entry['sha256'])throw new RuntimeException('Historical migration changed');
    $db->exec("CREATE TABLE upload_operations (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        actor_user_id INT NOT NULL, school_id INT NOT NULL,
        operation_type VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        operation_key CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        content_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        request_json LONGTEXT NOT NULL,
        status VARCHAR(32) NOT NULL DEFAULT 'IN_PROGRESS',
        uploaded_file_id INT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_upload_operation(actor_user_id,school_id,operation_type,operation_key),
        CONSTRAINT fk_upload_operation_actor FOREIGN KEY(actor_user_id) REFERENCES users(id),
        CONSTRAINT fk_upload_operation_school FOREIGN KEY(school_id) REFERENCES schools(id),
        CONSTRAINT fk_upload_operation_file FOREIGN KEY(uploaded_file_id) REFERENCES uploaded_files(id),
        CONSTRAINT ck_upload_operation_json CHECK(JSON_VALID(request_json)),
        CONSTRAINT ck_upload_operation_state CHECK(status IN ('IN_PROGRESS','COMMITTED','FAILED_BEFORE_COMMIT','FAILED_AFTER_PARTIAL_WORK')),
        CONSTRAINT ck_upload_operation_commit CHECK((status='COMMITTED' AND uploaded_file_id IS NOT NULL) OR (status<>'COMMITTED' AND uploaded_file_id IS NULL))
    ) ENGINE=InnoDB");
    $db->exec("CREATE TRIGGER upload_operation_scope_insert BEFORE INSERT ON upload_operations FOR EACH ROW BEGIN
        IF NEW.uploaded_file_id IS NOT NULL THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Receipt starts before file commit'; END IF;
    END");
    $db->exec("CREATE TRIGGER upload_operation_scope_update BEFORE UPDATE ON upload_operations FOR EACH ROW BEGIN
        IF NEW.actor_user_id<>OLD.actor_user_id OR NEW.school_id<>OLD.school_id OR BINARY NEW.operation_type<>BINARY OLD.operation_type OR BINARY NEW.operation_key<>BINARY OLD.operation_key OR BINARY NEW.request_hash<>BINARY OLD.request_hash OR BINARY NEW.content_sha256<>BINARY OLD.content_sha256 OR BINARY NEW.request_json<>BINARY OLD.request_json THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Receipt identity is immutable'; END IF;
        IF OLD.status IN ('FAILED_BEFORE_COMMIT','FAILED_AFTER_PARTIAL_WORK') AND NEW.status<>OLD.status THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Failed receipt is terminal'; END IF;
        IF OLD.status='COMMITTED' AND (NEW.status<>OLD.status OR NOT(NEW.uploaded_file_id<=>OLD.uploaded_file_id)) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Committed receipt cannot be replaced'; END IF;
        IF NEW.uploaded_file_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM uploaded_files f WHERE f.id=NEW.uploaded_file_id AND f.user_id=NEW.actor_user_id AND f.school_id=NEW.school_id) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Receipt file scope mismatch'; END IF;
    END");
};
