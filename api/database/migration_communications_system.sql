-- =====================================================
-- MIGRATION: Communications System
-- Includes: SMS/Email credits, campaigns, contacts, groups, files, onboarding
-- =====================================================

-- =====================================================
-- 1. CREDITS & WALLET SYSTEM
-- =====================================================

CREATE TABLE IF NOT EXISTS credit_packages (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    type ENUM('sms', 'email', 'both') NOT NULL,
    sms_credits INT DEFAULT 0,
    email_credits INT DEFAULT 0,
    amount_paid DECIMAL(10, 2),
    payment_reference VARCHAR(100),
    payment_method ENUM('payfast', 'paystack', 'bank_transfer') DEFAULT 'paystack',
    purchase_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    expiry_date DATE,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    INDEX idx_school (school_id),
    INDEX idx_date (purchase_date),
    INDEX idx_expiry (expiry_date)
);

CREATE TABLE IF NOT EXISTS credit_balance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL UNIQUE,
    sms_balance INT DEFAULT 0,
    email_balance INT DEFAULT 0,
    sms_used INT DEFAULT 0,
    email_used INT DEFAULT 0,
    total_spent DECIMAL(10, 2) DEFAULT 0,
    last_purchase_date TIMESTAMP,
    last_usage_date TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    INDEX idx_school (school_id)
);

CREATE TABLE IF NOT EXISTS credit_transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    transaction_type ENUM('purchase', 'usage', 'refund', 'adjustment') DEFAULT 'purchase',
    credits_type ENUM('sms', 'email') NOT NULL,
    credits_amount INT,
    cost DECIMAL(10, 2),
    reference_id INT,
    reference_type VARCHAR(50),
    description TEXT,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_date (created_at),
    INDEX idx_type (transaction_type)
);

-- =====================================================
-- 2. CONTACTS & GROUPS SYSTEM
-- =====================================================

CREATE TABLE IF NOT EXISTS contact_groups (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    group_type ENUM('grade', 'class', 'department', 'custom', 'parent', 'staff', 'student') DEFAULT 'custom',
    icon VARCHAR(50),
    color VARCHAR(10),
    member_count INT DEFAULT 0,
    created_by INT NOT NULL,
    is_system_group BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
    UNIQUE KEY unique_group (school_id, name, group_type),
    INDEX idx_school (school_id),
    INDEX idx_type (group_type)
);

CREATE TABLE IF NOT EXISTS contacts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    user_id INT,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100),
    email VARCHAR(255),
    phone VARCHAR(20),
    contact_type ENUM('parent', 'student', 'staff', 'external') DEFAULT 'parent',
    relationship VARCHAR(50),
    notes TEXT,
    is_opted_out BOOLEAN DEFAULT FALSE,
    opted_out_at TIMESTAMP NULL,
    opted_out_reason TEXT,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_email (email),
    INDEX idx_phone (phone),
    INDEX idx_type (contact_type),
    INDEX idx_opted_out (is_opted_out)
);

CREATE TABLE IF NOT EXISTS contact_group_members (
    id INT AUTO_INCREMENT PRIMARY KEY,
    group_id INT NOT NULL,
    contact_id INT NOT NULL,
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_member (group_id, contact_id),
    FOREIGN KEY (group_id) REFERENCES contact_groups(id) ON DELETE CASCADE,
    FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE CASCADE,
    INDEX idx_group (group_id),
    INDEX idx_contact (contact_id)
);

CREATE TABLE IF NOT EXISTS contact_import_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    filename VARCHAR(255),
    total_records INT,
    imported_count INT,
    skipped_count INT,
    error_count INT,
    errors JSON,
    imported_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (imported_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_date (created_at)
);

-- =====================================================
-- 3. EMAIL TEMPLATES (created first for FK dependency)
-- =====================================================

CREATE TABLE IF NOT EXISTS email_templates (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    name VARCHAR(255) NOT NULL,
    subject VARCHAR(500),
    body LONGTEXT,
    is_html BOOLEAN DEFAULT TRUE,
    is_system_template BOOLEAN DEFAULT FALSE,
    category VARCHAR(100),
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE KEY unique_template (school_id, name),
    INDEX idx_school (school_id)
);

-- =====================================================
-- 4. SMS & EMAIL CAMPAIGNS
-- =====================================================

CREATE TABLE IF NOT EXISTS campaigns (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    campaign_type ENUM('sms', 'email', 'both') NOT NULL,
    name VARCHAR(255) NOT NULL,
    subject VARCHAR(500),
    message LONGTEXT NOT NULL,
    template_id INT,
    template_data JSON,
    sender_name VARCHAR(100),
    sender_email VARCHAR(255),
    sender_phone VARCHAR(20),
    status ENUM('draft', 'scheduled', 'sending', 'sent', 'failed', 'paused') DEFAULT 'draft',
    scheduled_at TIMESTAMP NULL,
    sent_at TIMESTAMP NULL,
    completed_at TIMESTAMP NULL,
    recipient_count INT DEFAULT 0,
    sent_count INT DEFAULT 0,
    failed_count INT DEFAULT 0,
    opened_count INT DEFAULT 0,
    clicked_count INT DEFAULT 0,
    sms_credits_used INT DEFAULT 0,
    email_credits_used INT DEFAULT 0,
    cost_total DECIMAL(10, 2) DEFAULT 0,
    created_by INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (template_id) REFERENCES email_templates(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_school (school_id),
    INDEX idx_status (status),
    INDEX idx_date (created_at),
    INDEX idx_scheduled (scheduled_at)
);

CREATE TABLE IF NOT EXISTS campaign_recipients (
    id INT AUTO_INCREMENT PRIMARY KEY,
    campaign_id INT NOT NULL,
    contact_id INT,
    phone_number VARCHAR(20),
    email_address VARCHAR(255),
    status ENUM('pending', 'sent', 'failed', 'bounced', 'opened', 'clicked') DEFAULT 'pending',
    attempts INT DEFAULT 0,
    last_attempt TIMESTAMP NULL,
    sent_at TIMESTAMP NULL,
    opened_at TIMESTAMP NULL,
    clicked_at TIMESTAMP NULL,
    error_message TEXT,
    delivery_reference VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
    FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL,
    INDEX idx_campaign (campaign_id),
    INDEX idx_status (status),
    INDEX idx_date (created_at)
);

CREATE TABLE IF NOT EXISTS campaign_groups (
    id INT AUTO_INCREMENT PRIMARY KEY,
    campaign_id INT NOT NULL,
    group_id INT NOT NULL,
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_campaign_group (campaign_id, group_id),
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
    FOREIGN KEY (group_id) REFERENCES contact_groups(id) ON DELETE CASCADE
);

-- =====================================================
-- 5. HIERARCHICAL FILE MANAGEMENT SYSTEM
-- =====================================================

-- Main upload tracking table with hierarchical paths
CREATE TABLE IF NOT EXISTS uploaded_files (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    school_group_id INT,
    user_id INT NOT NULL,
    entity_type ENUM('student', 'teacher', 'parent', 'staff', 'admin', 'class', 'assignment', 'exam', 'school') DEFAULT 'student',
    entity_id INT,
    file_category ENUM('profile', 'assignment', 'exam', 'report', 'portfolio', 'resource', 'submission', 'document', 'school_document') DEFAULT 'document',
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    relative_path VARCHAR(500),
    file_size BIGINT,
    mime_type VARCHAR(100),
    file_hash VARCHAR(64),
    access_level ENUM('private', 'school', 'class', 'group', 'public') DEFAULT 'private',
    is_active BOOLEAN DEFAULT TRUE,
    uploaded_by INT NOT NULL,
    verified_by INT,
    verified_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    deleted_at TIMESTAMP NULL,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_user (user_id),
    INDEX idx_entity (entity_type, entity_id),
    INDEX idx_category (file_category),
    INDEX idx_access (access_level),
    INDEX idx_date (created_at),
    INDEX idx_path (relative_path)
);

-- School group mapping (for package management)
CREATE TABLE IF NOT EXISTS school_group_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL UNIQUE,
    school_group_id INT,
    group_name VARCHAR(255),
    is_multi_school_enabled BOOLEAN DEFAULT FALSE,
    upload_base_path VARCHAR(500),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    INDEX idx_school (school_id)
);

-- User-entity relationship for tracking permissions
CREATE TABLE IF NOT EXISTS user_entity_uploads (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    entity_type ENUM('student', 'teacher', 'parent', 'staff', 'class', 'assignment') NOT NULL,
    entity_id INT NOT NULL,
    can_upload BOOLEAN DEFAULT FALSE,
    can_download BOOLEAN DEFAULT FALSE,
    can_delete_own BOOLEAN DEFAULT FALSE,
    upload_limit_mb INT DEFAULT 50,
    total_uploaded_mb INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY unique_relation (user_id, entity_type, entity_id),
    INDEX idx_user (user_id),
    INDEX idx_entity (entity_type, entity_id)
);

-- File access history and audit trail
CREATE TABLE IF NOT EXISTS file_access_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    file_id INT NOT NULL,
    user_id INT NOT NULL,
    school_id INT NOT NULL,
    action ENUM('uploaded', 'downloaded', 'viewed', 'deleted', 'verified', 'shared') DEFAULT 'viewed',
    ip_address VARCHAR(45),
    user_agent VARCHAR(500),
    accessed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (file_id) REFERENCES uploaded_files(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    INDEX idx_file (file_id),
    INDEX idx_user (user_id),
    INDEX idx_date (accessed_at)
);

-- Shared folders (e.g., class resources, assignment submissions)
CREATE TABLE IF NOT EXISTS shared_folders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    folder_type ENUM('class', 'assignment', 'exam', 'resource', 'shared_project') DEFAULT 'class',
    entity_id INT NOT NULL,
    folder_path VARCHAR(500),
    description TEXT,
    created_by INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_school (school_id),
    INDEX idx_entity (folder_type, entity_id)
);

-- Backward compatibility tables
CREATE TABLE IF NOT EXISTS school_files (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    file_type ENUM('logo', 'document', 'library_resource', 'profile_image') DEFAULT 'document',
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_size BIGINT,
    mime_type VARCHAR(100),
    purpose VARCHAR(255),
    is_active BOOLEAN DEFAULT TRUE,
    uploaded_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (uploaded_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_type (file_type)
);

CREATE TABLE IF NOT EXISTS user_files (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    school_id INT NOT NULL,
    file_type ENUM('profile_image', 'document', 'resource') DEFAULT 'profile_image',
    file_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_size BIGINT,
    mime_type VARCHAR(100),
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    INDEX idx_user (user_id),
    INDEX idx_school (school_id)
);

CREATE TABLE IF NOT EXISTS required_documents (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    document_name VARCHAR(255) NOT NULL,
    description TEXT,
    is_required BOOLEAN DEFAULT TRUE,
    document_order INT DEFAULT 0,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id)
);

CREATE TABLE IF NOT EXISTS user_document_uploads (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    school_id INT NOT NULL,
    document_id INT NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_size BIGINT,
    mime_type VARCHAR(100),
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    verified_at TIMESTAMP NULL,
    verified_by INT,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (document_id) REFERENCES required_documents(id) ON DELETE CASCADE,
    FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_user (user_id),
    INDEX idx_school (school_id)
);

-- =====================================================
-- 5. LIBRARY MANAGEMENT SYSTEM
-- =====================================================

CREATE TABLE IF NOT EXISTS library_sections (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    icon VARCHAR(50),
    section_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE KEY unique_section (school_id, name),
    INDEX idx_school (school_id)
);

CREATE TABLE IF NOT EXISTS library_books (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    section_id INT,
    title VARCHAR(255) NOT NULL,
    author VARCHAR(255),
    isbn VARCHAR(50),
    publisher VARCHAR(255),
    publication_year INT,
    edition VARCHAR(50),
    description LONGTEXT,
    quantity INT DEFAULT 1,
    location VARCHAR(255),
    call_number VARCHAR(100),
    added_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (section_id) REFERENCES library_sections(id) ON DELETE SET NULL,
    FOREIGN KEY (added_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_section (section_id)
);

CREATE TABLE IF NOT EXISTS library_resources (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    section_id INT,
    resource_type ENUM('pdf', 'image', 'link', 'video') DEFAULT 'pdf',
    title VARCHAR(255) NOT NULL,
    description LONGTEXT,
    file_path VARCHAR(500),
    file_size BIGINT,
    mime_type VARCHAR(100),
    resource_url VARCHAR(500),
    access_level ENUM('all', 'authenticated', 'grade_specific', 'class_specific') DEFAULT 'authenticated',
    accessible_to JSON,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (section_id) REFERENCES library_sections(id) ON DELETE SET NULL,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_section (section_id),
    INDEX idx_access (access_level)
);

CREATE TABLE IF NOT EXISTS resource_access_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    resource_id INT NOT NULL,
    user_id INT NOT NULL,
    school_id INT NOT NULL,
    action ENUM('view', 'download') DEFAULT 'view',
    accessed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (resource_id) REFERENCES library_resources(id) ON DELETE CASCADE,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    INDEX idx_resource (resource_id),
    INDEX idx_user (user_id),
    INDEX idx_date (accessed_at)
);

-- =====================================================
-- 6. PROFILE SETUP & ONBOARDING
-- =====================================================

CREATE TABLE IF NOT EXISTS profile_setup_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    item_name VARCHAR(255) NOT NULL,
    description TEXT,
    item_order INT DEFAULT 0,
    is_required BOOLEAN DEFAULT TRUE,
    is_active BOOLEAN DEFAULT TRUE,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id)
);

CREATE TABLE IF NOT EXISTS user_profile_progress (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    school_id INT NOT NULL,
    profile_item_id INT,
    is_completed BOOLEAN DEFAULT FALSE,
    completed_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (profile_item_id) REFERENCES profile_setup_items(id) ON DELETE SET NULL,
    UNIQUE KEY unique_progress (user_id, school_id, profile_item_id),
    INDEX idx_user (user_id),
    INDEX idx_school (school_id)
);

-- =====================================================
-- 7. TUTORIAL & ONBOARDING SYSTEM
-- =====================================================

CREATE TABLE IF NOT EXISTS onboarding_tutorials (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    tutorial_type ENUM('first_login', 'feature_walkthrough', 'quick_start') DEFAULT 'first_login',
    title VARCHAR(255) NOT NULL,
    description LONGTEXT,
    is_active BOOLEAN DEFAULT TRUE,
    display_order INT DEFAULT 0,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_type (tutorial_type)
);

CREATE TABLE IF NOT EXISTS tutorial_steps (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tutorial_id INT NOT NULL,
    step_number INT NOT NULL,
    title VARCHAR(255),
    description LONGTEXT,
    target_element VARCHAR(255),
    action_type VARCHAR(50),
    image_url VARCHAR(500),
    step_order INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (tutorial_id) REFERENCES onboarding_tutorials(id) ON DELETE CASCADE,
    INDEX idx_tutorial (tutorial_id),
    INDEX idx_step (step_number)
);

CREATE TABLE IF NOT EXISTS user_tutorial_progress (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    school_id INT NOT NULL,
    tutorial_id INT NOT NULL,
    current_step INT DEFAULT 1,
    is_completed BOOLEAN DEFAULT FALSE,
    completed_at TIMESTAMP NULL,
    skipped_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (tutorial_id) REFERENCES onboarding_tutorials(id) ON DELETE CASCADE,
    UNIQUE KEY unique_progress (user_id, tutorial_id),
    INDEX idx_user (user_id),
    INDEX idx_school (school_id)
);

CREATE TABLE IF NOT EXISTS hint_boxes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    page_name VARCHAR(255) NOT NULL,
    hint_title VARCHAR(255),
    hint_content LONGTEXT,
    target_element VARCHAR(255),
    hint_type ENUM('info', 'warning', 'success', 'tip') DEFAULT 'info',
    display_count INT DEFAULT 3,
    is_active BOOLEAN DEFAULT TRUE,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_page (page_name)
);

CREATE TABLE IF NOT EXISTS user_hint_interactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    hint_id INT NOT NULL,
    action ENUM('viewed', 'dismissed', 'helpful') DEFAULT 'viewed',
    interaction_count INT DEFAULT 1,
    interacted_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (hint_id) REFERENCES hint_boxes(id) ON DELETE CASCADE,
    UNIQUE KEY unique_interaction (user_id, hint_id),
    INDEX idx_user (user_id),
    INDEX idx_hint (hint_id)
);

-- =====================================================
-- 8. HELPFUL VIEWS
-- =====================================================

CREATE OR REPLACE VIEW school_communication_stats AS
SELECT 
    s.id as school_id,
    s.name as school_name,
    cb.sms_balance,
    cb.email_balance,
    cb.sms_used,
    cb.email_used,
    cb.total_spent,
    COUNT(DISTINCT c.id) as total_contacts,
    COUNT(DISTINCT cg.id) as total_groups,
    (SELECT COUNT(*) FROM campaigns WHERE school_id = s.id AND status IN ('sent', 'completed')) as campaigns_sent,
    (SELECT COUNT(*) FROM campaigns WHERE school_id = s.id AND status = 'draft') as campaigns_draft
FROM schools s
LEFT JOIN credit_balance cb ON s.id = cb.school_id
LEFT JOIN contacts c ON s.id = c.school_id
LEFT JOIN contact_groups cg ON s.id = cg.school_id
GROUP BY s.id;

CREATE OR REPLACE VIEW campaign_performance AS
SELECT 
    id,
    school_id,
    name,
    campaign_type,
    status,
    recipient_count,
    sent_count,
    failed_count,
    opened_count,
    clicked_count,
    ROUND((sent_count / recipient_count * 100), 2) as send_rate,
    ROUND((opened_count / NULLIF(sent_count, 0) * 100), 2) as open_rate,
    ROUND((clicked_count / NULLIF(sent_count, 0) * 100), 2) as click_rate,
    cost_total,
    created_at,
    sent_at
FROM campaigns;

CREATE OR REPLACE VIEW user_profile_completion AS
SELECT 
    u.id as user_id,
    u.email,
    upp.school_id,
    s.name as school_name,
    COUNT(DISTINCT psi.id) as total_items,
    SUM(CASE WHEN upp.is_completed = TRUE THEN 1 ELSE 0 END) as completed_items,
    ROUND((SUM(CASE WHEN upp.is_completed = TRUE THEN 1 ELSE 0 END) / COUNT(DISTINCT psi.id) * 100), 2) as completion_percentage
FROM users u
JOIN user_profile_progress upp ON u.id = upp.user_id
JOIN schools s ON upp.school_id = s.id
LEFT JOIN profile_setup_items psi ON upp.school_id = psi.school_id AND psi.is_required = TRUE
GROUP BY u.id, upp.school_id;
