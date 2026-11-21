<?php
return function(PDO $db): void {
    $history=json_decode(file_get_contents(__DIR__.'/../canonical-pre-driver-incidents-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    $current=json_decode(file_get_contents(__DIR__.'/../canonical-manifest.json'),true,512,JSON_THROW_ON_ERROR);
    if(count($history['migrations'])!==13 || array_slice($current['migrations'],0,13)!==$history['migrations']) {
        throw new RuntimeException('Driver incident migration requires the pinned thirteen-version predecessor');
    }
    $db->exec("CREATE TABLE driver_incident_requests (
        id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
        actor_user_id INT NOT NULL,
        school_id INT NOT NULL,
        driver_id INT NOT NULL,
        request_key VARCHAR(100) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        request_hash CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        incident_id INT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_driver_incident_request(actor_user_id,school_id,request_key),
        KEY idx_driver_incident_request_driver(driver_id,created_at),
        CONSTRAINT fk_driver_incident_request_actor FOREIGN KEY(actor_user_id) REFERENCES users(id),
        CONSTRAINT fk_driver_incident_request_school FOREIGN KEY(school_id) REFERENCES schools(id),
        CONSTRAINT fk_driver_incident_request_driver FOREIGN KEY(driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
        CONSTRAINT fk_driver_incident_request_incident FOREIGN KEY(incident_id) REFERENCES driver_incidents(id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
    $db->exec("CREATE TRIGGER driver_incident_request_immutable BEFORE UPDATE ON driver_incident_requests FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Driver incident request receipts are immutable'");
};
