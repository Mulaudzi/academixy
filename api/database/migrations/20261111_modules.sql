-- Additive canonical module tables. No seed data, routines, drops or legacy ALTER statements.

-- Canonical declaration derived from migration_additional_columns.sql: documents
CREATE TABLE documents (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    entity_type ENUM('student', 'teacher', 'parent', 'staff', 'school', 'invoice', 'other') NOT NULL,
    entity_id INT NOT NULL,
    document_type VARCHAR(100) NOT NULL,
    original_name VARCHAR(255) NOT NULL,
    file_path VARCHAR(500) NOT NULL,
    file_size INT,
    mime_type VARCHAR(100),
    uploaded_by INT,
    is_verified BOOLEAN DEFAULT FALSE,
    verified_by INT NULL,
    verified_at TIMESTAMP NULL,
    expiry_date DATE NULL,
    notes TEXT,
    status ENUM('active', 'archived', 'deleted') DEFAULT 'active',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id),
    FOREIGN KEY (uploaded_by) REFERENCES users(id),
    FOREIGN KEY (verified_by) REFERENCES users(id),
    INDEX idx_entity (entity_type, entity_id),
    INDEX idx_type (document_type)
);

-- Canonical declaration derived from migration_additional_columns.sql: notifications
CREATE TABLE notifications (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    user_id INT NOT NULL,
    type VARCHAR(50) NOT NULL,
    title VARCHAR(255) NOT NULL,
    message TEXT,
    data JSON,
    read_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    INDEX idx_user_read (user_id, read_at)
);

-- Canonical declaration derived from migration_additional_columns.sql: terms
CREATE TABLE terms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    term_number INT NOT NULL,
    academic_year YEAR NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    is_current BOOLEAN DEFAULT FALSE,
    status ENUM('upcoming', 'active', 'completed') DEFAULT 'upcoming',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id),
    UNIQUE KEY unique_term (school_id, term_number, academic_year)
);

-- Canonical declaration derived from migration_additional_columns.sql: rooms
CREATE TABLE rooms (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    building VARCHAR(100),
    floor VARCHAR(20),
    room_type ENUM('classroom', 'lab', 'hall', 'office', 'library', 'sports', 'other') DEFAULT 'classroom',
    capacity INT DEFAULT 40,
    facilities JSON,
    is_available BOOLEAN DEFAULT TRUE,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id)
);

-- Canonical declaration derived from migration_additional_columns.sql: custom_field_definitions
CREATE TABLE custom_field_definitions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    entity_type ENUM('student', 'teacher', 'parent', 'staff', 'class', 'invoice') NOT NULL,
    field_name VARCHAR(100) NOT NULL,
    field_label VARCHAR(255) NOT NULL,
    field_type ENUM('text', 'number', 'date', 'boolean', 'select', 'multiselect', 'file') NOT NULL,
    field_options JSON,
    is_required BOOLEAN DEFAULT FALSE,
    display_order INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id),
    UNIQUE KEY unique_field (school_id, entity_type, field_name)
);

-- Canonical declaration derived from migration_communications_system.sql: credit_packages
CREATE TABLE credit_packages (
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

-- Canonical declaration derived from migration_communications_system.sql: credit_balance
CREATE TABLE credit_balance (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL UNIQUE,
    sms_balance INT DEFAULT 0,
    email_balance INT DEFAULT 0,
    sms_used INT DEFAULT 0,
    email_used INT DEFAULT 0,
    total_spent DECIMAL(10, 2) DEFAULT 0,
    last_purchase_date TIMESTAMP NULL DEFAULT NULL,
    last_usage_date TIMESTAMP NULL DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    INDEX idx_school (school_id)
);

-- Canonical declaration derived from migration_communications_system.sql: credit_transactions
CREATE TABLE credit_transactions (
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

-- Canonical declaration derived from migration_communications_system.sql: contact_groups
CREATE TABLE contact_groups (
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

-- Canonical declaration derived from migration_communications_system.sql: contacts
CREATE TABLE contacts (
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

-- Canonical declaration derived from migration_communications_system.sql: contact_group_members
CREATE TABLE contact_group_members (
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

-- Canonical declaration derived from migration_communications_system.sql: contact_import_logs
CREATE TABLE contact_import_logs (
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

-- Canonical declaration derived from migration_communications_system.sql: email_templates
CREATE TABLE email_templates (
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

-- Canonical declaration derived from migration_communications_system.sql: campaigns
CREATE TABLE campaigns (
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

-- Canonical declaration derived from migration_communications_system.sql: campaign_recipients
CREATE TABLE campaign_recipients (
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

-- Canonical declaration derived from migration_communications_system.sql: campaign_groups
CREATE TABLE campaign_groups (
    id INT AUTO_INCREMENT PRIMARY KEY,
    campaign_id INT NOT NULL,
    group_id INT NOT NULL,
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_campaign_group (campaign_id, group_id),
    FOREIGN KEY (campaign_id) REFERENCES campaigns(id) ON DELETE CASCADE,
    FOREIGN KEY (group_id) REFERENCES contact_groups(id) ON DELETE CASCADE
);

-- Canonical declaration derived from migration_communications_system.sql: school_group_settings
CREATE TABLE school_group_settings (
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

-- Canonical declaration derived from migration_communications_system.sql: user_entity_uploads
CREATE TABLE user_entity_uploads (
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

-- Canonical declaration derived from migration_communications_system.sql: file_access_logs
CREATE TABLE file_access_logs (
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

-- Canonical declaration derived from migration_communications_system.sql: shared_folders
CREATE TABLE shared_folders (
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

-- Canonical declaration derived from migration_communications_system.sql: school_files
CREATE TABLE school_files (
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

-- Canonical declaration derived from migration_communications_system.sql: user_files
CREATE TABLE user_files (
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

-- Canonical declaration derived from migration_communications_system.sql: required_documents
CREATE TABLE required_documents (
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

-- Canonical declaration derived from migration_communications_system.sql: user_document_uploads
CREATE TABLE user_document_uploads (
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

-- Canonical declaration derived from migration_communications_system.sql: library_sections
CREATE TABLE library_sections (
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

-- Canonical declaration derived from migration_communications_system.sql: library_resources
CREATE TABLE library_resources (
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

-- Canonical declaration derived from migration_communications_system.sql: resource_access_logs
CREATE TABLE resource_access_logs (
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

-- Canonical declaration derived from migration_communications_system.sql: profile_setup_items
CREATE TABLE profile_setup_items (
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

-- Canonical declaration derived from migration_communications_system.sql: user_profile_progress
CREATE TABLE user_profile_progress (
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

-- Canonical declaration derived from migration_communications_system.sql: onboarding_tutorials
CREATE TABLE onboarding_tutorials (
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

-- Canonical declaration derived from migration_communications_system.sql: tutorial_steps
CREATE TABLE tutorial_steps (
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

-- Canonical declaration derived from migration_communications_system.sql: user_tutorial_progress
CREATE TABLE user_tutorial_progress (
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

-- Canonical declaration derived from migration_communications_system.sql: hint_boxes
CREATE TABLE hint_boxes (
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

-- Canonical declaration derived from migration_communications_system.sql: user_hint_interactions
CREATE TABLE user_hint_interactions (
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

-- Canonical declaration derived from migration_payroll_tables.sql: payroll_periods
CREATE TABLE payroll_periods (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    pay_date DATE NOT NULL,
    status ENUM('draft', 'processing', 'completed', 'cancelled') DEFAULT 'draft',
    total_employees INT DEFAULT 0,
    total_gross DECIMAL(12, 2) DEFAULT 0,
    total_net DECIMAL(12, 2) DEFAULT 0,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id),
    INDEX idx_school_id (school_id),
    INDEX idx_status (status),
    INDEX idx_end_date (end_date),
    UNIQUE KEY unique_period (school_id, name, start_date)
);

-- Canonical declaration derived from migration_payroll_tables.sql: payroll_records
CREATE TABLE payroll_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    payroll_code VARCHAR(13) NULL UNIQUE,
    school_id INT NOT NULL,
    period_id INT,
    employee_id INT NOT NULL,
    employee_type ENUM('teacher', 'staff', 'admin') DEFAULT 'staff',
    gross_pay DECIMAL(12, 2) NOT NULL,
    allowances DECIMAL(12, 2) DEFAULT 0,
    deductions DECIMAL(12, 2) DEFAULT 0,
    net_pay DECIMAL(12, 2) NOT NULL,
    pay_date DATE,
    status ENUM('pending', 'processing', 'paid', 'failed') DEFAULT 'pending',
    payment_method VARCHAR(50),
    bank_name VARCHAR(100),
    account_number VARCHAR(50),
    reference_number VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (period_id) REFERENCES payroll_periods(id) ON DELETE SET NULL,
    FOREIGN KEY (employee_id) REFERENCES users(id),
    INDEX idx_school_id (school_id),
    INDEX idx_period_id (period_id),
    INDEX idx_employee_id (employee_id),
    INDEX idx_status (status),
    INDEX idx_pay_date (pay_date)
);

-- Canonical declaration derived from migration_payroll_tables.sql: request_logs
CREATE TABLE request_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    method VARCHAR(10),
    endpoint VARCHAR(255),
    status_code INT,
    client_ip VARCHAR(45),
    user_id INT,
    response_time_ms DECIMAL(10, 2),
    details JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_created_at (created_at),
    INDEX idx_status_code (status_code),
    INDEX idx_user_id (user_id),
    INDEX idx_endpoint (endpoint)
);

-- Canonical declaration derived from migration_registration_schema.sql: payment_records
CREATE TABLE payment_records (
  id INT AUTO_INCREMENT PRIMARY KEY,
  school_id INT NOT NULL,
  user_id INT,
  amount DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(3) DEFAULT 'ZAR',
  payment_method VARCHAR(50),
  payment_reference VARCHAR(100) UNIQUE,
  transaction_id VARCHAR(100),
  status ENUM('pending', 'completed', 'failed', 'refunded') DEFAULT 'pending',
  description TEXT,
  invoice_number VARCHAR(50),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  INDEX idx_school (school_id),
  INDEX idx_status (status),
  INDEX idx_payment_ref (payment_reference),
  INDEX idx_created (created_at)
);

-- Canonical declaration derived from migration_transportation_system.sql: vehicle_maintenance_logs
CREATE TABLE vehicle_maintenance_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    vehicle_id INT NOT NULL,
    maintenance_type ENUM('service', 'repair', 'inspection', 'cleaning', 'safety_check') DEFAULT 'service',
    description TEXT,
    cost DECIMAL(10, 2),
    maintenance_date DATE NOT NULL,
    next_maintenance_date DATE,
    performed_by VARCHAR(255),
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (vehicle_id) REFERENCES transport_vehicles(id) ON DELETE CASCADE,
    INDEX idx_vehicle (vehicle_id),
    INDEX idx_date (maintenance_date)
);

-- Canonical declaration derived from migration_transportation_system.sql: driver_documents
CREATE TABLE driver_documents (
    id INT AUTO_INCREMENT PRIMARY KEY,
    driver_id INT NOT NULL,
    document_type ENUM('license', 'insurance', 'background_check', 'medical_certificate', 'training_certificate', 'emergency_card', 'id_document', 'passport') NOT NULL,
    document_name VARCHAR(255),
    file_path VARCHAR(500),
    file_size BIGINT,
    mime_type VARCHAR(100),
    issue_date DATE,
    expiry_date DATE,
    verification_status ENUM('pending', 'approved', 'rejected', 'expired') DEFAULT 'pending',
    verified_by INT,
    verified_at TIMESTAMP NULL,
    verification_notes TEXT,
    is_active BOOLEAN DEFAULT TRUE,
    uploaded_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
    FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_driver (driver_id),
    INDEX idx_type (document_type),
    INDEX idx_expiry (expiry_date),
    INDEX idx_verification (verification_status)
);

-- Canonical declaration derived from migration_transportation_system.sql: driver_medical_checks
CREATE TABLE driver_medical_checks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    driver_id INT NOT NULL,
    check_date DATE NOT NULL,
    next_check_due DATE,
    overall_status ENUM('fit', 'fit_with_restrictions', 'unfit', 'pending') DEFAULT 'pending',
    vision_test_status ENUM('pass', 'fail') DEFAULT 'pass',
    hearing_test_status ENUM('pass', 'fail') DEFAULT 'pass',
    medical_notes TEXT,
    conducted_by VARCHAR(255),
    doctor_signature_path VARCHAR(500),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
    INDEX idx_driver (driver_id),
    INDEX idx_date (check_date)
);

-- Canonical declaration derived from migration_transportation_system.sql: driver_training_records
CREATE TABLE driver_training_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
    driver_id INT NOT NULL,
    training_type ENUM('defensive_driving', 'child_safety', 'emergency_response', 'customer_service', 'mechanical', 'route_optimization') DEFAULT 'defensive_driving',
    training_name VARCHAR(255),
    training_date DATE NOT NULL,
    expiry_date DATE,
    certification_number VARCHAR(100),
    conducted_by VARCHAR(255),
    certificate_file_path VARCHAR(500),
    is_valid BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
    INDEX idx_driver (driver_id),
    INDEX idx_type (training_type),
    INDEX idx_date (training_date)
);

-- Canonical declaration derived from migration_transportation_system.sql: pickup_locations
CREATE TABLE pickup_locations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    location_name VARCHAR(255) NOT NULL,
    address VARCHAR(500),
    city VARCHAR(100),
    area_code VARCHAR(20),
    latitude DECIMAL(10, 8),
    longitude DECIMAL(11, 8),
    location_type ENUM('school', 'residential', 'commercial', 'community_center', 'other') DEFAULT 'residential',
    description TEXT,
    contact_person_name VARCHAR(255),
    contact_person_phone VARCHAR(20),
    is_primary_school BOOLEAN DEFAULT FALSE,
    max_students INT DEFAULT 0,
    current_students INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_location (latitude, longitude),
    INDEX idx_type (location_type),
    INDEX idx_active (is_active)
);

-- Canonical declaration derived from migration_transportation_system.sql: route_waypoints
CREATE TABLE route_waypoints (
    id INT AUTO_INCREMENT PRIMARY KEY,
    route_id INT NOT NULL,
    waypoint_order INT NOT NULL,
    location_id INT NOT NULL,
    arrival_time TIME,
    departure_time TIME,
    is_pickup BOOLEAN DEFAULT TRUE,
    is_dropoff BOOLEAN DEFAULT FALSE,
    expected_students_count INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY unique_route_order (route_id, waypoint_order),
    FOREIGN KEY (route_id) REFERENCES transport_routes(id) ON DELETE CASCADE,
    FOREIGN KEY (location_id) REFERENCES pickup_locations(id) ON DELETE RESTRICT,
    INDEX idx_route (route_id),
    INDEX idx_order (waypoint_order)
);

-- Canonical declaration derived from migration_transportation_system.sql: transport_schedules
CREATE TABLE transport_schedules (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    route_id INT NOT NULL,
    driver_id INT,
    vehicle_id INT,
    schedule_date DATE NOT NULL,
    day_of_week ENUM('monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'),
    is_recurring BOOLEAN DEFAULT TRUE,
    start_date DATE,
    end_date DATE,
    start_time TIME,
    end_time TIME,
    status ENUM('scheduled', 'in_progress', 'completed', 'cancelled', 'delayed') DEFAULT 'scheduled',
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (route_id) REFERENCES transport_routes(id) ON DELETE RESTRICT,
    FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE SET NULL,
    FOREIGN KEY (vehicle_id) REFERENCES transport_vehicles(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_route (route_id),
    INDEX idx_driver (driver_id),
    INDEX idx_date (schedule_date),
    INDEX idx_status (status)
);

-- Canonical declaration derived from migration_transportation_system.sql: pickup_dropoff_logs
CREATE TABLE pickup_dropoff_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    schedule_id INT NOT NULL,
    driver_id INT NOT NULL,
    student_id INT NOT NULL,
    vehicle_id INT,
    event_type ENUM('arrived_location', 'student_ready', 'student_picked_up', 'student_dropped_off', 'student_absent', 'no_show') DEFAULT 'student_picked_up',
    pickup_location_id INT,
    dropoff_location_id INT,
    event_timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    gps_latitude DECIMAL(10, 8),
    gps_longitude DECIMAL(11, 8),
    gps_accuracy DECIMAL(10, 2),
    photo_proof_path VARCHAR(500),
    notes TEXT,
    verified_by INT,
    verified_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (schedule_id) REFERENCES transport_schedules(id) ON DELETE CASCADE,
    FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (vehicle_id) REFERENCES transport_vehicles(id) ON DELETE SET NULL,
    FOREIGN KEY (pickup_location_id) REFERENCES pickup_locations(id) ON DELETE SET NULL,
    FOREIGN KEY (dropoff_location_id) REFERENCES pickup_locations(id) ON DELETE SET NULL,
    FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_schedule (schedule_id),
    INDEX idx_driver (driver_id),
    INDEX idx_student (student_id),
    INDEX idx_event_type (event_type),
    INDEX idx_timestamp (event_timestamp)
);

-- Canonical declaration derived from migration_transportation_system.sql: driver_trips
CREATE TABLE driver_trips (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    schedule_id INT NOT NULL,
    driver_id INT NOT NULL,
    vehicle_id INT NOT NULL,
    route_id INT NOT NULL,
    trip_start_time TIMESTAMP NULL,
    trip_end_time TIMESTAMP NULL,
    trip_status ENUM('not_started', 'in_progress', 'completed', 'cancelled') DEFAULT 'not_started',
    students_expected INT,
    students_picked_up INT DEFAULT 0,
    students_dropped_off INT DEFAULT 0,
    total_distance_km DECIMAL(10, 2) DEFAULT 0,
    actual_start_location_lat DECIMAL(10, 8),
    actual_start_location_lon DECIMAL(11, 8),
    actual_end_location_lat DECIMAL(10, 8),
    actual_end_location_lon DECIMAL(11, 8),
    trip_route_deviation_km DECIMAL(10, 2) DEFAULT 0,
    fuel_consumed_liters DECIMAL(10, 2),
    vehicle_condition_start VARCHAR(255),
    vehicle_condition_end VARCHAR(255),
    incidents_reported BOOLEAN DEFAULT FALSE,
    incident_description TEXT,
    driver_notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (schedule_id) REFERENCES transport_schedules(id) ON DELETE CASCADE,
    FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
    FOREIGN KEY (vehicle_id) REFERENCES transport_vehicles(id) ON DELETE CASCADE,
    FOREIGN KEY (route_id) REFERENCES transport_routes(id) ON DELETE CASCADE,
    INDEX idx_school (school_id),
    INDEX idx_schedule (schedule_id),
    INDEX idx_driver (driver_id),
    INDEX idx_status (trip_status)
);

-- Canonical declaration derived from migration_transportation_system.sql: parent_transport_requests
CREATE TABLE parent_transport_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    student_id INT NOT NULL,
    parent_id INT NOT NULL,
    transport_assignment_id INT,
    request_type ENUM('no_pickup_today', 'pickup_delay', 'route_change', 'special_instruction', 'temporary_suspension', 'special_event') DEFAULT 'no_pickup_today',
    request_date DATE,
    request_start_time TIMESTAMP NULL DEFAULT NULL,
    request_end_time TIMESTAMP NULL DEFAULT NULL,
    reason TEXT,
    request_status ENUM('pending', 'approved', 'acknowledged', 'expired', 'cancelled') DEFAULT 'pending',
    driver_acknowledged BOOLEAN DEFAULT FALSE,
    driver_acknowledged_at TIMESTAMP NULL,
    driver_id INT,
    approved_by INT,
    approved_at TIMESTAMP NULL,
    expiry_date TIMESTAMP NULL,
    is_recurring BOOLEAN DEFAULT FALSE,
    recurring_days JSON,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (parent_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (transport_assignment_id) REFERENCES transport_assignments(id) ON DELETE SET NULL,
    FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE SET NULL,
    FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_student (student_id),
    INDEX idx_parent (parent_id),
    INDEX idx_request_type (request_type),
    INDEX idx_status (request_status),
    INDEX idx_date (request_date)
);

-- Canonical declaration derived from migration_transportation_system.sql: parent_transport_confirmations
CREATE TABLE parent_transport_confirmations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    student_id INT NOT NULL,
    parent_id INT NOT NULL,
    transport_assignment_id INT NOT NULL,
    schedule_id INT,
    confirmation_date DATE,
    confirmation_time TIMESTAMP NULL DEFAULT NULL,
    status ENUM('confirmed_ready', 'not_ready', 'late', 'unconfirmed') DEFAULT 'unconfirmed',
    parent_notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (parent_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (transport_assignment_id) REFERENCES transport_assignments(id) ON DELETE CASCADE,
    FOREIGN KEY (schedule_id) REFERENCES transport_schedules(id) ON DELETE SET NULL,
    UNIQUE KEY unique_daily_confirmation (student_id, confirmation_date),
    INDEX idx_school (school_id),
    INDEX idx_student (student_id),
    INDEX idx_date (confirmation_date)
);

-- Canonical declaration derived from migration_transportation_system.sql: driver_incidents
CREATE TABLE driver_incidents (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    driver_id INT NOT NULL,
    incident_type ENUM('accident', 'late_arrival', 'route_deviation', 'missing_student', 'student_complaint', 'mechanical_issue', 'safety_violation', 'behavior_issue') DEFAULT 'safety_violation',
    incident_date TIMESTAMP NOT NULL,
    location VARCHAR(500),
    description TEXT,
    severity ENUM('minor', 'major', 'critical') DEFAULT 'minor',
    students_involved INT DEFAULT 0,
    injuries_reported BOOLEAN DEFAULT FALSE,
    police_involved BOOLEAN DEFAULT FALSE,
    police_report_number VARCHAR(100),
    reported_by INT,
    assigned_to INT,
    resolution_status ENUM('open', 'in_progress', 'resolved', 'closed') DEFAULT 'open',
    resolution_notes TEXT,
    action_taken TEXT,
    resolved_at TIMESTAMP NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
    FOREIGN KEY (reported_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (assigned_to) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_driver (driver_id),
    INDEX idx_type (incident_type),
    INDEX idx_severity (severity),
    INDEX idx_status (resolution_status),
    INDEX idx_date (incident_date)
);

-- Canonical declaration derived from migration_transportation_system.sql: driver_performance_metrics
CREATE TABLE driver_performance_metrics (
    id INT AUTO_INCREMENT PRIMARY KEY,
    driver_id INT NOT NULL UNIQUE,
    school_id INT NOT NULL,
    total_trips INT DEFAULT 0,
    on_time_trips INT DEFAULT 0,
    late_trips INT DEFAULT 0,
    cancelled_trips INT DEFAULT 0,
    total_passengers INT DEFAULT 0,
    no_show_count INT DEFAULT 0,
    accidents_count INT DEFAULT 0,
    safety_violations_count INT DEFAULT 0,
    complaints_count INT DEFAULT 0,
    compliments_count INT DEFAULT 0,
    on_time_percentage DECIMAL(5, 2) DEFAULT 100,
    overall_rating DECIMAL(3, 2) DEFAULT 5,
    last_updated TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    INDEX idx_driver (driver_id),
    INDEX idx_school (school_id),
    INDEX idx_rating (overall_rating)
);

-- Canonical declaration derived from migration_transportation_system.sql: payroll_employees
CREATE TABLE payroll_employees (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    school_id INT NOT NULL,
    employee_type ENUM('teacher', 'staff', 'driver', 'admin', 'support', 'accountant', 'manager') DEFAULT 'staff',
    employment_date DATE NOT NULL,
    employment_type ENUM('full_time', 'part_time', 'contract', 'casual') DEFAULT 'full_time',
    employment_status ENUM('active', 'on_leave', 'suspended', 'terminated') DEFAULT 'active',
    salary_type ENUM('monthly', 'daily', 'hourly') DEFAULT 'monthly',
    base_salary DECIMAL(12, 2),
    daily_rate DECIMAL(10, 2),
    hourly_rate DECIMAL(10, 2),
    currency VARCHAR(10) DEFAULT 'ZAR',
    bank_name VARCHAR(255),
    bank_account_number VARCHAR(50),
    account_holder_name VARCHAR(255),
    account_type ENUM('savings', 'cheque', 'transmission') DEFAULT 'cheque',
    tax_file_number VARCHAR(50),
    income_tax_percentage DECIMAL(5, 2) DEFAULT 0,
    employee_uif_percentage DECIMAL(5, 2) DEFAULT 0,
    employer_uif_percentage DECIMAL(5, 2) DEFAULT 0,
    medical_aid_contribution DECIMAL(10, 2) DEFAULT 0,
    pension_contribution DECIMAL(10, 2) DEFAULT 0,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE KEY unique_user_school (user_id, school_id),
    INDEX idx_school (school_id),
    INDEX idx_type (employee_type),
    INDEX idx_status (employment_status)
);

-- Canonical declaration derived from migration_transportation_system.sql: payroll_entries
CREATE TABLE payroll_entries (
    id INT AUTO_INCREMENT PRIMARY KEY,
    payroll_employee_id INT NOT NULL,
    school_id INT NOT NULL,
    payroll_period_start DATE NOT NULL,
    payroll_period_end DATE NOT NULL,
    payment_month INT NOT NULL,
    payment_year INT NOT NULL,
    base_salary DECIMAL(12, 2),
    overtime_hours DECIMAL(10, 2) DEFAULT 0,
    overtime_rate DECIMAL(10, 2) DEFAULT 0,
    overtime_amount DECIMAL(12, 2) DEFAULT 0,
    bonus_amount DECIMAL(12, 2) DEFAULT 0,
    allowances DECIMAL(12, 2) DEFAULT 0,
    gross_salary DECIMAL(12, 2),
    income_tax DECIMAL(12, 2) DEFAULT 0,
    uif_deduction DECIMAL(12, 2) DEFAULT 0,
    medical_aid_deduction DECIMAL(12, 2) DEFAULT 0,
    pension_deduction DECIMAL(12, 2) DEFAULT 0,
    other_deductions DECIMAL(12, 2) DEFAULT 0,
    total_deductions DECIMAL(12, 2),
    net_salary DECIMAL(12, 2),
    payment_status ENUM('draft', 'approved', 'pending', 'paid', 'cancelled') DEFAULT 'draft',
    payment_date DATE,
    payment_reference VARCHAR(100),
    payment_method ENUM('bank_transfer', 'cheque', 'cash') DEFAULT 'bank_transfer',
    notes TEXT,
    created_by INT,
    approved_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (payroll_employee_id) REFERENCES payroll_employees(id) ON DELETE CASCADE,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE KEY unique_period (payroll_employee_id, payment_month, payment_year),
    INDEX idx_school (school_id),
    INDEX idx_employee (payroll_employee_id),
    INDEX idx_status (payment_status),
    INDEX idx_period (payment_month, payment_year)
);

-- Canonical declaration derived from migration_transportation_system.sql: payroll_deductions
CREATE TABLE payroll_deductions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    payroll_entry_id INT NOT NULL,
    deduction_type ENUM('tax', 'uif', 'medical_aid', 'pension', 'loan', 'disciplinary', 'other') DEFAULT 'other',
    deduction_name VARCHAR(255),
    amount DECIMAL(12, 2),
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (payroll_entry_id) REFERENCES payroll_entries(id) ON DELETE CASCADE,
    INDEX idx_entry (payroll_entry_id),
    INDEX idx_type (deduction_type)
);

-- Canonical declaration derived from migration_transportation_system.sql: payroll_history
CREATE TABLE payroll_history (
    id INT AUTO_INCREMENT PRIMARY KEY,
    payroll_employee_id INT NOT NULL,
    school_id INT NOT NULL,
    payment_month INT,
    payment_year INT,
    payroll_data JSON,
    archived_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (payroll_employee_id) REFERENCES payroll_employees(id) ON DELETE CASCADE,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    INDEX idx_employee (payroll_employee_id),
    INDEX idx_period (payment_year, payment_month)
);

-- Canonical declaration derived from migration_transportation_system.sql: payroll_approvals
CREATE TABLE payroll_approvals (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    payment_month INT NOT NULL,
    payment_year INT NOT NULL,
    total_employees INT,
    total_payroll DECIMAL(15, 2),
    submitted_by INT,
    submitted_at TIMESTAMP NULL DEFAULT NULL,
    approved_by INT,
    approved_at TIMESTAMP NULL,
    approval_status ENUM('pending', 'approved', 'rejected') DEFAULT 'pending',
    approval_notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (submitted_by) REFERENCES users(id) ON DELETE SET NULL,
    FOREIGN KEY (approved_by) REFERENCES users(id) ON DELETE SET NULL,
    UNIQUE KEY unique_period (school_id, payment_month, payment_year),
    INDEX idx_school (school_id),
    INDEX idx_status (approval_status)
);

-- Canonical declaration derived from migration_transportation_system.sql: driver_payroll_details
CREATE TABLE driver_payroll_details (
    id INT AUTO_INCREMENT PRIMARY KEY,
    payroll_entry_id INT NOT NULL,
    driver_id INT NOT NULL,
    trips_completed INT DEFAULT 0,
    distance_traveled_km DECIMAL(10, 2) DEFAULT 0,
    fuel_allowance DECIMAL(12, 2) DEFAULT 0,
    performance_bonus DECIMAL(12, 2) DEFAULT 0,
    safety_bonus DECIMAL(12, 2) DEFAULT 0,
    attendance_bonus DECIMAL(12, 2) DEFAULT 0,
    vehicle_maintenance_allowance DECIMAL(12, 2) DEFAULT 0,
    uniform_allowance DECIMAL(12, 2) DEFAULT 0,
    mobile_allowance DECIMAL(12, 2) DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (payroll_entry_id) REFERENCES payroll_entries(id) ON DELETE CASCADE,
    FOREIGN KEY (driver_id) REFERENCES drivers(id) ON DELETE CASCADE,
    INDEX idx_entry (payroll_entry_id),
    INDEX idx_driver (driver_id)
);
