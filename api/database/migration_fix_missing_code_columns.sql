-- Migration to fix missing _code columns across all tables
-- This migration adds the missing code columns that are referenced by IdentifierService

-- First, create the generator function if it doesn't exist
DELIMITER $$
CREATE FUNCTION IF NOT EXISTS generate_identifier() RETURNS VARCHAR(13)
DETERMINISTIC
READS SQL DATA
BEGIN
    RETURN SUBSTR(CONCAT(
        RAND(), UNIX_TIMESTAMP(), RAND(), UNIX_TIMESTAMP()
    ), 1, 13);
END$$
DELIMITER ;

-- Add events_code if missing
ALTER TABLE events ADD COLUMN IF NOT EXISTS events_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-character code identifier';
UPDATE events SET events_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE events_code IS NULL;
ALTER TABLE events MODIFY COLUMN events_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_events_code ON events(events_code);

-- Add assignment_code if missing
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS assignment_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-character code identifier';
UPDATE assignments SET assignment_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE assignment_code IS NULL;
ALTER TABLE assignments MODIFY COLUMN assignment_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_assignment_code ON assignments(assignment_code);

-- Add exam_code if missing
ALTER TABLE exams ADD COLUMN IF NOT EXISTS exam_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-character code identifier';
UPDATE exams SET exam_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE exam_code IS NULL;
ALTER TABLE exams MODIFY COLUMN exam_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_exam_code ON exams(exam_code);

-- Add grade_code if missing
ALTER TABLE grades ADD COLUMN IF NOT EXISTS grade_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-character code identifier';
UPDATE grades SET grade_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE grade_code IS NULL;
ALTER TABLE grades MODIFY COLUMN grade_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_grade_code ON grades(grade_code);

-- Add attendance_code if missing
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS attendance_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-character code identifier';
UPDATE attendance SET attendance_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE attendance_code IS NULL;
ALTER TABLE attendance MODIFY COLUMN attendance_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_attendance_code ON attendance(attendance_code);

-- Add subject_code if missing
ALTER TABLE subjects ADD COLUMN IF NOT EXISTS subject_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-character code identifier';
UPDATE subjects SET subject_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE subject_code IS NULL;
ALTER TABLE subjects MODIFY COLUMN subject_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_subject_code ON subjects(subject_code);

-- Add class_code if missing
ALTER TABLE classes ADD COLUMN IF NOT EXISTS class_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-character code identifier';
UPDATE classes SET class_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE class_code IS NULL;
ALTER TABLE classes MODIFY COLUMN class_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_class_code ON classes(class_code);

-- Add timetable_code if missing
ALTER TABLE timetables ADD COLUMN IF NOT EXISTS timetable_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-character code identifier';
UPDATE timetables SET timetable_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE timetable_code IS NULL;
ALTER TABLE timetables MODIFY COLUMN timetable_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_timetable_code ON timetables(timetable_code);

-- Add payment_code if missing  
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-character code identifier';
UPDATE payments SET payment_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE payment_code IS NULL;
ALTER TABLE payments MODIFY COLUMN payment_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_payment_code ON payments(payment_code);

-- Add action_type to audit_logs if missing
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS action_type VARCHAR(100) DEFAULT 'unknown' COMMENT 'Type of action performed';
UPDATE audit_logs SET action_type = 'unknown' WHERE action_type IS NULL;
ALTER TABLE audit_logs MODIFY COLUMN action_type VARCHAR(100) NOT NULL DEFAULT 'unknown';

-- Log migration completion
SELECT 'Migration completed: All missing _code columns have been added or verified' AS status;
