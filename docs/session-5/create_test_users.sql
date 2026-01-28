-- Create Test Users for Comprehensive Testing
-- Session 5 - January 20, 2026

USE sxndfomx_academixy;

-- Disable foreign key checks temporarily
SET FOREIGN_KEY_CHECKS=0;

-- Clear existing test users (optional - comment out if you want to preserve)
-- DELETE FROM users WHERE email LIKE '%@test.com' OR email LIKE 'admin@%' OR email LIKE 'developer@%';

-- Password hashes (all use 'Test@123' for consistency in testing)
-- Generated using: password_hash('Test@123', PASSWORD_ARGON2ID)

INSERT INTO users (email, password, first_name, last_name, user_code, phone, school_id, status, created_at)
VALUES 
  -- Developer account (for API testing)
  ('developer@academixy.com', '$argon2id$v=19$m=19456,t=2,p=1$dEpkVFVSMGFscFd3eE1iTA$bQK0kVHFSC8iIxnZVaHzVoK8a0XYnAR4v5iEiQA8s5I', 'Developer', 'Account', 'DEV001', '555-0001', 1, 'active', NOW()),
  
  -- Admin account
  ('admin@academixy.com', '$argon2id$v=19$m=19456,t=2,p=1$dEpkVFVSMGFscFd3eE1iTA$bQK0kVHFSC8iIxnZVaHzVoK8a0XYnAR4v5iEiQA8s5I', 'Admin', 'User', 'ADM001', '555-0002', 1, 'active', NOW()),
  
  -- Teacher account
  ('teacher@academixy.com', '$argon2id$v=19$m=19456,t=2,p=1$dEpkVFVSMGFscFd3eE1iTA$bQK0kVHFSC8iIxnZVaHzVoK8a0XYnAR4v5iEiQA8s5I', 'Teacher', 'User', 'TCH001', '555-0003', 1, 'active', NOW()),
  
  -- Student account
  ('student@academixy.com', '$argon2id$v=19$m=19456,t=2,p=1$dEpkVFVSMGFscFd3eE1iTA$bQK0kVHFSC8iIxnZVaHzVoK8a0XYnAR4v5iEiQA8s5I', 'Student', 'User', 'STU001', '555-0004', 1, 'active', NOW()),
  
  -- Parent account
  ('parent@academixy.com', '$argon2id$v=19$m=19456,t=2,p=1$dEpkVFVSMGFscFd3eE1iTA$bQK0kVHFSC8iIxnZVaHzVoK8a0XYnAR4v5iEiQA8s5I', 'Parent', 'User', 'PAR001', '555-0005', 1, 'active', NOW());

-- Get the inserted user IDs for role assignment
SET @dev_id = (SELECT id FROM users WHERE email = 'developer@academixy.com');
SET @admin_id = (SELECT id FROM users WHERE email = 'admin@academixy.com');
SET @teacher_id = (SELECT id FROM users WHERE email = 'teacher@academixy.com');
SET @student_id = (SELECT id FROM users WHERE email = 'student@academixy.com');
SET @parent_id = (SELECT id FROM users WHERE email = 'parent@academixy.com');

-- Get role IDs
SET @dev_role_id = (SELECT id FROM roles WHERE role_name = 'developer');
SET @admin_role_id = (SELECT id FROM roles WHERE role_name = 'admin');
SET @teacher_role_id = (SELECT id FROM roles WHERE role_name = 'teacher');
SET @student_role_id = (SELECT id FROM roles WHERE role_name = 'student');
SET @parent_role_id = (SELECT id FROM roles WHERE role_name = 'parent');

-- Assign roles (with user_role_code field)
INSERT INTO user_roles (user_id, role_id, user_role_code) VALUES 
  (@dev_id, @dev_role_id, HEX(RANDOM_BYTES(6))),
  (@admin_id, @admin_role_id, HEX(RANDOM_BYTES(6))),
  (@teacher_id, @teacher_role_id, HEX(RANDOM_BYTES(6))),
  (@student_id, @student_role_id, HEX(RANDOM_BYTES(6))),
  (@parent_id, @parent_role_id, HEX(RANDOM_BYTES(6)))
ON DUPLICATE KEY UPDATE user_role_code = VALUES(user_role_code);

-- Re-enable foreign key checks
SET FOREIGN_KEY_CHECKS=1;

-- Verify creation
SELECT 'Test Users Created:' AS Status;
SELECT u.email, r.role_name, u.status, u.created_at 
FROM users u
LEFT JOIN user_roles ur ON u.id = ur.user_id
LEFT JOIN roles r ON ur.role_id = r.id
WHERE u.email IN (
  'developer@academixy.com',
  'admin@academixy.com', 
  'teacher@academixy.com',
  'student@academixy.com',
  'parent@academixy.com'
)
ORDER BY u.created_at DESC;

-- Show password reminder
SELECT CONCAT('
=====================================
TEST USERS CREATED SUCCESSFULLY
=====================================

All test users use password: Test@123

Accounts:
- developer@academixy.com (developer)
- admin@academixy.com (admin)
- teacher@academixy.com (teacher)
- student@academixy.com (student)
- parent@academixy.com (parent)

Ready for comprehensive testing!
=====================================
') AS Instructions;
