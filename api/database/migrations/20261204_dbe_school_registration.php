<?php
declare(strict_types=1);

return static function (PDO $db): void {
    $db->exec("CREATE TABLE IF NOT EXISTS dbe_schools (
        nat_emis VARCHAR(9) CHARACTER SET ascii COLLATE ascii_bin PRIMARY KEY,
        official_name VARCHAR(255) NOT NULL, province VARCHAR(100) NOT NULL,
        district VARCHAR(160), circuit VARCHAR(160), sector VARCHAR(80), phase VARCHAR(100),
        status VARCHAR(40), street_address VARCHAR(1000), town_city VARCHAR(100),
        postal_code VARCHAR(10), telephone VARCHAR(50), latitude DOUBLE, longitude DOUBLE,
        source_file VARCHAR(255) NOT NULL, is_sample BOOLEAN NOT NULL DEFAULT FALSE,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX dbe_school_name (official_name), INDEX dbe_province_name (province,official_name),
        CONSTRAINT dbe_national_emis CHECK (nat_emis REGEXP '^[1-9][0-9]{8}$')
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    $db->exec("CREATE TABLE IF NOT EXISTS school_dbe_registrations (
        school_id INT PRIMARY KEY, admin_user_id INT NOT NULL,
        emis_number VARCHAR(9) CHARACTER SET ascii COLLATE ascii_bin NOT NULL UNIQUE,
        validation_status ENUM('masterlist_matched','pending_review') NOT NULL,
        district VARCHAR(160), sector VARCHAR(80), phase VARCHAR(100), postal_code VARCHAR(10),
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
        FOREIGN KEY (admin_user_id) REFERENCES users(id),
        CONSTRAINT registered_national_emis CHECK (emis_number REGEXP '^[1-9][0-9]{8}$')
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");
    $db->exec("CREATE TABLE IF NOT EXISTS school_dbe_registration_documents (
        school_id INT NOT NULL, document_kind ENUM('emis_proof','supporting') NOT NULL,
        file_sha256 CHAR(64) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
        pdf MEDIUMBLOB NOT NULL, PRIMARY KEY (school_id,document_kind),
        FOREIGN KEY (school_id) REFERENCES school_dbe_registrations(school_id) ON DELETE CASCADE
    ) ENGINE=InnoDB");
};
