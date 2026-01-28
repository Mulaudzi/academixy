-- Migration: Create payroll_periods and payroll_records tables
-- Date: January 17, 2026

CREATE TABLE IF NOT EXISTS payroll_periods (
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

CREATE TABLE IF NOT EXISTS payroll_records (
    id INT AUTO_INCREMENT PRIMARY KEY,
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

CREATE TABLE IF NOT EXISTS request_logs (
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
