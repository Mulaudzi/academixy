-- =====================================================
-- MIGRATION: Fix Audit Logs Schema
-- Date: 18-Jan-2026
-- Purpose: Fix missing default values and ensure audit logging works
-- =====================================================

-- Check if audit_logs table exists
-- If it doesn't exist, create it with proper defaults
CREATE TABLE IF NOT EXISTS audit_logs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT,
    action_type VARCHAR(100) NOT NULL,
    entity_type VARCHAR(100),
    entity_id INT,
    log_code VARCHAR(100) DEFAULT NULL,
    old_values JSON,
    new_values JSON,
    ip_address VARCHAR(45),
    user_agent TEXT,
    status ENUM('success', 'failed', 'pending') DEFAULT 'success',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
    INDEX idx_user (user_id),
    INDEX idx_action (action_type),
    INDEX idx_entity (entity_type, entity_id),
    INDEX idx_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- If the table exists but log_code column doesn't have a default, alter it
-- Note: This will be executed if the column exists without a default
ALTER TABLE audit_logs 
MODIFY COLUMN log_code VARCHAR(100) DEFAULT NULL,
MODIFY COLUMN old_values JSON DEFAULT NULL,
MODIFY COLUMN new_values JSON DEFAULT NULL,
MODIFY COLUMN user_agent TEXT DEFAULT NULL,
MODIFY COLUMN ip_address VARCHAR(45) DEFAULT NULL;

-- =====================================================
-- END OF MIGRATION
-- =====================================================
