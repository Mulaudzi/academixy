-- =====================================================
-- Academixy Seed Data - Comprehensive Test Data
-- Run AFTER schema.sql
-- =====================================================

-- =====================================================
-- ADDITIONAL TABLES (if not in schema)
-- =====================================================

CREATE TABLE IF NOT EXISTS password_resets (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    token VARCHAR(255) NOT NULL,
    expires_at TIMESTAMP NOT NULL,
    used_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_token (token),
    INDEX idx_user (user_id)
);

CREATE TABLE IF NOT EXISTS documents (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id INT NOT NULL,
    document_type VARCHAR(100) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    original_name VARCHAR(255),
    file_size INT,
    mime_type VARCHAR(100),
    uploaded_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id),
    FOREIGN KEY (uploaded_by) REFERENCES users(id),
    INDEX idx_entity (entity_type, entity_id)
);

CREATE TABLE IF NOT EXISTS notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT,
    link VARCHAR(500),
    is_read BOOLEAN DEFAULT FALSE,
    read_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user_unread (user_id, is_read)
);

CREATE TABLE IF NOT EXISTS terms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    academic_year YEAR NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_current BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id),
    UNIQUE KEY (school_id, name, academic_year)
);

CREATE TABLE IF NOT EXISTS rooms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    building VARCHAR(100),
    floor INT,
    capacity INT,
    room_type ENUM('classroom', 'lab', 'library', 'hall', 'office', 'other') DEFAULT 'classroom',
    status ENUM('available', 'occupied', 'maintenance') DEFAULT 'available',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id)
);

-- =====================================================
-- CLEAR EXISTING TEST DATA
-- =====================================================

SET FOREIGN_KEY_CHECKS = 0;
TRUNCATE TABLE student_parents;
TRUNCATE TABLE teacher_subjects;
TRUNCATE TABLE teacher_classes;
TRUNCATE TABLE invoice_items;
TRUNCATE TABLE payments;
TRUNCATE TABLE invoices;
TRUNCATE TABLE attendance;
TRUNCATE TABLE grades;
TRUNCATE TABLE students;
TRUNCATE TABLE parents;
TRUNCATE TABLE teachers;
TRUNCATE TABLE staff;
SET FOREIGN_KEY_CHECKS = 1;

-- =====================================================
-- SCHOOLS
-- =====================================================

INSERT INTO schools (id, name, code, address, phone, email, subscription_tier, status) VALUES
(1, 'Academixy Primary School', 'APS001', '123 Education Street, Sandton, Johannesburg, 2196', '+27 11 234 5678', 'primary@academixy.com', 'legacy', 'active'),
(2, 'Academixy High School', 'AHS001', '456 Knowledge Avenue, Rosebank, Johannesburg, 2196', '+27 11 345 6789', 'high@academixy.com', 'prestige', 'active')
ON DUPLICATE KEY UPDATE name = VALUES(name);

-- =====================================================
-- TERMS
-- =====================================================

INSERT INTO terms (school_id, name, academic_year, start_date, end_date, is_current) VALUES
(1, 'Term 1', 2024, '2024-01-15', '2024-03-28', FALSE),
(1, 'Term 2', 2024, '2024-04-08', '2024-06-21', FALSE),
(1, 'Term 3', 2024, '2024-07-15', '2024-09-27', FALSE),
(1, 'Term 4', 2024, '2024-10-07', '2024-12-06', TRUE),
(2, 'Term 1', 2024, '2024-01-15', '2024-03-28', FALSE),
(2, 'Term 4', 2024, '2024-10-07', '2024-12-06', TRUE)
ON DUPLICATE KEY UPDATE is_current = VALUES(is_current);

-- =====================================================
-- ROOMS
-- =====================================================

INSERT INTO rooms (school_id, name, building, floor, capacity, room_type) VALUES
(1, 'Room 101', 'Main Building', 1, 35, 'classroom'),
(1, 'Room 102', 'Main Building', 1, 35, 'classroom'),
(1, 'Room 201', 'Main Building', 2, 40, 'classroom'),
(1, 'Science Lab', 'Science Block', 1, 30, 'lab'),
(1, 'Computer Lab', 'Technology Block', 1, 25, 'lab'),
(1, 'Library', 'Resource Center', 1, 100, 'library'),
(2, 'Room A1', 'Block A', 1, 40, 'classroom'),
(2, 'Room A2', 'Block A', 1, 40, 'classroom'),
(2, 'Physics Lab', 'Science Wing', 1, 30, 'lab');

-- =====================================================
-- USERS (Password: password123 for all)
-- =====================================================

INSERT INTO users (id, email, password, first_name, last_name, phone, school_id, status) VALUES
-- Developers & Masters
(1, 'developer@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'System', 'Developer', '+27 82 000 0001', 1, 'active'),
(2, 'master@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Master', 'Operator', '+27 82 000 0002', 1, 'active'),
-- School 1 Admins
(3, 'admin@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Admin', 'User', '+27 82 000 0003', 1, 'active'),
(4, 'bursar@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Finance', 'Manager', '+27 82 000 0004', 1, 'active'),
-- School 1 Teachers (IDs 5-14)
(5, 'john.smith@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'John', 'Smith', '+27 82 100 0001', 1, 'active'),
(6, 'sarah.johnson@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Sarah', 'Johnson', '+27 82 100 0002', 1, 'active'),
(7, 'michael.williams@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Michael', 'Williams', '+27 82 100 0003', 1, 'active'),
(8, 'emily.brown@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Emily', 'Brown', '+27 82 100 0004', 1, 'active'),
(9, 'david.jones@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'David', 'Jones', '+27 82 100 0005', 1, 'active'),
(10, 'lisa.davis@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Lisa', 'Davis', '+27 82 100 0006', 1, 'active'),
-- Staff (IDs 15-18)
(15, 'receptionist@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Mary', 'Wilson', '+27 82 200 0001', 1, 'active'),
(16, 'librarian@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'James', 'Taylor', '+27 82 200 0002', 1, 'active'),
(17, 'maintenance@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Robert', 'Anderson', '+27 82 200 0003', 1, 'active'),
-- Parents (IDs 20-40)
(20, 'peter.ndlovu@gmail.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Peter', 'Ndlovu', '+27 83 100 0001', 1, 'active'),
(21, 'grace.ndlovu@gmail.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Grace', 'Ndlovu', '+27 83 100 0002', 1, 'active'),
(22, 'themba.dlamini@gmail.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Themba', 'Dlamini', '+27 83 100 0003', 1, 'active'),
(23, 'nomsa.mthembu@gmail.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Nomsa', 'Mthembu', '+27 83 100 0004', 1, 'active'),
(24, 'sipho.mokoena@gmail.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Sipho', 'Mokoena', '+27 83 100 0005', 1, 'active'),
(25, 'lindiwe.khumalo@gmail.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Lindiwe', 'Khumalo', '+27 83 100 0006', 1, 'active'),
(26, 'bongani.zulu@gmail.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Bongani', 'Zulu', '+27 83 100 0007', 1, 'active'),
(27, 'thandi.nkosi@gmail.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Thandi', 'Nkosi', '+27 83 100 0008', 1, 'active'),
-- Students (IDs 50+)
(50, 'student1@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Thabo', 'Ndlovu', NULL, 1, 'active'),
(51, 'student2@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Naledi', 'Dlamini', NULL, 1, 'active'),
(52, 'student3@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Kgosi', 'Mthembu', NULL, 1, 'active'),
(53, 'student4@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Lerato', 'Mokoena', NULL, 1, 'active'),
(54, 'student5@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Mpho', 'Khumalo', NULL, 1, 'active'),
(55, 'student6@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Kagiso', 'Zulu', NULL, 1, 'active'),
(56, 'student7@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Amogelang', 'Nkosi', NULL, 1, 'active'),
(57, 'student8@academixy.com', '$argon2id$v=19$m=65536,t=4,p=1$dGVzdHNhbHQ$4kCsGnB7VLlTw3Z+9bTqSA', 'Tshepiso', 'Mahlangu', NULL, 1, 'active')
ON DUPLICATE KEY UPDATE first_name = VALUES(first_name);

-- =====================================================
-- USER ROLES
-- =====================================================

INSERT INTO user_roles (user_id, role_id) VALUES
(1, 6), -- developer
(2, 5), -- master
(3, 4), -- admin
(4, 4), -- admin (bursar)
(5, 3), (6, 3), (7, 3), (8, 3), (9, 3), (10, 3), -- teachers
(15, 4), (16, 4), (17, 4), -- staff as admin-level for now (or create staff role)
(20, 2), (21, 2), (22, 2), (23, 2), (24, 2), (25, 2), (26, 2), (27, 2), -- parents
(50, 1), (51, 1), (52, 1), (53, 1), (54, 1), (55, 1), (56, 1), (57, 1) -- students
ON DUPLICATE KEY UPDATE role_id = VALUES(role_id);

-- =====================================================
-- TEACHERS
-- =====================================================

INSERT INTO teachers (id, employee_id, user_id, school_id, first_name, last_name, email, phone, qualification, specialization, experience_years, salary, hire_date, status) VALUES
(1, 'TCH2024001', 5, 1, 'John', 'Smith', 'john.smith@academixy.com', '+27 82 100 0001', 'B.Ed Mathematics', 'Mathematics', 12, 45000.00, '2018-01-15', 'active'),
(2, 'TCH2024002', 6, 1, 'Sarah', 'Johnson', 'sarah.johnson@academixy.com', '+27 82 100 0002', 'B.A English, PGCE', 'English Language', 8, 42000.00, '2019-03-01', 'active'),
(3, 'TCH2024003', 7, 1, 'Michael', 'Williams', 'michael.williams@academixy.com', '+27 82 100 0003', 'B.Sc Physics', 'Physical Science', 15, 48000.00, '2015-07-20', 'active'),
(4, 'TCH2024004', 8, 1, 'Emily', 'Brown', 'emily.brown@academixy.com', '+27 82 100 0004', 'B.Sc Biology', 'Life Sciences', 6, 40000.00, '2020-01-10', 'active'),
(5, 'TCH2024005', 9, 1, 'David', 'Jones', 'david.jones@academixy.com', '+27 82 100 0005', 'B.Com Accounting', 'Accounting', 10, 44000.00, '2017-06-15', 'active'),
(6, 'TCH2024006', 10, 1, 'Lisa', 'Davis', 'lisa.davis@academixy.com', '+27 82 100 0006', 'B.A History', 'History & Geography', 7, 41000.00, '2019-08-01', 'active')
ON DUPLICATE KEY UPDATE first_name = VALUES(first_name);

-- =====================================================
-- STAFF
-- =====================================================

INSERT INTO staff (id, employee_id, user_id, school_id, first_name, last_name, email, phone, department, position, salary, hire_date, status) VALUES
(1, 'STF2024001', 15, 1, 'Mary', 'Wilson', 'receptionist@academixy.com', '+27 82 200 0001', 'Administration', 'Receptionist', 18000.00, '2020-02-01', 'active'),
(2, 'STF2024002', 16, 1, 'James', 'Taylor', 'librarian@academixy.com', '+27 82 200 0002', 'Library', 'Head Librarian', 25000.00, '2018-05-15', 'active'),
(3, 'STF2024003', 17, 1, 'Robert', 'Anderson', 'maintenance@academixy.com', '+27 82 200 0003', 'Facilities', 'Maintenance Supervisor', 22000.00, '2019-09-01', 'active')
ON DUPLICATE KEY UPDATE first_name = VALUES(first_name);

-- =====================================================
-- PARENTS
-- =====================================================

INSERT INTO parents (id, parent_id, user_id, school_id, first_name, last_name, email, phone, occupation, employer, address, city, postal_code, status) VALUES
(1, 'PAR2024001', 20, 1, 'Peter', 'Ndlovu', 'peter.ndlovu@gmail.com', '+27 83 100 0001', 'Engineer', 'Sasol', '15 Oak Street, Sandton', 'Johannesburg', '2196', 'active'),
(2, 'PAR2024002', 21, 1, 'Grace', 'Ndlovu', 'grace.ndlovu@gmail.com', '+27 83 100 0002', 'Doctor', 'Life Healthcare', '15 Oak Street, Sandton', 'Johannesburg', '2196', 'active'),
(3, 'PAR2024003', 22, 1, 'Themba', 'Dlamini', 'themba.dlamini@gmail.com', '+27 83 100 0003', 'Lawyer', 'Bowmans', '22 Birch Road, Rosebank', 'Johannesburg', '2196', 'active'),
(4, 'PAR2024004', 23, 1, 'Nomsa', 'Mthembu', 'nomsa.mthembu@gmail.com', '+27 83 100 0004', 'Teacher', 'Department of Education', '8 Pine Avenue, Fourways', 'Johannesburg', '2191', 'active'),
(5, 'PAR2024005', 24, 1, 'Sipho', 'Mokoena', 'sipho.mokoena@gmail.com', '+27 83 100 0005', 'Accountant', 'KPMG', '45 Maple Lane, Midrand', 'Johannesburg', '1685', 'active'),
(6, 'PAR2024006', 25, 1, 'Lindiwe', 'Khumalo', 'lindiwe.khumalo@gmail.com', '+27 83 100 0006', 'Nurse', 'Netcare', '12 Cedar Close, Bryanston', 'Johannesburg', '2191', 'active'),
(7, 'PAR2024007', 26, 1, 'Bongani', 'Zulu', 'bongani.zulu@gmail.com', '+27 83 100 0007', 'IT Manager', 'MTN', '78 Willow Drive, Lonehill', 'Johannesburg', '2062', 'active'),
(8, 'PAR2024008', 27, 1, 'Thandi', 'Nkosi', 'thandi.nkosi@gmail.com', '+27 83 100 0008', 'Marketing Manager', 'Unilever', '33 Acacia Street, Sunninghill', 'Johannesburg', '2157', 'active')
ON DUPLICATE KEY UPDATE first_name = VALUES(first_name);

-- =====================================================
-- STUDENTS
-- =====================================================

INSERT INTO students (id, student_id, user_id, school_id, first_name, last_name, date_of_birth, gender, grade, class_id, nationality, home_language, address, city, admission_date, status) VALUES
(1, 'STU2024001', 50, 1, 'Thabo', 'Ndlovu', '2010-03-15', 'male', 'Grade 8', 1, 'South African', 'isiZulu', '15 Oak Street, Sandton', 'Johannesburg', '2024-01-15', 'active'),
(2, 'STU2024002', 51, 1, 'Naledi', 'Dlamini', '2010-07-22', 'female', 'Grade 8', 1, 'South African', 'Setswana', '22 Birch Road, Rosebank', 'Johannesburg', '2024-01-15', 'active'),
(3, 'STU2024003', 52, 1, 'Kgosi', 'Mthembu', '2009-11-08', 'male', 'Grade 9', 3, 'South African', 'isiXhosa', '8 Pine Avenue, Fourways', 'Johannesburg', '2023-01-15', 'active'),
(4, 'STU2024004', 53, 1, 'Lerato', 'Mokoena', '2009-05-30', 'female', 'Grade 9', 3, 'South African', 'Sesotho', '45 Maple Lane, Midrand', 'Johannesburg', '2023-01-15', 'active'),
(5, 'STU2024005', 54, 1, 'Mpho', 'Khumalo', '2008-09-12', 'male', 'Grade 10', 4, 'South African', 'isiZulu', '12 Cedar Close, Bryanston', 'Johannesburg', '2022-01-17', 'active'),
(6, 'STU2024006', 55, 1, 'Kagiso', 'Zulu', '2008-02-28', 'female', 'Grade 10', 4, 'South African', 'isiZulu', '78 Willow Drive, Lonehill', 'Johannesburg', '2022-01-17', 'active'),
(7, 'STU2024007', 56, 1, 'Amogelang', 'Nkosi', '2007-06-18', 'male', 'Grade 11', 5, 'South African', 'Sepedi', '33 Acacia Street, Sunninghill', 'Johannesburg', '2021-01-18', 'active'),
(8, 'STU2024008', 57, 1, 'Tshepiso', 'Mahlangu', '2006-12-05', 'female', 'Grade 12', 6, 'South African', 'isiNdebele', '56 Baobab Road, Morningside', 'Johannesburg', '2020-01-13', 'active')
ON DUPLICATE KEY UPDATE first_name = VALUES(first_name);

-- =====================================================
-- STUDENT-PARENT RELATIONSHIPS
-- =====================================================

INSERT INTO student_parents (student_id, parent_id, relation, is_primary, is_emergency_contact, can_pickup, financial_responsible) VALUES
(1, 1, 'father', TRUE, TRUE, TRUE, TRUE),
(1, 2, 'mother', FALSE, TRUE, TRUE, FALSE),
(2, 3, 'father', TRUE, TRUE, TRUE, TRUE),
(3, 4, 'mother', TRUE, TRUE, TRUE, TRUE),
(4, 5, 'father', TRUE, TRUE, TRUE, TRUE),
(5, 6, 'mother', TRUE, TRUE, TRUE, TRUE),
(6, 7, 'father', TRUE, TRUE, TRUE, TRUE),
(7, 8, 'mother', TRUE, TRUE, TRUE, TRUE)
ON DUPLICATE KEY UPDATE relation = VALUES(relation);

-- =====================================================
-- TEACHER SUBJECT ASSIGNMENTS
-- =====================================================

INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES
(1, 1), -- John Smith - Mathematics
(2, 2), -- Sarah Johnson - English
(3, 3), -- Michael Williams - Physical Science
(4, 4), -- Emily Brown - Life Sciences
(5, 7), -- David Jones - Accounting
(6, 5), -- Lisa Davis - History
(6, 6)  -- Lisa Davis - Geography
ON DUPLICATE KEY UPDATE teacher_id = VALUES(teacher_id);

-- =====================================================
-- TEACHER CLASS ASSIGNMENTS
-- =====================================================

INSERT INTO teacher_classes (teacher_id, class_id, subject_id) VALUES
(1, 1, 1), (1, 2, 1), (1, 3, 1), (1, 4, 1), -- Math teacher for grades 8-10
(2, 1, 2), (2, 2, 2), (2, 3, 2), (2, 4, 2), -- English teacher for grades 8-10
(3, 4, 3), (3, 5, 3), (3, 6, 3), -- Science for grades 10-12
(4, 4, 4), (4, 5, 4), (4, 6, 4), -- Life Sciences for grades 10-12
(5, 4, 7), (5, 5, 7), (5, 6, 7), -- Accounting for grades 10-12
(6, 1, 5), (6, 2, 5), (6, 3, 5)  -- History for grades 8-9
ON DUPLICATE KEY UPDATE teacher_id = VALUES(teacher_id);

-- =====================================================
-- INVOICES
-- =====================================================

INSERT INTO invoices (id, invoice_number, school_id, student_id, parent_id, issue_date, due_date, subtotal, discount, vat_amount, total_amount, amount_paid, balance, status, created_by) VALUES
(1, 'INV-2024-0001', 1, 1, 1, '2024-01-15', '2024-02-15', 51000.00, 0, 7650.00, 58650.00, 58650.00, 0, 'paid', 3),
(2, 'INV-2024-0002', 1, 2, 3, '2024-01-15', '2024-02-15', 51000.00, 2550.00, 7267.50, 55717.50, 55717.50, 0, 'paid', 3),
(3, 'INV-2024-0003', 1, 3, 4, '2024-01-15', '2024-02-15', 51000.00, 0, 7650.00, 58650.00, 30000.00, 28650.00, 'partial', 3),
(4, 'INV-2024-0004', 1, 4, 5, '2024-01-15', '2024-02-15', 51000.00, 0, 7650.00, 58650.00, 0, 58650.00, 'overdue', 3),
(5, 'INV-2024-0005', 1, 5, 6, '2024-01-15', '2024-02-15', 51000.00, 5100.00, 6885.00, 52785.00, 52785.00, 0, 'paid', 3),
(6, 'INV-2024-0006', 1, 6, 7, '2024-10-01', '2024-11-01', 15000.00, 0, 2250.00, 17250.00, 0, 17250.00, 'issued', 3),
(7, 'INV-2024-0007', 1, 7, 8, '2024-10-01', '2024-11-01', 15000.00, 0, 2250.00, 17250.00, 10000.00, 7250.00, 'partial', 3)
ON DUPLICATE KEY UPDATE invoice_number = VALUES(invoice_number);

-- =====================================================
-- INVOICE ITEMS
-- =====================================================

INSERT INTO invoice_items (invoice_id, description, quantity, unit_price, discount, amount) VALUES
(1, 'Annual Tuition Fee 2024', 1, 45000.00, 0, 45000.00),
(1, 'Registration Fee', 1, 2500.00, 0, 2500.00),
(1, 'Technology Fee', 1, 3500.00, 0, 3500.00),
(2, 'Annual Tuition Fee 2024', 1, 45000.00, 2250.00, 42750.00),
(2, 'Registration Fee', 1, 2500.00, 0, 2500.00),
(2, 'Technology Fee', 1, 3500.00, 300.00, 3200.00),
(2, 'Sports Fee', 1, 2000.00, 0, 2000.00),
(3, 'Annual Tuition Fee 2024', 1, 45000.00, 0, 45000.00),
(3, 'Registration Fee', 1, 2500.00, 0, 2500.00),
(3, 'Technology Fee', 1, 3500.00, 0, 3500.00),
(4, 'Annual Tuition Fee 2024', 1, 45000.00, 0, 45000.00),
(4, 'Technology Fee', 1, 3500.00, 0, 3500.00),
(4, 'Sports Fee', 1, 2000.00, 0, 2000.00),
(5, 'Annual Tuition Fee 2024', 1, 45000.00, 4500.00, 40500.00),
(5, 'Registration Fee', 1, 2500.00, 250.00, 2250.00),
(5, 'Technology Fee', 1, 3500.00, 350.00, 3150.00),
(6, 'Term 4 Tuition 2024', 1, 12000.00, 0, 12000.00),
(6, 'Sports Fee Term 4', 1, 3000.00, 0, 3000.00),
(7, 'Term 4 Tuition 2024', 1, 12000.00, 0, 12000.00),
(7, 'Sports Fee Term 4', 1, 3000.00, 0, 3000.00);

-- =====================================================
-- PAYMENTS
-- =====================================================

INSERT INTO payments (id, payment_number, school_id, invoice_id, student_id, parent_id, amount, payment_date, payment_method, reference, status, processed_by) VALUES
(1, 'PAY-2024-0001', 1, 1, 1, 1, 58650.00, '2024-01-25', 'eft', 'EFT-NDL-20240125', 'completed', 3),
(2, 'PAY-2024-0002', 1, 2, 2, 3, 55717.50, '2024-01-28', 'eft', 'EFT-DLA-20240128', 'completed', 3),
(3, 'PAY-2024-0003', 1, 3, 3, 4, 30000.00, '2024-02-10', 'eft', 'EFT-MTH-20240210', 'completed', 3),
(4, 'PAY-2024-0004', 1, 5, 5, 6, 52785.00, '2024-01-30', 'card', 'CARD-KHU-20240130', 'completed', 3),
(5, 'PAY-2024-0005', 1, 7, 7, 8, 10000.00, '2024-10-15', 'eft', 'EFT-NKO-20241015', 'completed', 3)
ON DUPLICATE KEY UPDATE payment_number = VALUES(payment_number);

-- =====================================================
-- ATTENDANCE (Last 5 days for sample students)
-- =====================================================

INSERT INTO attendance (student_id, school_id, class_id, date, status, check_in_time, marked_by) VALUES
(1, 1, 1, CURDATE() - INTERVAL 4 DAY, 'present', '07:45:00', 5),
(1, 1, 1, CURDATE() - INTERVAL 3 DAY, 'present', '07:50:00', 5),
(1, 1, 1, CURDATE() - INTERVAL 2 DAY, 'late', '08:15:00', 5),
(1, 1, 1, CURDATE() - INTERVAL 1 DAY, 'present', '07:48:00', 5),
(1, 1, 1, CURDATE(), 'present', '07:42:00', 5),
(2, 1, 1, CURDATE() - INTERVAL 4 DAY, 'present', '07:40:00', 5),
(2, 1, 1, CURDATE() - INTERVAL 3 DAY, 'absent', NULL, 5),
(2, 1, 1, CURDATE() - INTERVAL 2 DAY, 'present', '07:55:00', 5),
(2, 1, 1, CURDATE() - INTERVAL 1 DAY, 'present', '07:45:00', 5),
(2, 1, 1, CURDATE(), 'present', '07:38:00', 5),
(3, 1, 3, CURDATE() - INTERVAL 4 DAY, 'present', '07:50:00', 6),
(3, 1, 3, CURDATE() - INTERVAL 3 DAY, 'present', '07:48:00', 6),
(3, 1, 3, CURDATE() - INTERVAL 2 DAY, 'excused', NULL, 6),
(3, 1, 3, CURDATE() - INTERVAL 1 DAY, 'present', '07:52:00', 6),
(3, 1, 3, CURDATE(), 'present', '07:45:00', 6)
ON DUPLICATE KEY UPDATE status = VALUES(status);

-- =====================================================
-- GRADES (Sample grades for Term 4)
-- =====================================================

INSERT INTO grades (school_id, student_id, subject_id, class_id, marks_obtained, grade_letter, percentage, term, academic_year, graded_by) VALUES
(1, 1, 1, 1, 78.5, 'B', 78.5, 4, 2024, 5),
(1, 1, 2, 1, 82.0, 'A', 82.0, 4, 2024, 6),
(1, 1, 5, 1, 71.0, 'C', 71.0, 4, 2024, 9),
(1, 2, 1, 1, 85.0, 'A', 85.0, 4, 2024, 5),
(1, 2, 2, 1, 79.0, 'B', 79.0, 4, 2024, 6),
(1, 2, 5, 1, 88.5, 'A', 88.5, 4, 2024, 9),
(1, 3, 1, 3, 65.0, 'C', 65.0, 4, 2024, 5),
(1, 3, 2, 3, 72.0, 'B', 72.0, 4, 2024, 6),
(1, 4, 1, 3, 91.0, 'A', 91.0, 4, 2024, 5),
(1, 4, 2, 3, 87.0, 'A', 87.0, 4, 2024, 6),
(1, 5, 3, 4, 76.5, 'B', 76.5, 4, 2024, 7),
(1, 5, 4, 4, 82.0, 'A', 82.0, 4, 2024, 8),
(1, 5, 7, 4, 79.0, 'B', 79.0, 4, 2024, 9);

-- =====================================================
-- EVENTS
-- =====================================================

INSERT INTO events (school_id, title, description, event_type, start_date, end_date, start_time, location, is_all_day, is_public, status, created_by) VALUES
(1, 'Term 4 Exams Begin', 'Final examinations for all grades', 'academic', '2024-11-18', '2024-11-29', '08:00:00', 'All Classrooms', FALSE, TRUE, 'scheduled', 3),
(1, 'Parent-Teacher Meeting', 'Discuss student progress', 'meeting', '2024-11-08', '2024-11-08', '14:00:00', 'School Hall', FALSE, TRUE, 'scheduled', 3),
(1, 'Annual Sports Day', 'Athletics and team sports competition', 'sports', '2024-10-25', '2024-10-25', '08:00:00', 'Sports Field', TRUE, TRUE, 'scheduled', 3),
(1, 'Matric Farewell', 'Grade 12 graduation dinner', 'social', '2024-11-30', '2024-11-30', '18:00:00', 'Grand Hall Hotel', FALSE, TRUE, 'scheduled', 3),
(1, 'Prize Giving Ceremony', 'Annual awards ceremony', 'ceremony', '2024-12-05', '2024-12-05', '10:00:00', 'School Hall', FALSE, TRUE, 'scheduled', 3);

-- =====================================================
-- LIBRARY BOOKS
-- =====================================================

INSERT INTO library_books (school_id, isbn, title, author, publisher, publication_year, category, genre, total_copies, available_copies, status) VALUES
(1, '9780140449266', 'War and Peace', 'Leo Tolstoy', 'Penguin Classics', 2007, 'Literature', 'Classic', 5, 3, 'available'),
(1, '9780061120084', 'To Kill a Mockingbird', 'Harper Lee', 'Harper Perennial', 2006, 'Literature', 'Fiction', 8, 5, 'available'),
(1, '9780747532743', 'Harry Potter and the Philosopher''s Stone', 'J.K. Rowling', 'Bloomsbury', 1997, 'Fiction', 'Fantasy', 10, 2, 'low_stock'),
(1, '9780199535569', 'Pride and Prejudice', 'Jane Austen', 'Oxford University Press', 2008, 'Literature', 'Romance', 4, 4, 'available'),
(1, '9780486411095', 'Calculus Made Easy', 'Silvanus Thompson', 'Dover Publications', 1998, 'Mathematics', 'Textbook', 15, 12, 'available'),
(1, '9780321714756', 'Campbell Biology', 'Jane B. Reece', 'Pearson', 2013, 'Science', 'Textbook', 20, 18, 'available');

-- =====================================================
-- TRANSPORT ROUTES
-- =====================================================

INSERT INTO transport_routes (school_id, route_name, description, distance_km, monthly_fee, status) VALUES
(1, 'Sandton Route', 'Sandton City, Rivonia, Sunninghill', 15.5, 1500.00, 'active'),
(1, 'Rosebank Route', 'Rosebank, Dunkeld, Hyde Park', 12.0, 1300.00, 'active'),
(1, 'Fourways Route', 'Fourways, Lonehill, Douglasdale', 18.0, 1600.00, 'active');

-- =====================================================
-- TRANSPORT VEHICLES
-- =====================================================

INSERT INTO transport_vehicles (school_id, route_id, vehicle_number, vehicle_type, capacity, driver_name, driver_phone, status) VALUES
(1, 1, 'GP ABC 123', 'bus', 45, 'Samuel Mokwena', '+27 72 111 2222', 'active'),
(1, 2, 'GP XYZ 456', 'minibus', 22, 'Patrick Naidoo', '+27 72 333 4444', 'active'),
(1, 3, 'GP DEF 789', 'bus', 45, 'Thomas Mbeki', '+27 72 555 6666', 'active');

-- =====================================================
-- TASKS
-- =====================================================

INSERT INTO tasks (school_id, title, description, assigned_to, priority, status, due_date, created_by) VALUES
(1, 'Prepare Term 4 Report Cards', 'Generate and print report cards for all students', 3, 'high', 'in_progress', '2024-12-01', 3),
(1, 'Update Student Records', 'Verify and update contact information for all students', 15, 'medium', 'pending', '2024-11-15', 3),
(1, 'Organize Sports Day', 'Coordinate logistics for annual sports day event', 5, 'high', 'completed', '2024-10-20', 3),
(1, 'Library Inventory Check', 'Annual audit of library books and resources', 16, 'low', 'pending', '2024-11-30', 3),
(1, 'Collect Outstanding Fees', 'Follow up on overdue invoice payments', 4, 'high', 'in_progress', '2024-11-10', 3);

-- =====================================================
-- SUCCESS MESSAGE
-- =====================================================

SELECT 'Academixy Seed Data Loaded Successfully!' AS message,
       (SELECT COUNT(*) FROM users) AS total_users,
       (SELECT COUNT(*) FROM students) AS total_students,
       (SELECT COUNT(*) FROM teachers) AS total_teachers,
       (SELECT COUNT(*) FROM parents) AS total_parents,
       (SELECT COUNT(*) FROM invoices) AS total_invoices,
       (SELECT COUNT(*) FROM payments) AS total_payments;
