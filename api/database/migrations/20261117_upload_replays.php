<?php
return function(PDO $db): void {
    $history=json_decode(file_get_contents(__DIR__.'/../canonical-pre-replay-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    $applied=$db->query('SELECT version,sha256 FROM schema_migrations')->fetchAll(PDO::FETCH_KEY_PAIR);
    if(count($history['migrations'])!==11)throw new RuntimeException('Eleven historical versions required');
    foreach($history['migrations'] as $entry)if(($applied[$entry['version']]??null)!==$entry['sha256'])throw new RuntimeException('Historical migration changed');
    $db->exec("CREATE TABLE upload_replay_receipts (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        actor_user_id INT NOT NULL, school_id INT NOT NULL,
        operation_kind VARCHAR(32) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        replay_key CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        request_json LONGTEXT NOT NULL, response_json LONGTEXT NOT NULL,
        state VARCHAR(16) NOT NULL DEFAULT 'IN_PROGRESS',
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY uq_upload_replay(actor_user_id,school_id,operation_kind,replay_key),
        CONSTRAINT fk_upload_replay_actor FOREIGN KEY(actor_user_id) REFERENCES users(id),
        CONSTRAINT fk_upload_replay_school FOREIGN KEY(school_id) REFERENCES schools(id),
        CONSTRAINT ck_upload_replay_request CHECK(JSON_VALID(request_json)),
        CONSTRAINT ck_upload_replay_response CHECK(JSON_VALID(response_json)),
        CONSTRAINT ck_upload_replay_state CHECK(state IN ('IN_PROGRESS','DONE'))
    ) ENGINE=InnoDB");
    $db->exec("CREATE TRIGGER upload_replay_immutable BEFORE UPDATE ON upload_replay_receipts FOR EACH ROW BEGIN
        IF NEW.actor_user_id<>OLD.actor_user_id OR NEW.school_id<>OLD.school_id OR BINARY NEW.operation_kind<>BINARY OLD.operation_kind OR BINARY NEW.replay_key<>BINARY OLD.replay_key OR BINARY NEW.request_hash<>BINARY OLD.request_hash OR BINARY NEW.request_json<>BINARY OLD.request_json THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Replay identity is immutable'; END IF;
        IF OLD.state='DONE' AND (NEW.state<>OLD.state OR BINARY NEW.response_json<>BINARY OLD.response_json) THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Completed replay receipt is immutable'; END IF;
    END");
};
