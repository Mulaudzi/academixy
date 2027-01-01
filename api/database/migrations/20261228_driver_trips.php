<?php
declare(strict_types=1);

return static function(PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS driver_boarding_runs (
        id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        school_id INT NOT NULL, driver_id INT NOT NULL, vehicle_id INT NOT NULL, route_id INT NOT NULL,
        trip_date DATE NOT NULL, stops_json TEXT NOT NULL, started_at DATETIME NOT NULL,
        ended_at DATETIME NULL, active_flag TINYINT NULL DEFAULT 1,
        UNIQUE KEY active_vehicle(school_id,vehicle_id,trip_date,active_flag),
        UNIQUE KEY active_driver(school_id,driver_id,trip_date,active_flag)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TABLE IF NOT EXISTS driver_boardings (
        trip_id BIGINT UNSIGNED NOT NULL, student_id INT NOT NULL, stop_index INT NOT NULL,
        boarded_at DATETIME NOT NULL, PRIMARY KEY(trip_id,student_id),
        FOREIGN KEY(trip_id) REFERENCES driver_boarding_runs(id)
    ) ENGINE=InnoDB");
};
