-- Migration: Add Unique Identifier Columns for Frontend API
-- Purpose: Add 13-character unique identifiers to main tables for frontend use
-- Instead of exposing auto-increment IDs, use these identifiers for all GET requests
-- Internal ID remains for backend relationships and performance

-- Helper function to generate random 13-character identifier
DELIMITER $$

DROP FUNCTION IF EXISTS generate_identifier$$

CREATE FUNCTION generate_identifier() RETURNS VARCHAR(13) DETERMINISTIC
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

-- ====================================
-- USERS TABLE
-- ====================================
ALTER TABLE users ADD COLUMN IF NOT EXISTS user_code VARCHAR(13) UNIQUE;
UPDATE users SET user_code = generate_identifier() WHERE user_code IS NULL;
ALTER TABLE users MODIFY COLUMN user_code VARCHAR(13) NOT NULL;

-- ====================================
-- SCHOOLS TABLE
-- ====================================
ALTER TABLE schools ADD COLUMN IF NOT EXISTS school_code VARCHAR(13) UNIQUE;
UPDATE schools SET school_code = generate_identifier() WHERE school_code IS NULL;
ALTER TABLE schools MODIFY COLUMN school_code VARCHAR(13) NOT NULL;

-- ====================================
-- SCHOOL GROUPS TABLE
-- ====================================
ALTER TABLE school_groups ADD COLUMN IF NOT EXISTS group_code VARCHAR(13) UNIQUE;
UPDATE school_groups SET group_code = generate_identifier() WHERE group_code IS NULL;
ALTER TABLE school_groups MODIFY COLUMN group_code VARCHAR(13) NOT NULL;

-- ====================================
-- STAFF TABLE
-- ====================================
ALTER TABLE staff ADD COLUMN IF NOT EXISTS staff_code VARCHAR(13) UNIQUE;
UPDATE staff SET staff_code = generate_identifier() WHERE staff_code IS NULL;
ALTER TABLE staff MODIFY COLUMN staff_code VARCHAR(13) NOT NULL;

-- ====================================
-- TEACHERS TABLE
-- ====================================
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS teacher_code VARCHAR(13) UNIQUE;
UPDATE teachers SET teacher_code = generate_identifier() WHERE teacher_code IS NULL;
ALTER TABLE teachers MODIFY COLUMN teacher_code VARCHAR(13) NOT NULL;

-- ====================================
-- STUDENTS TABLE
-- ====================================
ALTER TABLE students ADD COLUMN IF NOT EXISTS student_code VARCHAR(13) UNIQUE;
UPDATE students SET student_code = generate_identifier() WHERE student_code IS NULL;
ALTER TABLE students MODIFY COLUMN student_code VARCHAR(13) NOT NULL;

-- ====================================
-- PARENTS TABLE
-- ====================================
ALTER TABLE parents ADD COLUMN IF NOT EXISTS parent_code VARCHAR(13) UNIQUE;
UPDATE parents SET parent_code = generate_identifier() WHERE parent_code IS NULL;
ALTER TABLE parents MODIFY COLUMN parent_code VARCHAR(13) NOT NULL;

-- ====================================
-- CLASSES TABLE
-- ====================================
ALTER TABLE classes ADD COLUMN IF NOT EXISTS class_code VARCHAR(13) UNIQUE;
UPDATE classes SET class_code = generate_identifier() WHERE class_code IS NULL;
ALTER TABLE classes MODIFY COLUMN class_code VARCHAR(13) NOT NULL;

-- ====================================
-- SUBJECTS TABLE
-- ====================================
ALTER TABLE subjects ADD COLUMN IF NOT EXISTS subject_code VARCHAR(13) UNIQUE;
UPDATE subjects SET subject_code = generate_identifier() WHERE subject_code IS NULL;
ALTER TABLE subjects MODIFY COLUMN subject_code VARCHAR(13) NOT NULL;

-- ====================================
-- ASSIGNMENTS TABLE
-- ====================================
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS assignment_code VARCHAR(13) UNIQUE;
UPDATE assignments SET assignment_code = generate_identifier() WHERE assignment_code IS NULL;
ALTER TABLE assignments MODIFY COLUMN assignment_code VARCHAR(13) NOT NULL;

-- ====================================
-- EXAMS TABLE
-- ====================================
ALTER TABLE exams ADD COLUMN IF NOT EXISTS exam_code VARCHAR(13) UNIQUE;
UPDATE exams SET exam_code = generate_identifier() WHERE exam_code IS NULL;
ALTER TABLE exams MODIFY COLUMN exam_code VARCHAR(13) NOT NULL;

-- ====================================
-- GRADES TABLE
-- ====================================
ALTER TABLE grades ADD COLUMN IF NOT EXISTS grade_code VARCHAR(13) UNIQUE;
UPDATE grades SET grade_code = generate_identifier() WHERE grade_code IS NULL;
ALTER TABLE grades MODIFY COLUMN grade_code VARCHAR(13) NOT NULL;

-- ====================================
-- INVOICES TABLE
-- ====================================
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS invoice_code VARCHAR(13) UNIQUE;
UPDATE invoices SET invoice_code = generate_identifier() WHERE invoice_code IS NULL;
ALTER TABLE invoices MODIFY COLUMN invoice_code VARCHAR(13) NOT NULL;

-- ====================================
-- PAYMENTS TABLE
-- ====================================
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_code VARCHAR(13) UNIQUE;
UPDATE payments SET payment_code = generate_identifier() WHERE payment_code IS NULL;
ALTER TABLE payments MODIFY COLUMN payment_code VARCHAR(13) NOT NULL;

-- ====================================
-- EVENTS TABLE
-- ====================================
ALTER TABLE events ADD COLUMN IF NOT EXISTS event_code VARCHAR(13) UNIQUE;
UPDATE events SET event_code = generate_identifier() WHERE event_code IS NULL;
ALTER TABLE events MODIFY COLUMN event_code VARCHAR(13) NOT NULL;

-- ====================================
-- ATTENDANCE TABLE
-- ====================================
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS attendance_code VARCHAR(13) UNIQUE;
UPDATE attendance SET attendance_code = generate_identifier() WHERE attendance_code IS NULL;
ALTER TABLE attendance MODIFY COLUMN attendance_code VARCHAR(13) NOT NULL;

-- ====================================
-- LIBRARY BOOKS TABLE
-- ====================================
ALTER TABLE library_books ADD COLUMN IF NOT EXISTS book_code VARCHAR(13) UNIQUE;
UPDATE library_books SET book_code = generate_identifier() WHERE book_code IS NULL;
ALTER TABLE library_books MODIFY COLUMN book_code VARCHAR(13) NOT NULL;

-- ====================================
-- LIBRARY ISSUES TABLE
-- ====================================
ALTER TABLE library_issues ADD COLUMN IF NOT EXISTS issue_code VARCHAR(13) UNIQUE;
UPDATE library_issues SET issue_code = generate_identifier() WHERE issue_code IS NULL;
ALTER TABLE library_issues MODIFY COLUMN issue_code VARCHAR(13) NOT NULL;

-- ====================================
-- CHAT THREADS TABLE
-- ====================================
ALTER TABLE chat_threads ADD COLUMN IF NOT EXISTS thread_code VARCHAR(13) UNIQUE;
UPDATE chat_threads SET thread_code = generate_identifier() WHERE thread_code IS NULL;
ALTER TABLE chat_threads MODIFY COLUMN thread_code VARCHAR(13) NOT NULL;

-- ====================================
-- CHAT MESSAGES TABLE
-- ====================================
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS message_code VARCHAR(13) UNIQUE;
UPDATE chat_messages SET message_code = generate_identifier() WHERE message_code IS NULL;
ALTER TABLE chat_messages MODIFY COLUMN message_code VARCHAR(13) NOT NULL;

-- ====================================
-- DISCIPLINE RECORDS TABLE
-- ====================================
ALTER TABLE discipline_records ADD COLUMN IF NOT EXISTS discipline_code VARCHAR(13) UNIQUE;
UPDATE discipline_records SET discipline_code = generate_identifier() WHERE discipline_code IS NULL;
ALTER TABLE discipline_records MODIFY COLUMN discipline_code VARCHAR(13) NOT NULL;

-- ====================================
-- DOCUMENTS TABLE
-- ====================================
ALTER TABLE documents ADD COLUMN IF NOT EXISTS document_code VARCHAR(13) UNIQUE;
UPDATE documents SET document_code = generate_identifier() WHERE document_code IS NULL;
ALTER TABLE documents MODIFY COLUMN document_code VARCHAR(13) NOT NULL;

-- ====================================
-- AUDIT LOGS TABLE
-- ====================================
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS log_code VARCHAR(13) UNIQUE;
UPDATE audit_logs SET log_code = generate_identifier() WHERE log_code IS NULL;
ALTER TABLE audit_logs MODIFY COLUMN log_code VARCHAR(13) NOT NULL;

-- ====================================
-- NOTIFICATIONS TABLE
-- ====================================
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS notification_code VARCHAR(13) UNIQUE;
UPDATE notifications SET notification_code = generate_identifier() WHERE notification_code IS NULL;
ALTER TABLE notifications MODIFY COLUMN notification_code VARCHAR(13) NOT NULL;

-- ====================================
-- HEALTH RECORDS TABLE
-- ====================================
ALTER TABLE health_records ADD COLUMN IF NOT EXISTS health_code VARCHAR(13) UNIQUE;
UPDATE health_records SET health_code = generate_identifier() WHERE health_code IS NULL;
ALTER TABLE health_records MODIFY COLUMN health_code VARCHAR(13) NOT NULL;

-- ====================================
-- ROLES TABLE
-- ====================================
ALTER TABLE roles ADD COLUMN IF NOT EXISTS role_code VARCHAR(13) UNIQUE;
UPDATE roles SET role_code = generate_identifier() WHERE role_code IS NULL;
ALTER TABLE roles MODIFY COLUMN role_code VARCHAR(13) NOT NULL;

-- ====================================
-- ADMISSIONS TABLE
-- ====================================
ALTER TABLE admissions ADD COLUMN IF NOT EXISTS admission_code VARCHAR(13) UNIQUE;
UPDATE admissions SET admission_code = generate_identifier() WHERE admission_code IS NULL;
ALTER TABLE admissions MODIFY COLUMN admission_code VARCHAR(13) NOT NULL;

-- ====================================
-- FEE STRUCTURES TABLE
-- ====================================
ALTER TABLE fee_structures ADD COLUMN IF NOT EXISTS fee_code VARCHAR(13) UNIQUE;
UPDATE fee_structures SET fee_code = generate_identifier() WHERE fee_code IS NULL;
ALTER TABLE fee_structures MODIFY COLUMN fee_code VARCHAR(13) NOT NULL;

-- ====================================
-- ROOMS TABLE
-- ====================================
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS room_code VARCHAR(13) UNIQUE;
UPDATE rooms SET room_code = generate_identifier() WHERE room_code IS NULL;
ALTER TABLE rooms MODIFY COLUMN room_code VARCHAR(13) NOT NULL;

-- ====================================
-- TRANSPORT ROUTES TABLE
-- ====================================
ALTER TABLE transport_routes ADD COLUMN IF NOT EXISTS route_code VARCHAR(13) UNIQUE;
UPDATE transport_routes SET route_code = generate_identifier() WHERE route_code IS NULL;
ALTER TABLE transport_routes MODIFY COLUMN route_code VARCHAR(13) NOT NULL;

-- ====================================
-- TRANSPORT VEHICLES TABLE
-- ====================================
ALTER TABLE transport_vehicles ADD COLUMN IF NOT EXISTS vehicle_code VARCHAR(13) UNIQUE;
UPDATE transport_vehicles SET vehicle_code = generate_identifier() WHERE vehicle_code IS NULL;
ALTER TABLE transport_vehicles MODIFY COLUMN vehicle_code VARCHAR(13) NOT NULL;

-- ====================================
-- TIMETABLES TABLE
-- ====================================
ALTER TABLE timetables ADD COLUMN IF NOT EXISTS timetable_code VARCHAR(13) UNIQUE;
UPDATE timetables SET timetable_code = generate_identifier() WHERE timetable_code IS NULL;
ALTER TABLE timetables MODIFY COLUMN timetable_code VARCHAR(13) NOT NULL;

-- ====================================
-- PAYROLL TABLE
-- ====================================
ALTER TABLE payroll ADD COLUMN IF NOT EXISTS payroll_code VARCHAR(13) UNIQUE;
UPDATE payroll SET payroll_code = generate_identifier() WHERE payroll_code IS NULL;
ALTER TABLE payroll MODIFY COLUMN payroll_code VARCHAR(13) NOT NULL;

-- ====================================
-- PAYROLL PERIODS TABLE
-- ====================================
ALTER TABLE payroll_periods ADD COLUMN IF NOT EXISTS period_code VARCHAR(13) UNIQUE;
UPDATE payroll_periods SET period_code = generate_identifier() WHERE period_code IS NULL;
ALTER TABLE payroll_periods MODIFY COLUMN period_code VARCHAR(13) NOT NULL;

-- ====================================
-- TASKS TABLE
-- ====================================
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS task_code VARCHAR(13) UNIQUE;
UPDATE tasks SET task_code = generate_identifier() WHERE task_code IS NULL;
ALTER TABLE tasks MODIFY COLUMN task_code VARCHAR(13) NOT NULL;

-- ====================================
-- ALUMNI TABLE
-- ====================================
ALTER TABLE alumni ADD COLUMN IF NOT EXISTS alumni_code VARCHAR(13) UNIQUE;
UPDATE alumni SET alumni_code = generate_identifier() WHERE alumni_code IS NULL;
ALTER TABLE alumni MODIFY COLUMN alumni_code VARCHAR(13) NOT NULL;

-- ====================================
-- BULK MESSAGES TABLE
-- ====================================
ALTER TABLE bulk_messages ADD COLUMN IF NOT EXISTS bulk_code VARCHAR(13) UNIQUE;
UPDATE bulk_messages SET bulk_code = generate_identifier() WHERE bulk_code IS NULL;
ALTER TABLE bulk_messages MODIFY COLUMN bulk_code VARCHAR(13) NOT NULL;

-- ====================================
-- REFRESH TOKENS TABLE
-- ====================================
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS token_code VARCHAR(13) UNIQUE;
UPDATE refresh_tokens SET token_code = generate_identifier() WHERE token_code IS NULL;
ALTER TABLE refresh_tokens MODIFY COLUMN token_code VARCHAR(13) NOT NULL;

-- ====================================
-- USER ROLES TABLE
-- ====================================
ALTER TABLE user_roles ADD COLUMN IF NOT EXISTS user_role_code VARCHAR(13) UNIQUE;
UPDATE user_roles SET user_role_code = generate_identifier() WHERE user_role_code IS NULL;
ALTER TABLE user_roles MODIFY COLUMN user_role_code VARCHAR(13) NOT NULL;

-- ====================================
-- USER SCHOOL ACCESS TABLE
-- ====================================
ALTER TABLE user_school_access ADD COLUMN IF NOT EXISTS access_code VARCHAR(13) UNIQUE;
UPDATE user_school_access SET access_code = generate_identifier() WHERE access_code IS NULL;
ALTER TABLE user_school_access MODIFY COLUMN access_code VARCHAR(13) NOT NULL;

-- ====================================
-- ASSIGNMENT SUBMISSIONS TABLE
-- ====================================
ALTER TABLE assignment_submissions ADD COLUMN IF NOT EXISTS submission_code VARCHAR(13) UNIQUE;
UPDATE assignment_submissions SET submission_code = generate_identifier() WHERE submission_code IS NULL;
ALTER TABLE assignment_submissions MODIFY COLUMN submission_code VARCHAR(13) NOT NULL;

-- ====================================
-- ACCOUNTING LEDGER TABLE
-- ====================================
ALTER TABLE accounting_ledger ADD COLUMN IF NOT EXISTS ledger_code VARCHAR(13) UNIQUE;
UPDATE accounting_ledger SET ledger_code = generate_identifier() WHERE ledger_code IS NULL;
ALTER TABLE accounting_ledger MODIFY COLUMN ledger_code VARCHAR(13) NOT NULL;

-- ====================================
-- INVOICE ITEMS TABLE
-- ====================================
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS item_code VARCHAR(13) UNIQUE;
UPDATE invoice_items SET item_code = generate_identifier() WHERE item_code IS NULL;
ALTER TABLE invoice_items MODIFY COLUMN item_code VARCHAR(13) NOT NULL;

-- ====================================
-- PAYROLL RECORDS TABLE
-- ====================================
ALTER TABLE payroll_records ADD COLUMN IF NOT EXISTS payroll_record_code VARCHAR(13) UNIQUE;
UPDATE payroll_records SET payroll_record_code = generate_identifier() WHERE payroll_record_code IS NULL;
ALTER TABLE payroll_records MODIFY COLUMN payroll_record_code VARCHAR(13) NOT NULL;

-- ====================================
-- STUDENT PARENTS TABLE
-- ====================================
ALTER TABLE student_parents ADD COLUMN IF NOT EXISTS student_parent_code VARCHAR(13) UNIQUE;
UPDATE student_parents SET student_parent_code = generate_identifier() WHERE student_parent_code IS NULL;
ALTER TABLE student_parents MODIFY COLUMN student_parent_code VARCHAR(13) NOT NULL;

-- ====================================
-- TEACHER CLASSES TABLE
-- ====================================
ALTER TABLE teacher_classes ADD COLUMN IF NOT EXISTS teacher_class_code VARCHAR(13) UNIQUE;
UPDATE teacher_classes SET teacher_class_code = generate_identifier() WHERE teacher_class_code IS NULL;
ALTER TABLE teacher_classes MODIFY COLUMN teacher_class_code VARCHAR(13) NOT NULL;

-- ====================================
-- TEACHER SUBJECTS TABLE
-- ====================================
ALTER TABLE teacher_subjects ADD COLUMN IF NOT EXISTS teacher_subject_code VARCHAR(13) UNIQUE;
UPDATE teacher_subjects SET teacher_subject_code = generate_identifier() WHERE teacher_subject_code IS NULL;
ALTER TABLE teacher_subjects MODIFY COLUMN teacher_subject_code VARCHAR(13) NOT NULL;

-- ====================================
-- TERMS TABLE
-- ====================================
ALTER TABLE terms ADD COLUMN IF NOT EXISTS term_code VARCHAR(13) UNIQUE;
UPDATE terms SET term_code = generate_identifier() WHERE term_code IS NULL;
ALTER TABLE terms MODIFY COLUMN term_code VARCHAR(13) NOT NULL;

-- ====================================
-- TRANSPORT ASSIGNMENTS TABLE
-- ====================================
ALTER TABLE transport_assignments ADD COLUMN IF NOT EXISTS transport_assignment_code VARCHAR(13) UNIQUE;
UPDATE transport_assignments SET transport_assignment_code = generate_identifier() WHERE transport_assignment_code IS NULL;
ALTER TABLE transport_assignments MODIFY COLUMN transport_assignment_code VARCHAR(13) NOT NULL;

-- ====================================
-- SCHOOL GROUP MEMBERS TABLE
-- ====================================
ALTER TABLE school_group_members ADD COLUMN IF NOT EXISTS group_member_code VARCHAR(13) UNIQUE;
UPDATE school_group_members SET group_member_code = generate_identifier() WHERE group_member_code IS NULL;
ALTER TABLE school_group_members MODIFY COLUMN group_member_code VARCHAR(13) NOT NULL;

-- ====================================
-- Create View: User Lookup by Code
-- ====================================
DROP VIEW IF EXISTS user_lookup;
CREATE VIEW user_lookup AS
SELECT user_code, id, email, first_name, last_name, school_id 
FROM users;

-- ====================================
-- Create View: School Lookup by Code
-- ====================================
DROP VIEW IF EXISTS school_lookup;
CREATE VIEW school_lookup AS
SELECT school_code, id, name, email, phone 
FROM schools;

-- ====================================
-- Create View: Staff Lookup by Code
-- ====================================
DROP VIEW IF EXISTS staff_lookup;
CREATE VIEW staff_lookup AS
SELECT staff_code, id, user_id, school_id, position 
FROM staff;

-- ====================================
-- Create View: Teacher Lookup by Code
-- ====================================
DROP VIEW IF EXISTS teacher_lookup;
CREATE VIEW teacher_lookup AS
SELECT teacher_code, id, user_id, school_id, qualification 
FROM teachers;

-- ====================================
-- Create View: Student Lookup by Code
-- ====================================
DROP VIEW IF EXISTS student_lookup;
CREATE VIEW student_lookup AS
SELECT student_code, id, user_id, school_id 
FROM students;

-- ====================================
-- Create View: Class Lookup by Code
-- ====================================
DROP VIEW IF EXISTS class_lookup;
CREATE VIEW class_lookup AS
SELECT class_code, id, name, school_id, class_teacher_id 
FROM classes;

-- ====================================
-- Verification Queries
-- ====================================
-- Run these to verify all columns were added successfully:
/*
SELECT 'users' as table_name, COUNT(*) as total_records FROM users
UNION ALL
SELECT 'schools', COUNT(*) FROM schools
UNION ALL
SELECT 'staff', COUNT(*) FROM staff
UNION ALL
SELECT 'teachers', COUNT(*) FROM teachers
UNION ALL
SELECT 'students', COUNT(*) FROM students
UNION ALL
SELECT 'classes', COUNT(*) FROM classes
ORDER BY table_name;

-- Check for any NULL identifier codes
SELECT 'users' as table_name, COUNT(*) as null_codes 
FROM users WHERE user_code IS NULL
UNION ALL
SELECT 'schools', COUNT(*) FROM schools WHERE school_code IS NULL
UNION ALL
SELECT 'staff', COUNT(*) FROM staff WHERE staff_code IS NULL;
*/

-- ====================================
-- COMPLETION
-- ====================================
-- This migration adds unique identifier columns to all main tables
-- for frontend API usage. The schema is now:
-- - Backend: uses id (auto-increment, hidden from frontend)
-- - Frontend: uses [entity]_code (13-char unique identifiers)
-- 
-- All GET requests should use the [entity]_code instead of id
-- All POST/PUT requests should reference by id in the body
-- Foreign key relationships in backend remain unchanged
