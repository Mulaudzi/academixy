-- =====================================================
-- MIGRATION: Expanded School Registration Schema
-- Adds detailed school information for comprehensive registration
-- =====================================================

-- Add columns to schools table for registration details
ALTER TABLE schools ADD COLUMN IF NOT EXISTS province VARCHAR(100) AFTER address;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS city VARCHAR(100) AFTER province;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS registration_number VARCHAR(100) UNIQUE AFTER code;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS principal_name VARCHAR(255) AFTER email;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS student_count VARCHAR(50) AFTER principal_name;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS year_founded INT AFTER student_count;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS website VARCHAR(255) AFTER year_founded;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS school_group_id INT AFTER website;
ALTER TABLE schools ADD COLUMN IF NOT EXISTS is_headquarters BOOLEAN DEFAULT FALSE AFTER school_group_id;

-- Add foreign key for school_group_id
ALTER TABLE schools ADD CONSTRAINT fk_school_group 
  FOREIGN KEY (school_group_id) REFERENCES school_groups(id) ON DELETE SET NULL;

-- Add index for faster queries
ALTER TABLE schools ADD INDEX idx_province (province);
ALTER TABLE schools ADD INDEX idx_city (city);
ALTER TABLE schools ADD INDEX idx_school_group (school_group_id);

-- Create subscriptions table for tracking trial and paid periods
CREATE TABLE IF NOT EXISTS subscriptions (
  id INT AUTO_INCREMENT PRIMARY KEY,
  school_id INT NOT NULL UNIQUE,
  tier ENUM('essential', 'prestige', 'legacy') DEFAULT 'essential',
  status ENUM('trial', 'active', 'past_due', 'cancelled') DEFAULT 'trial',
  trial_ends_at DATE,
  subscription_starts_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  subscription_ends_at DATE,
  next_billing_date DATE,
  payment_method VARCHAR(50),
  payment_reference VARCHAR(100),
  billing_email VARCHAR(255),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  INDEX idx_status (status),
  INDEX idx_tier (tier),
  INDEX idx_trial_ends (trial_ends_at)
);

-- Create registration_metadata table to store additional info during onboarding
CREATE TABLE IF NOT EXISTS registration_metadata (
  id INT AUTO_INCREMENT PRIMARY KEY,
  school_id INT NOT NULL,
  registration_source VARCHAR(100),
  expected_staff_count INT,
  has_boarding BOOLEAN DEFAULT FALSE,
  has_library BOOLEAN DEFAULT FALSE,
  has_transport BOOLEAN DEFAULT FALSE,
  primary_language VARCHAR(50),
  onboarded_at TIMESTAMP NULL,
  completed_setup BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  UNIQUE KEY unique_school (school_id)
);

-- Ensure school_groups table has all needed fields
ALTER TABLE school_groups MODIFY subscription_tier ENUM('essential', 'prestige', 'legacy') DEFAULT 'legacy';
ALTER TABLE school_groups ADD COLUMN IF NOT EXISTS address TEXT AFTER website;
ALTER TABLE school_groups ADD COLUMN IF NOT EXISTS city VARCHAR(100) AFTER address;
ALTER TABLE school_groups ADD COLUMN IF NOT EXISTS province VARCHAR(100) AFTER city;
ALTER TABLE school_groups ADD INDEX idx_province_group (province);
ALTER TABLE school_groups ADD INDEX idx_city_group (city);

-- Create audit_logs table for tracking registration and system events
CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  log_code VARCHAR(20) UNIQUE NOT NULL,
  user_id INT,
  school_id INT,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(50),
  entity_id INT,
  old_values JSON,
  new_values JSON,
  description TEXT,
  ip_address VARCHAR(45),
  user_agent TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE SET NULL,
  INDEX idx_user (user_id),
  INDEX idx_school (school_id),
  INDEX idx_action (action),
  INDEX idx_created (created_at),
  INDEX idx_log_code (log_code)
);

-- Update schools to allow NULL subscription_expires initially
ALTER TABLE schools MODIFY subscription_expires DATE NULL;

-- Add registration status to users table if not exists
ALTER TABLE users ADD COLUMN IF NOT EXISTS registration_step VARCHAR(50) DEFAULT 'complete';
ALTER TABLE users ADD COLUMN IF NOT EXISTS registration_completed_at TIMESTAMP NULL;
ALTER TABLE users ADD INDEX idx_registration_step (registration_step);

-- Create payment_records table for tracking transactions
CREATE TABLE IF NOT EXISTS payment_records (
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

-- Add trial information tracking
CREATE TABLE IF NOT EXISTS trial_usage (
  id INT AUTO_INCREMENT PRIMARY KEY,
  school_id INT NOT NULL UNIQUE,
  students_added INT DEFAULT 0,
  teachers_added INT DEFAULT 0,
  classes_created INT DEFAULT 0,
  first_login_at TIMESTAMP NULL,
  last_activity_at TIMESTAMP NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NULL ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
);

-- View for active trials
CREATE OR REPLACE VIEW active_trials AS
SELECT 
  s.id,
  s.name as school_name,
  s.subscription_tier,
  sb.trial_ends_at,
  DATEDIFF(sb.trial_ends_at, CURDATE()) as days_remaining,
  CASE 
    WHEN DATEDIFF(sb.trial_ends_at, CURDATE()) <= 0 THEN 'expired'
    WHEN DATEDIFF(sb.trial_ends_at, CURDATE()) <= 7 THEN 'expiring_soon'
    ELSE 'active'
  END as trial_status,
  u.email as admin_email,
  tu.students_added,
  tu.teachers_added,
  tu.classes_created
FROM schools s
JOIN subscriptions sb ON s.id = sb.school_id
LEFT JOIN users u ON s.id = u.school_id AND u.email LIKE CONCAT('%', '@', SUBSTRING(REVERSE(s.email), LOCATE('@', REVERSE(s.email))+1))
LEFT JOIN trial_usage tu ON s.id = tu.school_id
WHERE sb.status = 'trial' AND sb.trial_ends_at IS NOT NULL;
