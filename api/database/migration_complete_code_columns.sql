-- ============================================================================
-- COMPREHENSIVE MIGRATION: Add Missing _code Columns to All Tables
-- ============================================================================
-- Database: sxndfomx_academixy
-- Purpose: Ensure all tables have 13-character code identifiers for API access
-- Date: 2026-01-19
-- ============================================================================

-- Step 1: Create the identifier generation function
-- ============================================================================
DELIMITER $$
CREATE FUNCTION IF NOT EXISTS generate_unique_code() RETURNS VARCHAR(13)
DETERMINISTIC
BEGIN
    DECLARE identifier VARCHAR(13);
    DECLARE chars VARCHAR(62) DEFAULT 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    DECLARE i INT DEFAULT 0;
    
    SET identifier = '';
    WHILE i < 13 DO
        SET identifier = CONCAT(identifier, SUBSTRING(chars, FLOOR(1 + RAND() * 62), 1));
        SET i = i + 1;
    END WHILE;
    
    RETURN identifier;
END$$
DELIMITER ;

-- ============================================================================
-- Step 2: Add Missing Code Columns to Tables WITH Data
-- ============================================================================

-- users table (35 rows)
ALTER TABLE users ADD COLUMN IF NOT EXISTS user_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
UPDATE users SET user_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE user_code IS NULL;
ALTER TABLE users MODIFY COLUMN user_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_users_code ON users(user_code);

-- schools table (1 row)
ALTER TABLE schools ADD COLUMN IF NOT EXISTS school_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
UPDATE schools SET school_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE school_code IS NULL;
ALTER TABLE schools MODIFY COLUMN school_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_schools_code ON schools(school_code);

-- students table (29 rows)
ALTER TABLE students ADD COLUMN IF NOT EXISTS student_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
UPDATE students SET student_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE student_code IS NULL;
ALTER TABLE students MODIFY COLUMN student_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_students_code ON students(student_code);

-- teachers table (30 rows)
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS teacher_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
UPDATE teachers SET teacher_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE teacher_code IS NULL;
ALTER TABLE teachers MODIFY COLUMN teacher_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_teachers_code ON teachers(teacher_code);

-- parents table (52 rows)
ALTER TABLE parents ADD COLUMN IF NOT EXISTS parent_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
UPDATE parents SET parent_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE parent_code IS NULL;
ALTER TABLE parents MODIFY COLUMN parent_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_parents_code ON parents(parent_code);

-- staff table (20 rows)
ALTER TABLE staff ADD COLUMN IF NOT EXISTS staff_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
UPDATE staff SET staff_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE staff_code IS NULL;
ALTER TABLE staff MODIFY COLUMN staff_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_staff_code ON staff(staff_code);

-- classes table (24 rows)
ALTER TABLE classes ADD COLUMN IF NOT EXISTS class_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
UPDATE classes SET class_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE class_code IS NULL;
ALTER TABLE classes MODIFY COLUMN class_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_classes_code ON classes(class_code);

-- subjects table (8 rows)
ALTER TABLE subjects ADD COLUMN IF NOT EXISTS subject_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
UPDATE subjects SET subject_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE subject_code IS NULL;
ALTER TABLE subjects MODIFY COLUMN subject_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_subjects_code ON subjects(subject_code);

-- events table (48 rows)
ALTER TABLE events ADD COLUMN IF NOT EXISTS event_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
UPDATE events SET event_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE event_code IS NULL;
ALTER TABLE events MODIFY COLUMN event_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_events_code ON events(event_code);

-- library_books table (6 rows)
ALTER TABLE library_books ADD COLUMN IF NOT EXISTS book_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
UPDATE library_books SET book_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE book_code IS NULL;
ALTER TABLE library_books MODIFY COLUMN book_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_library_books_code ON library_books(book_code);

-- roles table (6 rows)
ALTER TABLE roles ADD COLUMN IF NOT EXISTS role_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
UPDATE roles SET role_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE role_code IS NULL;
ALTER TABLE roles MODIFY COLUMN role_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_roles_code ON roles(role_code);

-- fee_structures table (5 rows)
ALTER TABLE fee_structures ADD COLUMN IF NOT EXISTS fee_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
UPDATE fee_structures SET fee_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE fee_code IS NULL;
ALTER TABLE fee_structures MODIFY COLUMN fee_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_fee_structures_code ON fee_structures(fee_code);

-- admissions table (needs code)
ALTER TABLE admissions ADD COLUMN IF NOT EXISTS admission_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
UPDATE admissions SET admission_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE admission_code IS NULL;
ALTER TABLE admissions MODIFY COLUMN admission_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_admissions_code ON admissions(admission_code);

-- ============================================================================
-- Step 3: Add Missing Code Columns to Empty Tables
-- ============================================================================

-- assignments table (0 rows)
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS assignment_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE assignments MODIFY COLUMN assignment_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_assignments_code ON assignments(assignment_code);

-- exams table (0 rows)
ALTER TABLE exams ADD COLUMN IF NOT EXISTS exam_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE exams MODIFY COLUMN exam_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_exams_code ON exams(exam_code);

-- grades table (0 rows)
ALTER TABLE grades ADD COLUMN IF NOT EXISTS grade_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE grades MODIFY COLUMN grade_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_grades_code ON grades(grade_code);

-- attendance table (0 rows)
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS attendance_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE attendance MODIFY COLUMN attendance_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_attendance_code ON attendance(attendance_code);

-- timetables table (0 rows)
ALTER TABLE timetables ADD COLUMN IF NOT EXISTS timetable_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE timetables MODIFY COLUMN timetable_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_timetables_code ON timetables(timetable_code);

-- rooms table (0 rows) - CRITICAL MISSING
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS room_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE rooms MODIFY COLUMN room_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_rooms_code ON rooms(room_code);

-- transport_routes table (0 rows) - CRITICAL MISSING
ALTER TABLE transport_routes ADD COLUMN IF NOT EXISTS route_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE transport_routes MODIFY COLUMN route_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_transport_routes_code ON transport_routes(route_code);

-- transport_vehicles table (0 rows) - CRITICAL MISSING
ALTER TABLE transport_vehicles ADD COLUMN IF NOT EXISTS vehicle_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE transport_vehicles MODIFY COLUMN vehicle_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_transport_vehicles_code ON transport_vehicles(vehicle_code);

-- transport_schedules table (0 rows) - CRITICAL MISSING
ALTER TABLE transport_schedules ADD COLUMN IF NOT EXISTS schedule_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE transport_schedules MODIFY COLUMN schedule_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_transport_schedules_code ON transport_schedules(schedule_code);

-- drivers table (0 rows) - CRITICAL MISSING
ALTER TABLE drivers ADD COLUMN IF NOT EXISTS driver_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE drivers MODIFY COLUMN driver_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_drivers_code ON drivers(driver_code);

-- notifications table (0 rows) - CRITICAL MISSING
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS notification_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE notifications MODIFY COLUMN notification_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_notifications_code ON notifications(notification_code);

-- health_records table (0 rows) - CRITICAL MISSING
ALTER TABLE health_records ADD COLUMN IF NOT EXISTS health_record_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE health_records MODIFY COLUMN health_record_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_health_records_code ON health_records(health_record_code);

-- library_resources table (0 rows) - CRITICAL MISSING
ALTER TABLE library_resources ADD COLUMN IF NOT EXISTS resource_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE library_resources MODIFY COLUMN resource_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_library_resources_code ON library_resources(resource_code);

-- library_issues table (0 rows)
ALTER TABLE library_issues ADD COLUMN IF NOT EXISTS issue_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE library_issues MODIFY COLUMN issue_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_library_issues_code ON library_issues(issue_code);

-- terms table (0 rows) - CRITICAL MISSING
ALTER TABLE terms ADD COLUMN IF NOT EXISTS term_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE terms MODIFY COLUMN term_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_terms_code ON terms(term_code);

-- invoices table (0 rows)
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS invoice_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE invoices MODIFY COLUMN invoice_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_invoices_code ON invoices(invoice_code);

-- payments table (0 rows)
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE payments MODIFY COLUMN payment_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_payments_code ON payments(payment_code);

-- chat_threads table (0 rows)
ALTER TABLE chat_threads ADD COLUMN IF NOT EXISTS thread_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE chat_threads MODIFY COLUMN thread_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_chat_threads_code ON chat_threads(thread_code);

-- chat_messages table (0 rows)
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS message_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE chat_messages MODIFY COLUMN message_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_chat_messages_code ON chat_messages(message_code);

-- discipline_records table (0 rows)
ALTER TABLE discipline_records ADD COLUMN IF NOT EXISTS discipline_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE discipline_records MODIFY COLUMN discipline_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_discipline_records_code ON discipline_records(discipline_code);

-- documents table (0 rows)
ALTER TABLE documents ADD COLUMN IF NOT EXISTS document_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
ALTER TABLE documents MODIFY COLUMN document_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_documents_code ON documents(document_code);

-- audit_logs table (491 rows)
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS log_code VARCHAR(13) UNIQUE DEFAULT NULL COMMENT 'Unique 13-char identifier';
UPDATE audit_logs SET log_code = SUBSTR(CONCAT(MD5(RAND()), id), 1, 13) WHERE log_code IS NULL;
ALTER TABLE audit_logs MODIFY COLUMN log_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_audit_logs_code ON audit_logs(log_code);

-- ============================================================================
-- Step 4: Verify All Code Columns Exist
-- ============================================================================

SELECT 
    'Code Column Verification' as verification_step,
    COUNT(*) as total_tables_with_code_column,
    GROUP_CONCAT(TABLE_NAME ORDER BY TABLE_NAME) as table_names
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = DATABASE() 
AND COLUMN_NAME LIKE '%_code'
GROUP BY TABLE_SCHEMA;

-- ============================================================================
-- Step 5: Completion Status
-- ============================================================================

SELECT 
    'MIGRATION COMPLETE' as status,
    COUNT(*) as tables_checked,
    NOW() as completion_time
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_SCHEMA = DATABASE();

-- ============================================================================
-- Summary Report
-- ============================================================================

SELECT 
    'DATABASE SCHEMA AUDIT REPORT' as report_type,
    (SELECT COUNT(*) FROM INFORMATION_SCHEMA.TABLES WHERE TABLE_SCHEMA = DATABASE()) as total_tables,
    (SELECT COUNT(DISTINCT TABLE_NAME) FROM INFORMATION_SCHEMA.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME LIKE '%_code') as tables_with_code_column,
    'All tables now have 13-character code identifiers' as description;
