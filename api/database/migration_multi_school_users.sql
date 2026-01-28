-- =====================================================
-- MIGRATION: Multi-School User Access
-- Allows users to be connected to multiple schools
-- =====================================================

-- 1. Create user_school_access table for many-to-many relationship
CREATE TABLE IF NOT EXISTS user_school_access (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    school_id INT NOT NULL,
    role_in_school ENUM('teacher', 'admin', 'support_staff', 'finance_officer', 'principal') DEFAULT 'teacher',
    is_primary BOOLEAN DEFAULT FALSE,
    access_level ENUM('view', 'edit', 'full') DEFAULT 'view',
    department VARCHAR(100),
    can_impersonate_users BOOLEAN DEFAULT FALSE,
    access_granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    access_expires_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_user_school (user_id, school_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    INDEX idx_user (user_id),
    INDEX idx_school (school_id),
    INDEX idx_primary (is_primary)
);

-- 2. Create school_groups table for organizational umbrellas
CREATE TABLE IF NOT EXISTS school_groups (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    code VARCHAR(50) UNIQUE,
    description TEXT,
    parent_organization_id INT,
    headquarters_school_id INT,
    contact_email VARCHAR(255),
    contact_phone VARCHAR(50),
    website VARCHAR(255),
    logo VARCHAR(255),
    subscription_tier ENUM('essential', 'prestige', 'legacy') DEFAULT 'essential',
    total_students INT DEFAULT 0,
    total_staff INT DEFAULT 0,
    status ENUM('active', 'inactive') DEFAULT 'active',
    settings JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (parent_organization_id) REFERENCES school_groups(id),
    FOREIGN KEY (headquarters_school_id) REFERENCES schools(id),
    INDEX idx_status (status)
);

-- 3. Link schools to school groups
CREATE TABLE IF NOT EXISTS school_group_members (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_group_id INT NOT NULL,
    school_id INT NOT NULL,
    school_position INT DEFAULT 0,
    is_headquarters BOOLEAN DEFAULT FALSE,
    joined_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_group_school (school_group_id, school_id),
    FOREIGN KEY (school_group_id) REFERENCES school_groups(id) ON DELETE CASCADE,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    INDEX idx_group (school_group_id),
    INDEX idx_school (school_id)
);

-- 4. Link users to school groups (for group-level administrators)
CREATE TABLE IF NOT EXISTS school_group_users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    school_group_id INT NOT NULL,
    group_role ENUM('group_admin', 'group_manager', 'finance_manager', 'report_viewer') NOT NULL,
    can_manage_schools BOOLEAN DEFAULT FALSE,
    can_manage_users BOOLEAN DEFAULT FALSE,
    can_view_financials BOOLEAN DEFAULT FALSE,
    access_granted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    access_expires_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_user_group (user_id, school_group_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (school_group_id) REFERENCES school_groups(id) ON DELETE CASCADE,
    INDEX idx_user (user_id),
    INDEX idx_group (school_group_id)
);

-- 5. school_group_id already added in migration_registration_schema.sql
-- (skipped to avoid duplicate column error)

-- =====================================================
-- EXAMPLE DATA: Multi-School Organization Structure
-- =====================================================

-- Create a school group (umbrella organization)
-- NOTE: Example data commented out - uncomment to use
-- INSERT INTO school_groups (name, code, description, contact_email, subscription_tier) VALUES
-- ('Metro Education Group', 'MEG001', 'Multi-campus education group in metropolitan area', 'admin@metroedu.com', 'legacy')
-- ON DUPLICATE KEY UPDATE name = name;

-- Get the group ID (assuming it's 1)
-- CREATE TEMPORARY TABLE temp_group AS SELECT id FROM school_groups WHERE code = 'MEG001';

-- Link multiple schools to the group
-- Assume we have schools with IDs 1, 2, 3
-- INSERT INTO school_group_members (school_group_id, school_id, is_headquarters) VALUES
-- (1, 1, TRUE),   -- Main school
-- (1, 2, FALSE),  -- Branch 1
-- (1, 3, FALSE);  -- Branch 2

-- Create user access to multiple schools
-- INSERT INTO user_school_access (user_id, school_id, role_in_school, is_primary, access_level) VALUES
-- (5, 1, 'principal', TRUE, 'full'),      -- User is principal of school 1
-- (5, 2, 'admin', FALSE, 'edit'),         -- User is admin of school 2
-- (5, 3, 'admin', FALSE, 'edit');         -- User is admin of school 3

-- Link user to school group
-- INSERT INTO school_group_users (user_id, school_group_id, group_role, can_manage_schools, can_manage_users) VALUES
-- (5, 1, 'group_admin', TRUE, TRUE);

-- =====================================================
-- HELPER VIEWS
-- =====================================================

-- View: User's accessible schools
CREATE OR REPLACE VIEW user_accessible_schools AS
SELECT 
    u.id as user_id,
    u.email,
    usa.school_id,
    s.name as school_name,
    usa.role_in_school,
    usa.is_primary,
    usa.access_level,
    sg.id as school_group_id,
    sg.name as school_group_name
FROM users u
JOIN user_school_access usa ON u.id = usa.user_id
JOIN schools s ON usa.school_id = s.id
LEFT JOIN school_group_members sgm ON s.id = sgm.school_id
LEFT JOIN school_groups sg ON sgm.school_group_id = sg.id
WHERE usa.access_expires_at IS NULL OR usa.access_expires_at > NOW();

-- View: School's users with their roles
CREATE OR REPLACE VIEW school_user_roles AS
SELECT 
    s.id as school_id,
    s.name as school_name,
    u.id as user_id,
    u.email,
    u.first_name,
    u.last_name,
    usa.role_in_school,
    usa.access_level,
    usa.is_primary
FROM schools s
JOIN user_school_access usa ON s.id = usa.school_id
JOIN users u ON usa.user_id = u.id
WHERE usa.access_expires_at IS NULL OR usa.access_expires_at > NOW();

-- View: School groups with member schools
CREATE OR REPLACE VIEW school_group_structure AS
SELECT 
    sg.id as group_id,
    sg.name as group_name,
    sg.code as group_code,
    COUNT(DISTINCT sgm.school_id) as member_schools,
    COUNT(DISTINCT sgu.user_id) as group_administrators,
    sg.subscription_tier,
    sg.status
FROM school_groups sg
LEFT JOIN school_group_members sgm ON sg.id = sgm.school_group_id
LEFT JOIN school_group_users sgu ON sg.id = sgu.school_group_id
GROUP BY sg.id;
