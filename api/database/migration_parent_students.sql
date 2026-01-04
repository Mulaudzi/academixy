-- Migration: Create parent_students junction table
-- This table links parents to students (many-to-many relationship)

CREATE TABLE IF NOT EXISTS `parent_students` (
    `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    `parent_id` INT UNSIGNED NOT NULL,
    `student_id` INT UNSIGNED NOT NULL,
    `relationship` ENUM('father', 'mother', 'guardian', 'other') DEFAULT 'guardian',
    `is_primary_contact` TINYINT(1) DEFAULT 0,
    `is_emergency_contact` TINYINT(1) DEFAULT 0,
    `fee_responsibility_percent` DECIMAL(5,2) DEFAULT 100.00,
    `can_pickup` TINYINT(1) DEFAULT 1,
    `receives_reports` TINYINT(1) DEFAULT 1,
    `receives_notifications` TINYINT(1) DEFAULT 1,
    `legal_guardian` TINYINT(1) DEFAULT 0,
    `custody_notes` TEXT NULL,
    `created_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    `updated_at` TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    
    UNIQUE KEY `unique_parent_student` (`parent_id`, `student_id`),
    INDEX `idx_parent_id` (`parent_id`),
    INDEX `idx_student_id` (`student_id`),
    
    CONSTRAINT `fk_parent_students_parent` 
        FOREIGN KEY (`parent_id`) REFERENCES `parents`(`id`) ON DELETE CASCADE,
    CONSTRAINT `fk_parent_students_student` 
        FOREIGN KEY (`student_id`) REFERENCES `students`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Insert sample data linking existing parents to students
-- This assumes parents and students tables have data with matching school_id
INSERT IGNORE INTO `parent_students` (`parent_id`, `student_id`, `relationship`, `is_primary_contact`, `legal_guardian`)
SELECT 
    p.id AS parent_id,
    s.id AS student_id,
    'guardian' AS relationship,
    1 AS is_primary_contact,
    1 AS legal_guardian
FROM `parents` p
CROSS JOIN `students` s
WHERE p.school_id = s.school_id
LIMIT 50;
