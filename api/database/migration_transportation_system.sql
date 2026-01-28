-- =====================================================
-- MIGRATION: Transportation Management System
-- Includes: Drivers, Vehicles, Routes, Assignments, Tracking
-- =====================================================

-- =====================================================
-- 1. DRIVER ROLE MANAGEMENT
-- =====================================================
-- NOTE: Add 'driver' role to users table role ENUM if not exists
-- ALTER TABLE users MODIFY COLUMN role ENUM('admin', 'teacher', 'student', 'parent', 'staff', 'driver', 'accountant', 'super_admin') DEFAULT 'student';

-- =====================================================
-- 2. VEHICLE MANAGEMENT
-- =====================================================

CREATE TABLE IF NOT EXISTS transport_vehicles (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    registration_number VARCHAR(50) NOT NULL UNIQUE,
    vehicle_type ENUM('bus', 'van', 'car', 'truck') DEFAULT 'bus',
    model VARCHAR(255),
    make VARCHAR(255),
    year INT,
    color VARCHAR(100),
    seating_capacity INT NOT NULL DEFAULT 50,
    fuel_type ENUM('petrol', 'diesel', 'electric', 'hybrid') DEFAULT 'diesel',
    license_plate VARCHAR(50),
    vin VARCHAR(100),
    purchase_date DATE,
    insurance_provider VARCHAR(255),
    insurance_policy_number VARCHAR(255),
    insurance_expiry_date DATE,
    registration_expiry_date DATE,
    gps_device_id VARCHAR(100),
    gps_enabled BOOLEAN DEFAULT FALSE,
    gps_sim_card VARCHAR(50),
    last_service_date DATE,
    next_service_due DATE,
    `condition` ENUM('excellent', 'good', 'fair', 'poor') DEFAULT 'good',
    mileage_km INT DEFAULT 0,
    is_active BOOLEAN DEFAULT TRUE,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_registration (registration_number),
    INDEX idx_active (is_active),
    INDEX idx_gps (gps_enabled)
);

CREATE TABLE IF NOT EXISTS vehicle_maintenance_logs (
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

-- =====================================================
-- 3. DRIVER MANAGEMENT
-- =====================================================

CREATE TABLE IF NOT EXISTS drivers (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE,
    school_id INT NOT NULL,
    license_number VARCHAR(100) NOT NULL,
    license_class VARCHAR(50),
    license_issue_date DATE,
    license_expiry_date DATE NOT NULL,
    license_country VARCHAR(100),
    insurance_provider VARCHAR(255),
    insurance_policy_number VARCHAR(255),
    insurance_expiry_date DATE,
    blood_type VARCHAR(10),
    emergency_contact_name VARCHAR(255) NOT NULL,
    emergency_contact_phone VARCHAR(20) NOT NULL,
    emergency_contact_relationship VARCHAR(100),
    employment_date DATE,
    employment_status ENUM('active', 'inactive', 'suspended', 'terminated') DEFAULT 'active',
    years_experience INT DEFAULT 0,
    total_trips INT DEFAULT 0,
    on_time_percentage DECIMAL(5, 2) DEFAULT 100,
    safety_incidents INT DEFAULT 0,
    ratings DECIMAL(3, 2) DEFAULT 5,
    vehicle_id INT,
    current_location_latitude DECIMAL(10, 8),
    current_location_longitude DECIMAL(11, 8),
    is_verified BOOLEAN DEFAULT FALSE,
    verified_by INT,
    verified_at TIMESTAMP NULL,
    background_check_status ENUM('pending', 'approved', 'rejected', 'expired') DEFAULT 'pending',
    background_check_date DATE,
    background_check_expiry DATE,
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (vehicle_id) REFERENCES transport_vehicles(id) ON DELETE SET NULL,
    FOREIGN KEY (verified_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_user (user_id),
    INDEX idx_school (school_id),
    INDEX idx_license (license_number),
    INDEX idx_vehicle (vehicle_id),
    INDEX idx_status (employment_status)
);

CREATE TABLE IF NOT EXISTS driver_documents (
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

CREATE TABLE IF NOT EXISTS driver_medical_checks (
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

CREATE TABLE IF NOT EXISTS driver_training_records (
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

-- =====================================================
-- 4. PICKUP LOCATIONS
-- =====================================================

CREATE TABLE IF NOT EXISTS pickup_locations (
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

-- =====================================================
-- 5. TRANSPORT ROUTES
-- =====================================================

CREATE TABLE IF NOT EXISTS transport_routes (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    route_name VARCHAR(255) NOT NULL,
    route_type ENUM('morning', 'afternoon', 'evening', 'both') DEFAULT 'morning',
    description TEXT,
    start_location_id INT NOT NULL,
    end_location_id INT NOT NULL,
    total_distance_km DECIMAL(10, 2),
    estimated_duration_minutes INT,
    start_time TIME,
    end_time TIME,
    max_capacity INT,
    current_students INT DEFAULT 0,
    is_school_transport BOOLEAN DEFAULT TRUE,
    route_status ENUM('active', 'inactive', 'suspended') DEFAULT 'active',
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (start_location_id) REFERENCES pickup_locations(id) ON DELETE RESTRICT,
    FOREIGN KEY (end_location_id) REFERENCES pickup_locations(id) ON DELETE RESTRICT,
    FOREIGN KEY (created_by) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_school (school_id),
    INDEX idx_type (route_type),
    INDEX idx_status (route_status)
);

CREATE TABLE IF NOT EXISTS route_waypoints (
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

-- =====================================================
-- 6. TRANSPORT SCHEDULES
-- =====================================================

CREATE TABLE IF NOT EXISTS transport_schedules (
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

-- =====================================================
-- 7. STUDENT TRANSPORT ASSIGNMENTS
-- =====================================================

CREATE TABLE IF NOT EXISTS transport_assignments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    student_id INT NOT NULL,
    route_id INT NOT NULL,
    pickup_location_id INT NOT NULL,
    dropoff_location_id INT NOT NULL,
    priority_order INT,
    assignment_status ENUM('active', 'inactive', 'suspended', 'cancelled') DEFAULT 'active',
    assignment_start_date DATE,
    assignment_end_date DATE,
    parent_confirmed BOOLEAN DEFAULT FALSE,
    parent_confirmation_date TIMESTAMP NULL,
    driver_verified BOOLEAN DEFAULT FALSE,
    driver_verification_date TIMESTAMP NULL,
    special_instructions TEXT,
    allergy_information TEXT,
    medical_notes TEXT,
    backup_contact_name VARCHAR(255),
    backup_contact_phone VARCHAR(20),
    photo_on_file BOOLEAN DEFAULT FALSE,
    photo_file_path VARCHAR(500),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
    FOREIGN KEY (student_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (route_id) REFERENCES transport_routes(id) ON DELETE RESTRICT,
    FOREIGN KEY (pickup_location_id) REFERENCES pickup_locations(id) ON DELETE RESTRICT,
    FOREIGN KEY (dropoff_location_id) REFERENCES pickup_locations(id) ON DELETE RESTRICT,
    UNIQUE KEY unique_student_route (school_id, student_id, route_id),
    INDEX idx_school (school_id),
    INDEX idx_student (student_id),
    INDEX idx_route (route_id),
    INDEX idx_status (assignment_status),
    INDEX idx_date (assignment_start_date)
);

-- =====================================================
-- 8. PICKUP/DROPOFF TRACKING
-- =====================================================

CREATE TABLE IF NOT EXISTS pickup_dropoff_logs (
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

-- =====================================================
-- 9. DRIVER TRIP MANAGEMENT
-- =====================================================

CREATE TABLE IF NOT EXISTS driver_trips (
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

-- =====================================================
-- 10. PARENT TRANSPORT REQUESTS
-- =====================================================

CREATE TABLE IF NOT EXISTS parent_transport_requests (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    student_id INT NOT NULL,
    parent_id INT NOT NULL,
    transport_assignment_id INT,
    request_type ENUM('no_pickup_today', 'pickup_delay', 'route_change', 'special_instruction', 'temporary_suspension', 'special_event') DEFAULT 'no_pickup_today',
    request_date DATE,
    request_start_time TIMESTAMP,
    request_end_time TIMESTAMP,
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

-- =====================================================
-- 11. PARENT TRANSPORT CONFIRMATIONS
-- =====================================================

CREATE TABLE IF NOT EXISTS parent_transport_confirmations (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    student_id INT NOT NULL,
    parent_id INT NOT NULL,
    transport_assignment_id INT NOT NULL,
    schedule_id INT,
    confirmation_date DATE,
    confirmation_time TIMESTAMP,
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

-- =====================================================
-- 12. DRIVER PERFORMANCE & INCIDENTS
-- =====================================================

CREATE TABLE IF NOT EXISTS driver_incidents (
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

CREATE TABLE IF NOT EXISTS driver_performance_metrics (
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

-- =====================================================
-- 13. PAYROLL SYSTEM
-- =====================================================

CREATE TABLE IF NOT EXISTS payroll_employees (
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

CREATE TABLE IF NOT EXISTS payroll_entries (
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

CREATE TABLE IF NOT EXISTS payroll_deductions (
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

CREATE TABLE IF NOT EXISTS payroll_history (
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

CREATE TABLE IF NOT EXISTS payroll_approvals (
    id INT AUTO_INCREMENT PRIMARY KEY,
    school_id INT NOT NULL,
    payment_month INT NOT NULL,
    payment_year INT NOT NULL,
    total_employees INT,
    total_payroll DECIMAL(15, 2),
    submitted_by INT,
    submitted_at TIMESTAMP,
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

-- =====================================================
-- 14. DRIVER PAYROLL SPECIFIC
-- =====================================================

CREATE TABLE IF NOT EXISTS driver_payroll_details (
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

-- =====================================================
-- 15. HELPFUL VIEWS
-- =====================================================

DROP VIEW IF EXISTS driver_daily_schedule;
CREATE VIEW driver_daily_schedule AS
SELECT 
    id as schedule_id,
    school_id,
    route_id,
    driver_id,
    vehicle_id,
    schedule_date,
    start_time,
    end_time,
    status
FROM transport_schedules;

DROP VIEW IF EXISTS driver_performance_summary;
CREATE VIEW driver_performance_summary AS
SELECT 
    driver_id,
    school_id,
    total_trips,
    on_time_trips,
    late_trips,
    on_time_percentage,
    overall_rating,
    complaints_count,
    compliments_count
FROM driver_performance_metrics;

DROP VIEW IF EXISTS outstanding_parent_requests;
CREATE VIEW outstanding_parent_requests AS
SELECT 
    id,
    school_id,
    student_id,
    parent_id,
    transport_assignment_id,
    request_type,
    request_date,
    reason,
    request_status,
    driver_acknowledged,
    driver_id
FROM parent_transport_requests;

DROP VIEW IF EXISTS payroll_summary_by_month;
CREATE VIEW payroll_summary_by_month AS
SELECT 
    payroll_employee_id,
    school_id,
    payment_month,
    payment_year,
    base_salary,
    gross_salary,
    total_deductions,
    net_salary,
    payment_status
FROM payroll_entries;

-- =====================================================
-- END OF MIGRATION
-- =====================================================
