-- =====================================================
-- USER PROFILE MANAGEMENT MIGRATION
-- Adds fields for comprehensive user profile management
-- Safe, idempotent script – can be run multiple times
-- =====================================================

-- =====================================================
-- USERS TABLE - Profile Extensions
-- =====================================================

ALTER TABLE users
ADD COLUMN IF NOT EXISTS title VARCHAR(100) NULL AFTER phone,
ADD COLUMN IF NOT EXISTS bio TEXT NULL AFTER title,
ADD COLUMN IF NOT EXISTS role VARCHAR(50) NULL AFTER school_id;

-- =====================================================
-- PERFORMANCE INDEXES
-- =====================================================

CREATE INDEX IF NOT EXISTS idx_users_avatar ON users(avatar);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

-- =====================================================
-- END OF MIGRATION
-- =====================================================
