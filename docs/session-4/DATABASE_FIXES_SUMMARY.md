# Database Schema & API Fixes Summary

**Date**: January 19, 2026  
**Issue**: Critical missing columns and incomplete driver management  

---

## Problems Identified

### 1. ❌ Missing Code Columns
- `transport_routes` table was missing `route_code` column
- `transport_vehicles` table was missing `vehicle_code` column
- `admissions` table was missing `admission_code` column

**Impact**: INSERT statements failing with 1054 Unknown Column errors

### 2. ❌ Improper Driver Management
- Driver data being stored in `transport_vehicles` table (wrong location)
- Only capturing: driver_name, driver_phone, driver_license
- Missing comprehensive driver information:
  - License class and expiry validation
  - Insurance verification
  - Background checks
  - Medical checks
  - Incident tracking
  - Performance metrics
  - Document management
  - Emergency contacts
  - Employment status

**Impact**: Cannot properly manage drivers, no audit trail, no verification workflow

### 3. ❌ Incomplete Transport Vehicle Schema
- Storing driver info in vehicle table creates data redundancy
- No separation of concerns
- Cannot track vehicle without driver
- Cannot reassign drivers easily

---

## Solutions Implemented

### 1. ✅ Added Missing Code Columns

#### migration_fix_transport_codes.sql
```sql
-- Added to transport_routes
ALTER TABLE transport_routes ADD COLUMN route_code VARCHAR(13) UNIQUE NOT NULL;

-- Added to transport_vehicles  
ALTER TABLE transport_vehicles ADD COLUMN vehicle_code VARCHAR(13) UNIQUE NOT NULL;

-- Added to admissions
ALTER TABLE admissions ADD COLUMN admission_code VARCHAR(13) UNIQUE NOT NULL;
```

**Index Created**: For fast lookups
```sql
CREATE INDEX idx_route_code ON transport_routes(route_code);
CREATE INDEX idx_vehicle_code ON transport_vehicles(vehicle_code);
CREATE INDEX idx_admission_code ON admissions(admission_code);
```

### 2. ✅ Updated Database Schema (schema.sql)

#### transport_routes
```sql
CREATE TABLE IF NOT EXISTS transport_routes (
    -- ... existing fields ...
    route_code VARCHAR(13) UNIQUE NOT NULL,  -- NEW
    -- ... more fields ...
    INDEX idx_route_code (route_code)  -- NEW
);
```

#### transport_vehicles
```sql
CREATE TABLE IF NOT EXISTS transport_vehicles (
    -- ... existing fields ...
    vehicle_code VARCHAR(13) UNIQUE NOT NULL,  -- NEW
    gps_enabled BOOLEAN DEFAULT FALSE,
    status ENUM('active', 'maintenance', 'inactive') DEFAULT 'active',
    -- REMOVED: driver_name, driver_phone, driver_license, assistant_name, assistant_phone
    -- REASON: Use drivers table instead
    INDEX idx_vehicle_code (vehicle_code)  -- NEW
);
```

#### admissions
```sql
CREATE TABLE IF NOT EXISTS admissions (
    -- ... existing fields ...
    admission_code VARCHAR(13) UNIQUE NOT NULL,  -- NEW
    -- ... more fields ...
    INDEX idx_admission_code (admission_code)  -- NEW
);
```

### 3. ✅ Fixed TransportController

**Before**:
```php
public function createVehicle($data) {
    $sql = "INSERT INTO transport_vehicles (
        school_id, route_id, vehicle_number, vehicle_type, capacity, 
        driver_name, driver_phone, driver_license,  // ❌ WRONG
        assistant_name, assistant_phone,  // ❌ WRONG
        insurance_expiry, fitness_expiry, vehicle_code)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
}
```

**After**:
```php
public function createVehicle($data) {
    $sql = "INSERT INTO transport_vehicles (
        school_id, route_id, vehicle_number, vehicle_type, capacity,
        insurance_expiry, fitness_expiry, vehicle_code, gps_enabled, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
    
    // NOTE: Driver info managed via DriverController
}
```

### 4. ✅ Driver Management Architecture

**Proper Flow**:
1. Create user account (users table)
2. Register as driver (drivers table)
3. Upload documents (driver_documents table)
4. Pass verification (drivers.is_verified)
5. Assign to vehicle (drivers.vehicle_id)
6. Track performance (driver_performance_metrics)
7. Record incidents (driver_incidents)
8. Schedule medical checks (driver_medical_checks)

**Related Tables**:
- `drivers` - Main driver profile
- `driver_documents` - License, insurance, background checks
- `driver_medical_checks` - Health/fitness records
- `driver_incidents` - Safety incidents
- `driver_performance_metrics` - On-time, ratings, delays
- `driver_training_records` - Certifications
- `driver_trips` - Trip history and tracking

---

## API Changes

### Creating Vehicles - Before & After

**❌ OLD (BROKEN)**:
```bash
POST /api/transport/vehicles
{
    "school_id": 1,
    "vehicle_number": "VH-001",
    "capacity": 50,
    "driver_name": "John Doe",        // WRONG
    "driver_phone": "+27123456789",   // WRONG
    "driver_license": "DL123456"      // WRONG
}
```

**✅ NEW (CORRECT)**:
```bash
# Step 1: Create vehicle
POST /api/transport/vehicles
{
    "school_id": 1,
    "vehicle_number": "VH-001",
    "vehicle_type": "bus",
    "capacity": 50,
    "insurance_expiry": "2025-12-31",
    "fitness_expiry": "2025-06-30",
    "gps_enabled": true
}
Response: { "id": 5, "vehicle_code": "VH202401011234" }

# Step 2: Create driver separately
POST /api/drivers
{
    "school_id": 1,
    "user_id": 25,
    "license_number": "DL123456789",
    "license_expiry_date": "2027-06-15",
    "emergency_contact_name": "Jane Doe",
    "emergency_contact_phone": "+27712345678",
    "years_experience": 8
}
Response: { "id": 42 }

# Step 3: Assign driver to vehicle
PUT /api/drivers/42
{
    "vehicle_id": 5
}

# Step 4: Upload documents
POST /api/drivers/42/documents
{
    "document_type": "license",
    "file_path": "/uploads/license.pdf",
    "expiry_date": "2027-06-15"
}

# Step 5: Verify driver
PUT /api/drivers/42/verify
{
    "is_verified": true,
    "background_check_status": "approved"
}
```

---

## Files Modified

| File | Change |
|------|--------|
| `api/database/schema.sql` | Added route_code, vehicle_code, admission_code columns |
| `api/database/migration_fix_transport_codes.sql` | Migration script for adding columns |
| `api/controllers/TransportController.php` | Removed driver fields from createVehicle() |
| `DRIVER_MANAGEMENT_GUIDE.md` | NEW - Complete driver management documentation |

---

## Code Generators

### Generate Route Code
```php
private function generateCode() {
    $timestamp = microtime(true) * 10000;
    $random = mt_rand(1000, 9999);
    return 'TR' . substr((int)$timestamp, -8) . $random;
    // Example: TR20240119a1b2c3d4
}
```

### Generate Vehicle Code
```php
// Same as above but with 'VH' prefix
return 'VH' . substr((int)$timestamp, -8) . $random;
// Example: VH20240119a1b2c3d4
```

### Generate Admission Code
```php
// Same as above but with 'AD' prefix
return 'AD' . substr((int)$timestamp, -8) . $random;
// Example: AD20240119a1b2c3d4
```

---

## Migration Instructions

1. **Backup Database**
   ```bash
   mysqldump -u user -p database > backup_$(date +%s).sql
   ```

2. **Run Migration**
   ```bash
   mysql -u user -p database < api/database/migration_fix_transport_codes.sql
   ```

3. **Verify Columns Exist**
   ```sql
   DESCRIBE transport_routes;  -- Should show route_code
   DESCRIBE transport_vehicles;  -- Should show vehicle_code
   DESCRIBE admissions;  -- Should show admission_code
   ```

4. **Test Controllers**
   ```bash
   # Create route (should auto-generate route_code)
   # Create vehicle (should auto-generate vehicle_code)
   # Create admission (should auto-generate admission_code)
   ```

---

## Testing Checklist

- [ ] Route code generated when creating route
- [ ] Vehicle code generated when creating vehicle
- [ ] Admission code generated when creating admission
- [ ] Driver created via DriverController with all fields
- [ ] Driver documents uploaded and verified
- [ ] Driver assigned to vehicle
- [ ] Medical check recorded
- [ ] Incident recorded
- [ ] Performance metrics tracked
- [ ] Expired licenses/documents trigger alerts

---

## Production Readiness

| Item | Status |
|------|--------|
| Code columns added | ✅ DONE |
| Schema updated | ✅ DONE |
| Controllers fixed | ✅ DONE |
| Migration created | ✅ DONE |
| Documentation | ✅ DONE |
| Backward compatibility | ⚠️ REVIEW |
| Testing | ⏳ PENDING |

---

## Next Steps

1. Run migration on development database
2. Test all driver management endpoints
3. Update frontend to use new driver API
4. Create batch upload for existing drivers
5. Set up monitoring for expired documents
6. Create admin dashboard for driver management

