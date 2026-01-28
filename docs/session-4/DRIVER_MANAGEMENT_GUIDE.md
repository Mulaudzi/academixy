# Driver Management - Complete Field Reference

## Critical Issue Found
When adding drivers, we were only capturing: driver_name, driver_phone, driver_license in the transport_vehicles table.

**CORRECT APPROACH**: Use the dedicated `drivers` table with full driver lifecycle management.

---

## Drivers Table - All Available Fields

### Personal Identification
- `id` - Auto-increment primary key
- `user_id` - Link to system users table (UNIQUE)
- `school_id` - Which school employs driver
- `first_name` - From linked user
- `last_name` - From linked user
- `email` - From linked user
- `phone` - Contact phone

### License Information
- `license_number` - Driver's license number (REQUIRED)
- `license_class` - License class (e.g., C, C1, D, DB) 
- `license_issue_date` - When license was issued
- `license_expiry_date` - License expiration (REQUIRED)
- `license_country` - Issuing country (default: South Africa)

### Insurance
- `insurance_provider` - Insurance company name
- `insurance_policy_number` - Policy number
- `insurance_expiry_date` - When insurance expires

### Emergency Contact
- `emergency_contact_name` - Name of emergency contact (REQUIRED)
- `emergency_contact_phone` - Phone number (REQUIRED)
- `emergency_contact_relationship` - Relation to driver

### Employment
- `employment_date` - Hire date (default: today)
- `employment_status` - ENUM: 'active', 'inactive', 'suspended', 'terminated' (default: active)
- `years_experience` - Years driving experience (default: 0)

### Health & Safety
- `blood_type` - Blood type for emergency (e.g., O+, A-, B+)
- `vehicle_id` - Currently assigned vehicle (can be NULL)

### Performance Tracking
- `total_trips` - Automatically counted trips (default: 0)
- `on_time_percentage` - On-time performance (default: 100)
- `safety_incidents` - Safety incidents count (default: 0)
- `ratings` - Performance rating 1-5 (default: 5)
- `current_location_latitude` - GPS tracking
- `current_location_longitude` - GPS tracking

### Verification
- `is_verified` - Has driver been verified? (default: false)
- `verified_by` - User who verified
- `verified_at` - When verification occurred
- `background_check_status` - ENUM: 'pending', 'approved', 'rejected', 'expired' (default: pending)
- `background_check_date` - Date check was done
- `background_check_expiry` - When check expires
- `notes` - Additional notes

### Audit
- `created_at` - When record created (auto)
- `updated_at` - When record last updated (auto)

---

## Related Tables for Driver Management

### driver_documents
Store all driver documents with verification workflow
- License copies
- Insurance certificates
- Background checks
- Medical certificates
- Training certificates
- ID documents
- Passports

**Status**: pending → approved/rejected/expired

### driver_medical_checks
Regular medical check history
- check_date
- next_check_due
- overall_status (fit, fit_with_restrictions, unfit)
- vision_test_status
- hearing_test_status
- physical_fitness_status
- notes

### driver_incidents
Record any incidents involving driver
- incident_type
- severity
- description
- incident_date
- student_involved (boolean)
- parent_notified (boolean)
- status (open, resolved, escalated)
- incident_location

### driver_performance_metrics
Track performance data
- on_time_percentage
- completion_rate
- average_delay
- safety_score
- customer_rating

### driver_training_records
Training history and certifications
- training_type
- training_date
- certification_expiry
- trainer_name
- score
- status

### driver_trips
Each trip's details
- schedule_id
- route_id
- vehicle_id
- school_id
- trip_date
- scheduled_departure
- actual_departure
- scheduled_arrival
- actual_arrival
- students_count
- status

---

## API Endpoints Needed

### Create Driver
```
POST /api/drivers
Body:
{
    "school_id": 1,
    "user_id": 25,
    "license_number": "DL123456789",
    "license_expiry_date": "2027-06-15",
    "license_class": "C",
    "license_issue_date": "2020-06-15",
    "license_country": "South Africa",
    "insurance_provider": "Santam",
    "insurance_policy_number": "POL-12345",
    "insurance_expiry_date": "2025-12-31",
    "blood_type": "O+",
    "emergency_contact_name": "John Doe",
    "emergency_contact_phone": "+27 71 234 5678",
    "emergency_contact_relationship": "Brother",
    "employment_date": "2024-01-15",
    "employment_status": "active",
    "years_experience": 8,
    "notes": "Excellent record, 8 years experience"
}
```

### Upload Driver Document
```
POST /api/drivers/{id}/documents
Body:
{
    "document_type": "license", // license, insurance, background_check, medical_certificate, training_certificate, emergency_card, id_document, passport
    "document_name": "Driver License - 2024",
    "file_path": "/uploads/drivers/DL123.pdf",
    "file_size": 256789,
    "mime_type": "application/pdf",
    "issue_date": "2024-01-15",
    "expiry_date": "2027-06-15"
}
```

### Record Medical Check
```
POST /api/drivers/{id}/medical-checks
Body:
{
    "check_date": "2024-12-15",
    "next_check_due": "2025-12-15",
    "overall_status": "fit",
    "vision_test_status": "pass",
    "hearing_test_status": "pass",
    "physical_fitness_status": "pass",
    "notes": "All clear, fit to drive"
}
```

### Record Incident
```
POST /api/drivers/{id}/incidents
Body:
{
    "school_id": 1,
    "incident_type": "near_miss",
    "severity": "minor",
    "description": "Nearly hit a pothole, no damage",
    "incident_date": "2024-12-15",
    "incident_location": "Main Street intersection",
    "student_involved": false,
    "parent_notified": false,
    "notes": "Driver reacted well, no safety risk"
}
```

### Verify Driver
```
PUT /api/drivers/{id}/verify
Body:
{
    "is_verified": true,
    "background_check_status": "approved"
}
```

### Update Driver Info
```
PUT /api/drivers/{id}
Body:
{
    "employment_status": "active",
    "years_experience": 9,
    "on_time_percentage": 98.5,
    "ratings": 4.8,
    // ... any other updatable field
}
```

### Assign Vehicle to Driver
```
PUT /api/drivers/{id}
Body:
{
    "vehicle_id": 5
}
```

### Get Available Drivers (for vehicle assignment)
```
GET /api/drivers/available?school_id=1
Returns drivers that are:
- Active employment status
- Verified
- Valid (non-expired) license
- Not yet assigned to a vehicle
```

---

## Migration Status

✅ `drivers` table exists with all fields
✅ `driver_documents` table exists
✅ `driver_medical_checks` table exists
✅ `driver_incidents` table exists
✅ `driver_performance_metrics` table exists
✅ `driver_training_records` table exists
✅ `driver_trips` table exists

---

## What Was Wrong in Original Code

### Transport Vehicle Table (Wrong Location)
The old code was storing driver info directly in `transport_vehicles`:
- ❌ driver_name
- ❌ driver_phone
- ❌ driver_license

### Should Use Drivers Table (Correct)
- ✅ Complete driver profile
- ✅ Document tracking
- ✅ Medical checks
- ✅ Incident history
- ✅ Performance metrics
- ✅ Verification workflow
- ✅ Training records

---

## Implementation Checklist

- [ ] Update TransportController to NOT insert driver data
- [ ] Ensure DriverController has all methods implemented
- [ ] Create proper API routes for driver management
- [ ] Add driver verification workflow
- [ ] Implement document upload system
- [ ] Create medical check scheduling
- [ ] Implement incident reporting
- [ ] Add performance tracking dashboard
- [ ] Create alerts for expired documents/licenses
- [ ] Add role-based access for driver management

