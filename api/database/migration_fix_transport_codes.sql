-- =====================================================
-- TRANSPORT ROUTES & VEHICLES - CODE COLUMNS FIX
-- Also fixes missing admission_code column
-- Removes driver info from vehicles table (use drivers table instead)
-- Safe, idempotent script – can be run multiple times
-- =====================================================

-- Add route_code to transport_routes if it doesn't exist
ALTER TABLE transport_routes ADD COLUMN IF NOT EXISTS route_code VARCHAR(13) UNIQUE NOT NULL DEFAULT (
    CONCAT('RT', DATE_FORMAT(NOW(), '%Y%m%d'), LPAD(FLOOR(RAND() * 10000), 4, '0'))
);

-- Create index for route_code
CREATE INDEX IF NOT EXISTS idx_route_code ON transport_routes(route_code);

-- Add vehicle_code to transport_vehicles if it doesn't exist
ALTER TABLE transport_vehicles ADD COLUMN IF NOT EXISTS vehicle_code VARCHAR(13) UNIQUE NOT NULL DEFAULT (
    CONCAT('VH', DATE_FORMAT(NOW(), '%Y%m%d'), LPAD(FLOOR(RAND() * 10000), 4, '0'))
);

-- Create index for vehicle_code
CREATE INDEX IF NOT EXISTS idx_vehicle_code ON transport_vehicles(vehicle_code);

-- Add admission_code to admissions if it doesn't exist
ALTER TABLE admissions ADD COLUMN IF NOT EXISTS admission_code VARCHAR(13) UNIQUE NOT NULL DEFAULT (
    CONCAT('AD', DATE_FORMAT(NOW(), '%Y%m%d'), LPAD(FLOOR(RAND() * 10000), 4, '0'))
);

-- Create index for admission_code
CREATE INDEX IF NOT EXISTS idx_admission_code ON admissions(admission_code);

-- =====================================================
-- CLEANUP: Remove driver fields from transport_vehicles
-- Drivers are now managed via drivers table
-- =====================================================

-- These columns should not exist in transport_vehicles:
-- ALTER TABLE transport_vehicles DROP COLUMN IF EXISTS driver_name;
-- ALTER TABLE transport_vehicles DROP COLUMN IF EXISTS driver_phone;
-- ALTER TABLE transport_vehicles DROP COLUMN IF EXISTS driver_license;
-- ALTER TABLE transport_vehicles DROP COLUMN IF EXISTS assistant_name;
-- ALTER TABLE transport_vehicles DROP COLUMN IF EXISTS assistant_phone;

-- Note: Uncomment DROP statements only if you're certain no production data depends on them

-- =====================================================
-- CONFIRMATION
-- =====================================================
-- The columns have been added if they didn't exist
-- All new inserts will use the controller's generateCode() method
-- Driver information is managed separately via drivers table
