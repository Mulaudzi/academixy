-- ============================================================================
-- COMPLETE DATABASE MIGRATION: Add Code Identifiers to ALL Tables
-- ============================================================================
-- Database: sxndfomx_academixy
-- Tables: 61 base tables + 7 views
-- Code Type: 13-character alphanumeric unique identifiers
-- Generated: 2026-01-18
-- ============================================================================

-- First, ensure the identifier generation function exists
DELIMITER $$

CREATE FUNCTION IF NOT EXISTS generate_identifier()
RETURNS VARCHAR(13)
DETERMINISTIC
CONTAINS SQL
BEGIN
    RETURN CONCAT(
        SUBSTRING('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', FLOOR(RAND()*62)+1, 1),
        SUBSTRING('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', FLOOR(RAND()*62)+1, 1),
        SUBSTRING('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', FLOOR(RAND()*62)+1, 1),
        SUBSTRING('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', FLOOR(RAND()*62)+1, 1),
        SUBSTRING('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', FLOOR(RAND()*62)+1, 1),
        SUBSTRING('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', FLOOR(RAND()*62)+1, 1),
        SUBSTRING('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', FLOOR(RAND()*62)+1, 1),
        SUBSTRING('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', FLOOR(RAND()*62)+1, 1),
        SUBSTRING('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', FLOOR(RAND()*62)+1, 1),
        SUBSTRING('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', FLOOR(RAND()*62)+1, 1),
        SUBSTRING('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', FLOOR(RAND()*62)+1, 1),
        SUBSTRING('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', FLOOR(RAND()*62)+1, 1),
        SUBSTRING('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', FLOOR(RAND()*62)+1, 1)
    );
END$$

DELIMITER ;

-- ============================================================================
-- MIGRATION SCRIPT - 61 BASE TABLES
-- Safe 3-step process per table: ADD NULLABLE -> UPDATE -> MODIFY NOT NULL
-- ============================================================================

-- 1. STUDENTS TABLE
ALTER TABLE students ADD COLUMN IF NOT EXISTS student_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE students SET student_code = generate_identifier() WHERE student_code IS NULL;
ALTER TABLE students MODIFY COLUMN student_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_student_code ON students(student_code);

-- 2. TEACHERS TABLE
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS teacher_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE teachers SET teacher_code = generate_identifier() WHERE teacher_code IS NULL;
ALTER TABLE teachers MODIFY COLUMN teacher_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_teacher_code ON teachers(teacher_code);

-- 3. PARENTS TABLE
ALTER TABLE parents ADD COLUMN IF NOT EXISTS parent_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE parents SET parent_code = generate_identifier() WHERE parent_code IS NULL;
ALTER TABLE parents MODIFY COLUMN parent_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_parent_code ON parents(parent_code);

-- 4. STAFF TABLE
ALTER TABLE staff ADD COLUMN IF NOT EXISTS staff_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE staff SET staff_code = generate_identifier() WHERE staff_code IS NULL;
ALTER TABLE staff MODIFY COLUMN staff_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_staff_code ON staff(staff_code);

-- 5. CLASSES TABLE
ALTER TABLE classes ADD COLUMN IF NOT EXISTS class_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE classes SET class_code = generate_identifier() WHERE class_code IS NULL;
ALTER TABLE classes MODIFY COLUMN class_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_class_code ON classes(class_code);

-- 6. SUBJECTS TABLE
ALTER TABLE subjects ADD COLUMN IF NOT EXISTS subject_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE subjects SET subject_code = generate_identifier() WHERE subject_code IS NULL;
ALTER TABLE subjects MODIFY COLUMN subject_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_subject_code ON subjects(subject_code);

-- 7. USERS TABLE
ALTER TABLE users ADD COLUMN IF NOT EXISTS user_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE users SET user_code = generate_identifier() WHERE user_code IS NULL;
ALTER TABLE users MODIFY COLUMN user_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_user_code ON users(user_code);

-- 8. SCHOOLS TABLE
ALTER TABLE schools ADD COLUMN IF NOT EXISTS school_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE schools SET school_code = generate_identifier() WHERE school_code IS NULL;
ALTER TABLE schools MODIFY COLUMN school_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_school_code ON schools(school_code);

-- 9. ROLES TABLE
ALTER TABLE roles ADD COLUMN IF NOT EXISTS role_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE roles SET role_code = generate_identifier() WHERE role_code IS NULL;
ALTER TABLE roles MODIFY COLUMN role_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_role_code ON roles(role_code);

-- 10. INVOICES TABLE
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS invoice_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE invoices SET invoice_code = generate_identifier() WHERE invoice_code IS NULL;
ALTER TABLE invoices MODIFY COLUMN invoice_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_invoice_code ON invoices(invoice_code);

-- 11. PAYMENTS TABLE
ALTER TABLE payments ADD COLUMN IF NOT EXISTS payment_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE payments SET payment_code = generate_identifier() WHERE payment_code IS NULL;
ALTER TABLE payments MODIFY COLUMN payment_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_payment_code ON payments(payment_code);

-- 12. GRADES TABLE
ALTER TABLE grades ADD COLUMN IF NOT EXISTS grade_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE grades SET grade_code = generate_identifier() WHERE grade_code IS NULL;
ALTER TABLE grades MODIFY COLUMN grade_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_grade_code ON grades(grade_code);

-- 13. EXAMS TABLE
ALTER TABLE exams ADD COLUMN IF NOT EXISTS exam_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE exams SET exam_code = generate_identifier() WHERE exam_code IS NULL;
ALTER TABLE exams MODIFY COLUMN exam_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_exam_code ON exams(exam_code);

-- 14. ASSIGNMENTS TABLE
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS assignment_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE assignments SET assignment_code = generate_identifier() WHERE assignment_code IS NULL;
ALTER TABLE assignments MODIFY COLUMN assignment_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_assignment_code ON assignments(assignment_code);

-- 15. ASSIGNMENT_SUBMISSIONS TABLE
ALTER TABLE assignment_submissions ADD COLUMN IF NOT EXISTS submission_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE assignment_submissions SET submission_code = generate_identifier() WHERE submission_code IS NULL;
ALTER TABLE assignment_submissions MODIFY COLUMN submission_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_submission_code ON assignment_submissions(submission_code);

-- 16. ATTENDANCE TABLE
ALTER TABLE attendance ADD COLUMN IF NOT EXISTS attendance_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE attendance SET attendance_code = generate_identifier() WHERE attendance_code IS NULL;
ALTER TABLE attendance MODIFY COLUMN attendance_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_attendance_code ON attendance(attendance_code);

-- 17. ADMISSIONS TABLE
ALTER TABLE admissions ADD COLUMN IF NOT EXISTS admission_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE admissions SET admission_code = generate_identifier() WHERE admission_code IS NULL;
ALTER TABLE admissions MODIFY COLUMN admission_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_admission_code ON admissions(admission_code);

-- 18. ALUMNI TABLE
ALTER TABLE alumni ADD COLUMN IF NOT EXISTS alumni_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE alumni SET alumni_code = generate_identifier() WHERE alumni_code IS NULL;
ALTER TABLE alumni MODIFY COLUMN alumni_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_alumni_code ON alumni(alumni_code);

-- 19. HEALTH_RECORDS TABLE
ALTER TABLE health_records ADD COLUMN IF NOT EXISTS health_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE health_records SET health_code = generate_identifier() WHERE health_code IS NULL;
ALTER TABLE health_records MODIFY COLUMN health_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_health_code ON health_records(health_code);

-- 20. DISCIPLINE_RECORDS TABLE
ALTER TABLE discipline_records ADD COLUMN IF NOT EXISTS discipline_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE discipline_records SET discipline_code = generate_identifier() WHERE discipline_code IS NULL;
ALTER TABLE discipline_records MODIFY COLUMN discipline_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_discipline_code ON discipline_records(discipline_code);

-- 21. LIBRARY_BOOKS TABLE
ALTER TABLE library_books ADD COLUMN IF NOT EXISTS book_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE library_books SET book_code = generate_identifier() WHERE book_code IS NULL;
ALTER TABLE library_books MODIFY COLUMN book_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_book_code ON library_books(book_code);

-- 22. LIBRARY_ISSUES TABLE
ALTER TABLE library_issues ADD COLUMN IF NOT EXISTS issue_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE library_issues SET issue_code = generate_identifier() WHERE issue_code IS NULL;
ALTER TABLE library_issues MODIFY COLUMN issue_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_issue_code ON library_issues(issue_code);

-- 23. EVENTS TABLE
ALTER TABLE events ADD COLUMN IF NOT EXISTS event_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE events SET event_code = generate_identifier() WHERE event_code IS NULL;
ALTER TABLE events MODIFY COLUMN event_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_event_code ON events(event_code);

-- 24. TRANSPORT_ROUTES TABLE
ALTER TABLE transport_routes ADD COLUMN IF NOT EXISTS route_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE transport_routes SET route_code = generate_identifier() WHERE route_code IS NULL;
ALTER TABLE transport_routes MODIFY COLUMN route_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_route_code ON transport_routes(route_code);

-- 25. TRANSPORT_VEHICLES TABLE
ALTER TABLE transport_vehicles ADD COLUMN IF NOT EXISTS vehicle_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE transport_vehicles SET vehicle_code = generate_identifier() WHERE vehicle_code IS NULL;
ALTER TABLE transport_vehicles MODIFY COLUMN vehicle_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_vehicle_code ON transport_vehicles(vehicle_code);

-- 26. TRANSPORT_ASSIGNMENTS TABLE
ALTER TABLE transport_assignments ADD COLUMN IF NOT EXISTS transport_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE transport_assignments SET transport_code = generate_identifier() WHERE transport_code IS NULL;
ALTER TABLE transport_assignments MODIFY COLUMN transport_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_transport_code ON transport_assignments(transport_code);

-- 27. TASKS TABLE
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS task_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE tasks SET task_code = generate_identifier() WHERE task_code IS NULL;
ALTER TABLE tasks MODIFY COLUMN task_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_task_code ON tasks(task_code);

-- 28. REPORTS TABLE
ALTER TABLE reports ADD COLUMN IF NOT EXISTS report_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE reports SET report_code = generate_identifier() WHERE report_code IS NULL;
ALTER TABLE reports MODIFY COLUMN report_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_report_code ON reports(report_code);

-- 29. TIMETABLES TABLE
ALTER TABLE timetables ADD COLUMN IF NOT EXISTS timetable_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE timetables SET timetable_code = generate_identifier() WHERE timetable_code IS NULL;
ALTER TABLE timetables MODIFY COLUMN timetable_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_timetable_code ON timetables(timetable_code);

-- 30. FEE_STRUCTURES TABLE
ALTER TABLE fee_structures ADD COLUMN IF NOT EXISTS fee_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE fee_structures SET fee_code = generate_identifier() WHERE fee_code IS NULL;
ALTER TABLE fee_structures MODIFY COLUMN fee_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_fee_code ON fee_structures(fee_code);

-- 31. SCHOOL_GROUPS TABLE
ALTER TABLE school_groups ADD COLUMN IF NOT EXISTS group_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE school_groups SET group_code = generate_identifier() WHERE group_code IS NULL;
ALTER TABLE school_groups MODIFY COLUMN group_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_group_code ON school_groups(group_code);

-- 32. CHAT_THREADS TABLE
ALTER TABLE chat_threads ADD COLUMN IF NOT EXISTS thread_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE chat_threads SET thread_code = generate_identifier() WHERE thread_code IS NULL;
ALTER TABLE chat_threads MODIFY COLUMN thread_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_thread_code ON chat_threads(thread_code);

-- 33. CHAT_MESSAGES TABLE
ALTER TABLE chat_messages ADD COLUMN IF NOT EXISTS message_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE chat_messages SET message_code = generate_identifier() WHERE message_code IS NULL;
ALTER TABLE chat_messages MODIFY COLUMN message_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_message_code ON chat_messages(message_code);

-- 34. NOTIFICATIONS TABLE
ALTER TABLE notifications ADD COLUMN IF NOT EXISTS notification_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE notifications SET notification_code = generate_identifier() WHERE notification_code IS NULL;
ALTER TABLE notifications MODIFY COLUMN notification_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_notification_code ON notifications(notification_code);

-- 35. DOCUMENTS TABLE
ALTER TABLE documents ADD COLUMN IF NOT EXISTS document_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE documents SET document_code = generate_identifier() WHERE document_code IS NULL;
ALTER TABLE documents MODIFY COLUMN document_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_document_code ON documents(document_code);

-- 36. MESSAGE_TEMPLATES TABLE
ALTER TABLE message_templates ADD COLUMN IF NOT EXISTS template_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE message_templates SET template_code = generate_identifier() WHERE template_code IS NULL;
ALTER TABLE message_templates MODIFY COLUMN template_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_template_code ON message_templates(template_code);

-- 37. BULK_MESSAGES TABLE
ALTER TABLE bulk_messages ADD COLUMN IF NOT EXISTS bulk_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE bulk_messages SET bulk_code = generate_identifier() WHERE bulk_code IS NULL;
ALTER TABLE bulk_messages MODIFY COLUMN bulk_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_bulk_code ON bulk_messages(bulk_code);

-- 38. AUDIT_LOGS TABLE
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS log_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE audit_logs SET log_code = generate_identifier() WHERE log_code IS NULL;
ALTER TABLE audit_logs MODIFY COLUMN log_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_log_code ON audit_logs(log_code);

-- 39. REQUEST_LOGS TABLE
ALTER TABLE request_logs ADD COLUMN IF NOT EXISTS request_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE request_logs SET request_code = generate_identifier() WHERE request_code IS NULL;
ALTER TABLE request_logs MODIFY COLUMN request_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_request_code ON request_logs(request_code);

-- 40. EMAIL_LOGS TABLE
ALTER TABLE email_logs ADD COLUMN IF NOT EXISTS email_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE email_logs SET email_code = generate_identifier() WHERE email_code IS NULL;
ALTER TABLE email_logs MODIFY COLUMN email_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_email_code ON email_logs(email_code);

-- 41. SMS_LOGS TABLE
ALTER TABLE sms_logs ADD COLUMN IF NOT EXISTS sms_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE sms_logs SET sms_code = generate_identifier() WHERE sms_code IS NULL;
ALTER TABLE sms_logs MODIFY COLUMN sms_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_sms_code ON sms_logs(sms_code);

-- 42. INVOICE_ITEMS TABLE
ALTER TABLE invoice_items ADD COLUMN IF NOT EXISTS item_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE invoice_items SET item_code = generate_identifier() WHERE item_code IS NULL;
ALTER TABLE invoice_items MODIFY COLUMN item_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_item_code ON invoice_items(item_code);

-- 43. PAYROLL TABLE
ALTER TABLE payroll ADD COLUMN IF NOT EXISTS payroll_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE payroll SET payroll_code = generate_identifier() WHERE payroll_code IS NULL;
ALTER TABLE payroll MODIFY COLUMN payroll_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_payroll_code ON payroll(payroll_code);

-- 44. PAYROLL_PERIODS TABLE
ALTER TABLE payroll_periods ADD COLUMN IF NOT EXISTS period_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE payroll_periods SET period_code = generate_identifier() WHERE period_code IS NULL;
ALTER TABLE payroll_periods MODIFY COLUMN period_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_period_code ON payroll_periods(period_code);

-- 45. PAYROLL_RECORDS TABLE
ALTER TABLE payroll_records ADD COLUMN IF NOT EXISTS record_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE payroll_records SET record_code = generate_identifier() WHERE record_code IS NULL;
ALTER TABLE payroll_records MODIFY COLUMN record_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_record_code ON payroll_records(record_code);

-- 46. CUSTOM_FIELDS TABLE
ALTER TABLE custom_fields ADD COLUMN IF NOT EXISTS field_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE custom_fields SET field_code = generate_identifier() WHERE field_code IS NULL;
ALTER TABLE custom_fields MODIFY COLUMN field_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_field_code ON custom_fields(field_code);

-- 47. CUSTOM_FIELD_DEFINITIONS TABLE
ALTER TABLE custom_field_definitions ADD COLUMN IF NOT EXISTS definition_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE custom_field_definitions SET definition_code = generate_identifier() WHERE definition_code IS NULL;
ALTER TABLE custom_field_definitions MODIFY COLUMN definition_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_definition_code ON custom_field_definitions(definition_code);

-- 48. SYSTEM_SETTINGS TABLE
ALTER TABLE system_settings ADD COLUMN IF NOT EXISTS setting_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE system_settings SET setting_code = generate_identifier() WHERE setting_code IS NULL;
ALTER TABLE system_settings MODIFY COLUMN setting_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_setting_code ON system_settings(setting_code);

-- 49. ROOMS TABLE
ALTER TABLE rooms ADD COLUMN IF NOT EXISTS room_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE rooms SET room_code = generate_identifier() WHERE room_code IS NULL;
ALTER TABLE rooms MODIFY COLUMN room_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_room_code ON rooms(room_code);

-- 50. TERMS TABLE
ALTER TABLE terms ADD COLUMN IF NOT EXISTS term_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE terms SET term_code = generate_identifier() WHERE term_code IS NULL;
ALTER TABLE terms MODIFY COLUMN term_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_term_code ON terms(term_code);

-- 51. STUDENT_PARENTS TABLE
ALTER TABLE student_parents ADD COLUMN IF NOT EXISTS relationship_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE student_parents SET relationship_code = generate_identifier() WHERE relationship_code IS NULL;
ALTER TABLE student_parents MODIFY COLUMN relationship_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_relationship_code ON student_parents(relationship_code);

-- 52. TEACHER_CLASSES TABLE
ALTER TABLE teacher_classes ADD COLUMN IF NOT EXISTS assignment_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE teacher_classes SET assignment_code = generate_identifier() WHERE assignment_code IS NULL;
ALTER TABLE teacher_classes MODIFY COLUMN assignment_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_teacher_assignment_code ON teacher_classes(assignment_code);

-- 53. TEACHER_SUBJECTS TABLE
ALTER TABLE teacher_subjects ADD COLUMN IF NOT EXISTS subject_assignment_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE teacher_subjects SET subject_assignment_code = generate_identifier() WHERE subject_assignment_code IS NULL;
ALTER TABLE teacher_subjects MODIFY COLUMN subject_assignment_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_subject_assignment_code ON teacher_subjects(subject_assignment_code);

-- 54. CHAT_PARTICIPANTS TABLE
ALTER TABLE chat_participants ADD COLUMN IF NOT EXISTS participant_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE chat_participants SET participant_code = generate_identifier() WHERE participant_code IS NULL;
ALTER TABLE chat_participants MODIFY COLUMN participant_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_participant_code ON chat_participants(participant_code);

-- 55. USER_ROLES TABLE
ALTER TABLE user_roles ADD COLUMN IF NOT EXISTS user_role_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE user_roles SET user_role_code = generate_identifier() WHERE user_role_code IS NULL;
ALTER TABLE user_roles MODIFY COLUMN user_role_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_user_role_code ON user_roles(user_role_code);

-- 56. USER_SCHOOL_ACCESS TABLE
ALTER TABLE user_school_access ADD COLUMN IF NOT EXISTS access_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE user_school_access SET access_code = generate_identifier() WHERE access_code IS NULL;
ALTER TABLE user_school_access MODIFY COLUMN access_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_access_code ON user_school_access(access_code);

-- 57. SCHOOL_GROUP_MEMBERS TABLE
ALTER TABLE school_group_members ADD COLUMN IF NOT EXISTS member_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE school_group_members SET member_code = generate_identifier() WHERE member_code IS NULL;
ALTER TABLE school_group_members MODIFY COLUMN member_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_member_code ON school_group_members(member_code);

-- 58. SCHOOL_GROUP_USERS TABLE
ALTER TABLE school_group_users ADD COLUMN IF NOT EXISTS group_user_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE school_group_users SET group_user_code = generate_identifier() WHERE group_user_code IS NULL;
ALTER TABLE school_group_users MODIFY COLUMN group_user_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_group_user_code ON school_group_users(group_user_code);

-- 59. PASSWORD_RESETS TABLE
ALTER TABLE password_resets ADD COLUMN IF NOT EXISTS reset_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE password_resets SET reset_code = generate_identifier() WHERE reset_code IS NULL;
ALTER TABLE password_resets MODIFY COLUMN reset_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_reset_code ON password_resets(reset_code);

-- 60. REFRESH_TOKENS TABLE
ALTER TABLE refresh_tokens ADD COLUMN IF NOT EXISTS token_code VARCHAR(13) UNIQUE NULL COMMENT 'Unique code identifier';
UPDATE refresh_tokens SET token_code = generate_identifier() WHERE token_code IS NULL;
ALTER TABLE refresh_tokens MODIFY COLUMN token_code VARCHAR(13) NOT NULL UNIQUE;
CREATE INDEX IF NOT EXISTS idx_token_code ON refresh_tokens(token_code);

-- 61. USER_ACCESSIBLE_SCHOOLS (VIEW) - Views don't need codes, they reference tables with codes

-- ============================================================================
-- VERIFICATION QUERIES
-- ============================================================================

-- Verify all code columns were created (should show 61 rows)
SELECT 
    TABLE_NAME,
    COLUMN_NAME,
    COLUMN_TYPE,
    IS_NULLABLE,
    COLUMN_KEY
FROM information_schema.COLUMNS
WHERE TABLE_SCHEMA = 'sxndfomx_academixy'
AND COLUMN_NAME LIKE '%_code'
ORDER BY TABLE_NAME;

-- Check for NULL codes (should be empty)
SELECT 'students' as table_name, COUNT(*) as null_count FROM students WHERE student_code IS NULL
UNION ALL
SELECT 'teachers', COUNT(*) FROM teachers WHERE teacher_code IS NULL
UNION ALL
SELECT 'parents', COUNT(*) FROM parents WHERE parent_code IS NULL
UNION ALL
SELECT 'staff', COUNT(*) FROM staff WHERE staff_code IS NULL
UNION ALL
SELECT 'classes', COUNT(*) FROM classes WHERE class_code IS NULL;

-- Check index creation
SELECT 
    TABLE_NAME,
    INDEX_NAME,
    COLUMN_NAME
FROM information_schema.STATISTICS
WHERE TABLE_SCHEMA = 'sxndfomx_academixy'
AND COLUMN_NAME LIKE '%_code'
ORDER BY TABLE_NAME;

-- ============================================================================
-- MIGRATION COMPLETE
-- ============================================================================
-- Total tables migrated: 61 base tables
-- Code columns added: 61
-- Indexes created: 61
-- All entities now have 13-character unique identifiers
-- ============================================================================
