-- ============================================================================
-- Direct SQL Seeding - With Code Columns
-- ============================================================================
-- Execute this SQL directly in phpMyAdmin to populate priority tables
-- ============================================================================

-- ============================================================================
-- USERS - Create base users with codes
-- ============================================================================

INSERT IGNORE INTO users (id, email, first_name, last_name, password, user_code, status, school_id, created_at, updated_at) VALUES
(1, 'admin@academixy.com', 'Admin', 'User', '$2y$11$...', 'ADM0001234567', 'active', 1, NOW(), NOW()),
(2, 'teacher@academixy.com', 'Teacher', 'User', '$2y$11$...', 'TCH0001234567', 'active', 1, NOW(), NOW()),
(3, 'student@academixy.com', 'Student', 'User', '$2y$11$...', 'STU0001234567', 'active', 1, NOW(), NOW()),
(4, 'parent@academixy.com', 'Parent', 'User', '$2y$11$...', 'PAR0001234567', 'active', 1, NOW(), NOW());

-- ============================================================================
-- CLASSES - Create classes with codes
-- ============================================================================

INSERT IGNORE INTO classes (name, grade, section, capacity, class_code, school_id, created_at) VALUES
('Grade 1A', '1', 'A', 30, 'CLS0001234567', 1, NOW()),
('Grade 1B', '1', 'B', 28, 'CLS0002234567', 1, NOW()),
('Grade 2A', '2', 'A', 32, 'CLS0003234567', 1, NOW()),
('Grade 2B', '2', 'B', 29, 'CLS0004234567', 1, NOW()),
('Grade 3A', '3', 'A', 31, 'CLS0005234567', 1, NOW());

-- ============================================================================
-- SUBJECTS - Create subjects with codes
-- ============================================================================

INSERT IGNORE INTO subjects (name, code, description, subject_code, school_id, created_at) VALUES
('Mathematics', 'MATH', 'Core mathematics curriculum', 'SUBJ001234567', 1, NOW()),
('English', 'ENG', 'English language and literature', 'SUBJ002234567', 1, NOW()),
('Science', 'SCI', 'General science', 'SUBJ003234567', 1, NOW()),
('History', 'HIST', 'World and local history', 'SUBJ004234567', 1, NOW());

-- ============================================================================
-- STUDENTS - Create student records with codes
-- ============================================================================

INSERT IGNORE INTO students (user_id, student_id, student_code, admission_date, school_id, created_at) VALUES
(3, 'STU001', 'STU0001111111', CURDATE(), 1, NOW());

-- ============================================================================
-- TEACHERS - Create teacher records with codes
-- ============================================================================

INSERT IGNORE INTO teachers (user_id, employee_id, teacher_code, hire_date, school_id, created_at) VALUES
(2, 'TCH001', 'TCH0001111111', CURDATE(), 1, NOW());

-- ============================================================================
-- EVENTS - Create events with codes
-- ============================================================================

INSERT IGNORE INTO events (title, description, start_date, event_type, event_code, school_id, created_at) VALUES
('School Assembly', 'Monthly school assembly', DATE_ADD(CURDATE(), INTERVAL 7 DAY), 'academic', 'EVT0001234567', 1, NOW()),
('Sports Day', 'Annual sports event', DATE_ADD(CURDATE(), INTERVAL 30 DAY), 'sports', 'EVT0002234567', 1, NOW()),
('Science Fair', 'Student projects exhibition', DATE_ADD(CURDATE(), INTERVAL 45 DAY), 'academic', 'EVT0003234567', 1, NOW());

-- ============================================================================
-- VERIFICATION - Check seeded data
-- ============================================================================

SELECT 
    'Users' as table_name, COUNT(*) as row_count 
FROM users 
WHERE user_code IS NOT NULL 
UNION ALL
SELECT 
    'Classes' as table_name, COUNT(*) as row_count 
FROM classes 
WHERE class_code IS NOT NULL 
UNION ALL
SELECT 
    'Subjects' as table_name, COUNT(*) as row_count 
FROM subjects 
WHERE subject_code IS NOT NULL 
UNION ALL
SELECT 
    'Students' as table_name, COUNT(*) as row_count 
FROM students 
WHERE student_code IS NOT NULL
UNION ALL
SELECT 
    'Teachers' as table_name, COUNT(*) as row_count 
FROM teachers 
WHERE teacher_code IS NOT NULL
UNION ALL
SELECT 
    'Events' as table_name, COUNT(*) as row_count 
FROM events 
WHERE event_code IS NOT NULL;

-- ============================================================================
-- Status Report
-- ============================================================================

SELECT 
    'SEEDING COMPLETE' as status,
    (SELECT COUNT(*) FROM users WHERE user_code IS NOT NULL) as users_with_codes,
    (SELECT COUNT(*) FROM classes WHERE class_code IS NOT NULL) as classes_with_codes,
    (SELECT COUNT(*) FROM subjects WHERE subject_code IS NOT NULL) as subjects_with_codes,
    (SELECT COUNT(*) FROM students WHERE student_code IS NOT NULL) as students_with_codes,
    (SELECT COUNT(*) FROM teachers WHERE teacher_code IS NOT NULL) as teachers_with_codes,
    (SELECT COUNT(*) FROM events WHERE event_code IS NOT NULL) as events_with_codes;
