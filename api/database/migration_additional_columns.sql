-- Academixy Database Migration - Additional Columns
-- Run this migration to add missing form fields

-- =====================================================
-- STUDENTS TABLE - Extended Fields
-- =====================================================

ALTER TABLE students 
ADD COLUMN IF NOT EXISTS medical_aid_number VARCHAR(50) NULL AFTER medical_info,
ADD COLUMN IF NOT EXISTS medical_aid_name VARCHAR(100) NULL AFTER medical_aid_number,
ADD COLUMN IF NOT EXISTS allergies TEXT NULL AFTER medical_aid_name,
ADD COLUMN IF NOT EXISTS chronic_conditions TEXT NULL AFTER allergies,
ADD COLUMN IF NOT EXISTS blood_type VARCHAR(10) NULL AFTER chronic_conditions,
ADD COLUMN IF NOT EXISTS dietary_requirements TEXT NULL AFTER blood_type,
ADD COLUMN IF NOT EXISTS transport_route_id INT NULL AFTER dietary_requirements,
ADD COLUMN IF NOT EXISTS transport_pickup_point VARCHAR(255) NULL AFTER transport_route_id,
ADD COLUMN IF NOT EXISTS transport_dropoff_point VARCHAR(255) NULL AFTER transport_pickup_point,
ADD COLUMN IF NOT EXISTS risk_flag BOOLEAN DEFAULT FALSE AFTER transport_dropoff_point,
ADD COLUMN IF NOT EXISTS risk_notes TEXT NULL AFTER risk_flag,
ADD COLUMN IF NOT EXISTS special_needs BOOLEAN DEFAULT FALSE AFTER risk_notes,
ADD COLUMN IF NOT EXISTS special_needs_details TEXT NULL AFTER special_needs,
ADD COLUMN IF NOT EXISTS birth_certificate_path VARCHAR(255) NULL AFTER special_needs_details,
ADD COLUMN IF NOT EXISTS id_document_path VARCHAR(255) NULL AFTER birth_certificate_path,
ADD COLUMN IF NOT EXISTS immunization_record_path VARCHAR(255) NULL AFTER id_document_path,
ADD COLUMN IF NOT EXISTS transfer_letter_path VARCHAR(255) NULL AFTER immunization_record_path,
ADD COLUMN IF NOT EXISTS report_cards_path VARCHAR(255) NULL AFTER transfer_letter_path,
ADD COLUMN IF NOT EXISTS ethnicity VARCHAR(50) NULL AFTER nationality,
ADD COLUMN IF NOT EXISTS religion VARCHAR(50) NULL AFTER ethnicity,
ADD COLUMN IF NOT EXISTS second_language VARCHAR(50) NULL AFTER home_language,
ADD COLUMN IF NOT EXISTS citizenship VARCHAR(100) NULL AFTER nationality,
ADD COLUMN IF NOT EXISTS passport_number VARCHAR(50) NULL AFTER id_number,
ADD COLUMN IF NOT EXISTS visa_status VARCHAR(50) NULL AFTER passport_number,
ADD COLUMN IF NOT EXISTS visa_expiry_date DATE NULL AFTER visa_status,
ADD COLUMN IF NOT EXISTS province VARCHAR(100) NULL AFTER city,
ADD COLUMN IF NOT EXISTS country VARCHAR(100) DEFAULT 'South Africa' AFTER province,
ADD COLUMN IF NOT EXISTS residential_type ENUM('owned', 'rented', 'family', 'other') NULL AFTER country,
ADD COLUMN IF NOT EXISTS siblings_at_school INT DEFAULT 0 AFTER residential_type,
ADD COLUMN IF NOT EXISTS extracurricular_activities JSON NULL AFTER siblings_at_school,
ADD COLUMN IF NOT EXISTS sports_activities JSON NULL AFTER extracurricular_activities,
ADD COLUMN IF NOT EXISTS academic_support_needed BOOLEAN DEFAULT FALSE AFTER sports_activities,
ADD COLUMN IF NOT EXISTS learner_support_plan_path VARCHAR(255) NULL AFTER academic_support_needed;

-- Add foreign key for transport route
ALTER TABLE students 
ADD CONSTRAINT fk_student_transport_route 
FOREIGN KEY (transport_route_id) REFERENCES transport_routes(id) ON DELETE SET NULL;

-- =====================================================
-- TEACHERS TABLE - Extended Fields
-- =====================================================

ALTER TABLE teachers
ADD COLUMN IF NOT EXISTS sace_registration_date DATE NULL AFTER sace_number,
ADD COLUMN IF NOT EXISTS sace_expiry_date DATE NULL AFTER sace_registration_date,
ADD COLUMN IF NOT EXISTS police_clearance_number VARCHAR(50) NULL AFTER sace_expiry_date,
ADD COLUMN IF NOT EXISTS police_clearance_date DATE NULL AFTER police_clearance_number,
ADD COLUMN IF NOT EXISTS police_clearance_expiry DATE NULL AFTER police_clearance_date,
ADD COLUMN IF NOT EXISTS police_clearance_path VARCHAR(255) NULL AFTER police_clearance_expiry,
ADD COLUMN IF NOT EXISTS qualifications_list_json JSON NULL AFTER qualification,
ADD COLUMN IF NOT EXISTS certifications_json JSON NULL AFTER qualifications_list_json,
ADD COLUMN IF NOT EXISTS cv_path VARCHAR(255) NULL AFTER certifications_json,
ADD COLUMN IF NOT EXISTS id_document_path VARCHAR(255) NULL AFTER cv_path,
ADD COLUMN IF NOT EXISTS qualifications_path VARCHAR(255) NULL AFTER id_document_path,
ADD COLUMN IF NOT EXISTS teaching_certificate_path VARCHAR(255) NULL AFTER qualifications_path,
ADD COLUMN IF NOT EXISTS nationality VARCHAR(100) NULL AFTER gender,
ADD COLUMN IF NOT EXISTS passport_number VARCHAR(50) NULL AFTER nationality,
ADD COLUMN IF NOT EXISTS visa_status VARCHAR(50) NULL AFTER passport_number,
ADD COLUMN IF NOT EXISTS visa_expiry_date DATE NULL AFTER visa_status,
ADD COLUMN IF NOT EXISTS emergency_contact_name VARCHAR(255) NULL AFTER address,
ADD COLUMN IF NOT EXISTS emergency_contact_phone VARCHAR(50) NULL AFTER emergency_contact_name,
ADD COLUMN IF NOT EXISTS emergency_contact_relation VARCHAR(50) NULL AFTER emergency_contact_phone,
ADD COLUMN IF NOT EXISTS bank_branch_code VARCHAR(20) NULL AFTER bank_account,
ADD COLUMN IF NOT EXISTS payment_frequency ENUM('monthly', 'bi-weekly') DEFAULT 'monthly' AFTER bank_branch_code,
ADD COLUMN IF NOT EXISTS subjects_teaching JSON NULL AFTER specialization,
ADD COLUMN IF NOT EXISTS classes_assigned JSON NULL AFTER subjects_teaching,
ADD COLUMN IF NOT EXISTS is_class_teacher BOOLEAN DEFAULT FALSE AFTER classes_assigned,
ADD COLUMN IF NOT EXISTS class_teacher_of INT NULL AFTER is_class_teacher,
ADD COLUMN IF NOT EXISTS performance_rating DECIMAL(3,2) NULL AFTER class_teacher_of,
ADD COLUMN IF NOT EXISTS notes TEXT NULL AFTER performance_rating;

-- =====================================================
-- PARENTS TABLE - Extended Fields
-- =====================================================

ALTER TABLE parents
ADD COLUMN IF NOT EXISTS title ENUM('Mr', 'Mrs', 'Ms', 'Dr', 'Prof', 'Rev') NULL BEFORE first_name,
ADD COLUMN IF NOT EXISTS middle_name VARCHAR(100) NULL AFTER first_name,
ADD COLUMN IF NOT EXISTS nationality VARCHAR(100) NULL AFTER id_number,
ADD COLUMN IF NOT EXISTS passport_number VARCHAR(50) NULL AFTER nationality,
ADD COLUMN IF NOT EXISTS marital_status ENUM('single', 'married', 'divorced', 'widowed', 'separated') NULL AFTER passport_number,
ADD COLUMN IF NOT EXISTS home_phone VARCHAR(50) NULL AFTER alternate_phone,
ADD COLUMN IF NOT EXISTS work_address TEXT NULL AFTER employer,
ADD COLUMN IF NOT EXISTS fee_responsibility_percentage DECIMAL(5,2) DEFAULT 100.00 AFTER work_address,
ADD COLUMN IF NOT EXISTS is_fee_payer BOOLEAN DEFAULT TRUE AFTER fee_responsibility_percentage,
ADD COLUMN IF NOT EXISTS preferred_contact_method ENUM('email', 'sms', 'phone', 'whatsapp', 'any') DEFAULT 'email' AFTER is_fee_payer,
ADD COLUMN IF NOT EXISTS communication_language VARCHAR(20) DEFAULT 'en' AFTER preferred_contact_method,
ADD COLUMN IF NOT EXISTS id_document_path VARCHAR(255) NULL AFTER photo,
ADD COLUMN IF NOT EXISTS proof_of_residence_path VARCHAR(255) NULL AFTER id_document_path,
ADD COLUMN IF NOT EXISTS salary_slip_path VARCHAR(255) NULL AFTER proof_of_residence_path,
ADD COLUMN IF NOT EXISTS debit_order_mandate_path VARCHAR(255) NULL AFTER salary_slip_path,
ADD COLUMN IF NOT EXISTS banking_details_json JSON NULL AFTER debit_order_mandate_path,
ADD COLUMN IF NOT EXISTS employer_contact VARCHAR(50) NULL AFTER work_phone,
ADD COLUMN IF NOT EXISTS annual_income_range ENUM('0-100k', '100k-250k', '250k-500k', '500k-1m', '1m+') NULL AFTER employer_contact,
ADD COLUMN IF NOT EXISTS notes TEXT NULL AFTER annual_income_range;

-- =====================================================
-- STAFF TABLE - Extended Fields
-- =====================================================

ALTER TABLE staff
ADD COLUMN IF NOT EXISTS title ENUM('Mr', 'Mrs', 'Ms', 'Dr', 'Prof') NULL BEFORE first_name,
ADD COLUMN IF NOT EXISTS middle_name VARCHAR(100) NULL AFTER first_name,
ADD COLUMN IF NOT EXISTS admin_level ENUM('basic', 'intermediate', 'full') DEFAULT 'basic' AFTER position,
ADD COLUMN IF NOT EXISTS permissions_set_json JSON NULL AFTER admin_level,
ADD COLUMN IF NOT EXISTS supervisor_id INT NULL AFTER permissions_set_json,
ADD COLUMN IF NOT EXISTS reports_to INT NULL AFTER supervisor_id,
ADD COLUMN IF NOT EXISTS nationality VARCHAR(100) NULL AFTER gender,
ADD COLUMN IF NOT EXISTS passport_number VARCHAR(50) NULL AFTER nationality,
ADD COLUMN IF NOT EXISTS visa_status VARCHAR(50) NULL AFTER passport_number,
ADD COLUMN IF NOT EXISTS visa_expiry_date DATE NULL AFTER visa_status,
ADD COLUMN IF NOT EXISTS emergency_contact_name VARCHAR(255) NULL AFTER address,
ADD COLUMN IF NOT EXISTS emergency_contact_phone VARCHAR(50) NULL AFTER emergency_contact_name,
ADD COLUMN IF NOT EXISTS emergency_contact_relation VARCHAR(50) NULL AFTER emergency_contact_phone,
ADD COLUMN IF NOT EXISTS bank_branch_code VARCHAR(20) NULL AFTER bank_account,
ADD COLUMN IF NOT EXISTS id_document_path VARCHAR(255) NULL AFTER photo,
ADD COLUMN IF NOT EXISTS cv_path VARCHAR(255) NULL AFTER id_document_path,
ADD COLUMN IF NOT EXISTS contract_path VARCHAR(255) NULL AFTER cv_path,
ADD COLUMN IF NOT EXISTS probation_end_date DATE NULL AFTER contract_path,
ADD COLUMN IF NOT EXISTS contract_end_date DATE NULL AFTER probation_end_date,
ADD COLUMN IF NOT EXISTS leave_balance_days INT DEFAULT 21 AFTER contract_end_date,
ADD COLUMN IF NOT EXISTS sick_leave_balance INT DEFAULT 10 AFTER leave_balance_days,
ADD COLUMN IF NOT EXISTS performance_rating DECIMAL(3,2) NULL AFTER sick_leave_balance,
ADD COLUMN IF NOT EXISTS notes TEXT NULL AFTER performance_rating;

-- Foreign key for supervisor
ALTER TABLE staff
ADD CONSTRAINT fk_staff_supervisor
FOREIGN KEY (supervisor_id) REFERENCES staff(id) ON DELETE SET NULL;

-- =====================================================
-- STUDENT_PARENTS TABLE - Extended Fields
-- =====================================================

ALTER TABLE student_parents
ADD COLUMN IF NOT EXISTS fee_split_percentage DECIMAL(5,2) DEFAULT 100.00 AFTER financial_responsible,
ADD COLUMN IF NOT EXISTS receives_communications BOOLEAN DEFAULT TRUE AFTER fee_split_percentage,
ADD COLUMN IF NOT EXISTS receives_reports BOOLEAN DEFAULT TRUE AFTER receives_communications,
ADD COLUMN IF NOT EXISTS legal_guardian BOOLEAN DEFAULT FALSE AFTER receives_reports,
ADD COLUMN IF NOT EXISTS custody_notes TEXT NULL AFTER legal_guardian;

-- =====================================================
-- AUDIT LOGS TABLE - If not exists
-- =====================================================

CREATE TABLE IF NOT EXISTS audit_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    user_id INT,
    action ENUM('create', 'read', 'update', 'delete', 'login', 'logout', 'export', 'import', 'other') NOT NULL,
    entity_type VARCHAR(50) NOT NULL,
    entity_id INT,
    old_values JSON,
    new_values JSON,
    ip_address VARCHAR(45),
    user_agent TEXT,
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id),
    FOREIGN KEY (user_id) REFERENCES users(id),
    INDEX idx_entity (entity_type, entity_id),
    INDEX idx_user (user_id),
    INDEX idx_action (action),
    INDEX idx_created (created_at)
);

-- =====================================================
-- DOCUMENTS TABLE - File uploads tracking
-- =====================================================

CREATE TABLE IF NOT EXISTS documents (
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

-- =====================================================
-- PASSWORD RESETS TABLE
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

-- =====================================================
-- NOTIFICATIONS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS notifications (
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

-- =====================================================
-- TERMS / ACADEMIC PERIODS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS terms (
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
    UNIQUE KEY (school_id, term_number, academic_year)
);

-- =====================================================
-- ROOMS / VENUES TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS rooms (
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

-- =====================================================
-- SYSTEM SETTINGS TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS system_settings (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT,
    setting_key VARCHAR(100) NOT NULL,
    setting_value TEXT,
    setting_type ENUM('string', 'number', 'boolean', 'json') DEFAULT 'string',
    category VARCHAR(50),
    description TEXT,
    is_public BOOLEAN DEFAULT FALSE,
    updated_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id),
    FOREIGN KEY (updated_by) REFERENCES users(id),
    UNIQUE KEY (school_id, setting_key)
);

-- =====================================================
-- CUSTOM FIELDS DEFINITION TABLE
-- =====================================================

CREATE TABLE IF NOT EXISTS custom_field_definitions (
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
    UNIQUE KEY (school_id, entity_type, field_name)
);

-- =====================================================
-- INDEXES FOR PERFORMANCE
-- =====================================================

-- Students indexes
CREATE INDEX IF NOT EXISTS idx_students_medical ON students(medical_aid_number);
CREATE INDEX IF NOT EXISTS idx_students_transport ON students(transport_route_id);
CREATE INDEX IF NOT EXISTS idx_students_risk ON students(risk_flag);

-- Teachers indexes  
CREATE INDEX IF NOT EXISTS idx_teachers_sace ON teachers(sace_number);
CREATE INDEX IF NOT EXISTS idx_teachers_clearance ON teachers(police_clearance_expiry);

-- Parents indexes
CREATE INDEX IF NOT EXISTS idx_parents_fee_payer ON parents(is_fee_payer);

-- Staff indexes
CREATE INDEX IF NOT EXISTS idx_staff_admin_level ON staff(admin_level);
CREATE INDEX IF NOT EXISTS idx_staff_supervisor ON staff(supervisor_id);
