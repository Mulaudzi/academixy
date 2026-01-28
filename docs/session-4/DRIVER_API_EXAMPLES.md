# Driver Management - Complete API Examples

## Complete Driver Lifecycle

### 1. Register New Driver Account

**Prerequisite**: User account must exist first

```bash
# Create user account (if not already existing)
curl -X POST http://localhost/api/users/register \
  -H "Content-Type: application/json" \
  -d '{
    "email": "driver.john@school.com",
    "password": "SecurePass123!",
    "first_name": "John",
    "last_name": "Ndlela",
    "phone": "+27712345678",
    "school_id": 1
  }'
# Response: { "id": 42, "email": "driver.john@school.com" }
```

### 2. Register Driver Profile

```bash
curl -X POST http://localhost/api/drivers \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer {token}" \
  -d '{
    "school_id": 1,
    "user_id": 42,
    "license_number": "DL-2024-001234-ZA",
    "license_class": "C",
    "license_issue_date": "2020-06-15",
    "license_expiry_date": "2027-06-15",
    "license_country": "South Africa",
    "insurance_provider": "Santam Insurance",
    "insurance_policy_number": "POL-SA-12345678",
    "insurance_expiry_date": "2025-12-31",
    "blood_type": "O+",
    "emergency_contact_name": "Jane Ndlela",
    "emergency_contact_phone": "+27823456789",
    "emergency_contact_relationship": "Spouse",
    "employment_date": "2024-01-15",
    "employment_status": "active",
    "years_experience": 8,
    "notes": "Excellent record. Previous employer: XYZ Transport"
  }'

# Response:
# {
#   "success": true,
#   "message": "Driver created successfully",
#   "data": {
#     "id": 1,
#     "driver_code": "DRV20240119abc123",
#     "school_id": 1,
#     "user_id": 42
#   }
# }
```

### 3. Upload Driver License

```bash
curl -X POST http://localhost/api/drivers/1/documents \
  -H "Authorization: Bearer {token}" \
  -F "document_type=license" \
  -F "document_name=Driver License 2024" \
  -F "file=@/path/to/license.pdf" \
  -F "issue_date=2024-06-15" \
  -F "expiry_date=2027-06-15"

# Response:
# {
#   "success": true,
#   "message": "Document uploaded",
#   "data": { "id": 1 }
# }
```

### 4. Upload Insurance Certificate

```bash
curl -X POST http://localhost/api/drivers/1/documents \
  -H "Authorization: Bearer {token}" \
  -F "document_type=insurance" \
  -F "document_name=Santam Insurance Certificate" \
  -F "file=@/path/to/insurance.pdf" \
  -F "issue_date=2024-01-15" \
  -F "expiry_date=2025-01-15"
```

### 5. Verify Documents

```bash
# Admin verifies license
curl -X PUT http://localhost/api/drivers/1/documents/1/verify \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer {token}" \
  -d '{
    "verification_status": "approved",
    "verification_notes": "License verified and valid"
  }'

# Admin verifies insurance
curl -X PUT http://localhost/api/drivers/1/documents/2/verify \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer {token}" \
  -d '{
    "verification_status": "approved",
    "verification_notes": "Insurance policy verified and active"
  }'
```

### 6. Request Background Check

```bash
# Update driver status to pending background check
curl -X PUT http://localhost/api/drivers/1 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer {token}" \
  -d '{
    "background_check_status": "pending",
    "background_check_date": "2024-01-20"
  }'
```

### 7. Complete Medical Check

```bash
curl -X POST http://localhost/api/drivers/1/medical-checks \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer {token}" \
  -d '{
    "check_date": "2024-01-18",
    "next_check_due": "2025-01-18",
    "overall_status": "fit",
    "vision_test_status": "pass",
    "hearing_test_status": "pass",
    "physical_fitness_status": "pass",
    "notes": "Driver is medically fit to operate vehicles. No restrictions."
  }'

# Response:
# {
#   "success": true,
#   "message": "Medical check recorded",
#   "data": { "id": 1 }
# }
```

### 8. Approve Driver After Background Check

```bash
curl -X PUT http://localhost/api/drivers/1/verify \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer {token}" \
  -d '{
    "is_verified": true,
    "background_check_status": "approved"
  }'

# Response:
# {
#   "success": true,
#   "message": "Driver verification status updated"
# }
```

### 9. Get List of Available Drivers (for assignment)

```bash
curl -X GET "http://localhost/api/drivers/available?school_id=1" \
  -H "Authorization: Bearer {token}"

# Response:
# {
#   "success": true,
#   "data": [
#     {
#       "id": 1,
#       "name": "John Ndlela",
#       "email": "driver.john@school.com",
#       "license_number": "DL-2024-001234-ZA",
#       "license_expiry_date": "2027-06-15",
#       "employment_status": "active",
#       "is_verified": true
#     }
#   ]
# }
```

### 10. Create Vehicle

```bash
curl -X POST http://localhost/api/transport/vehicles \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer {token}" \
  -d '{
    "school_id": 1,
    "route_id": 3,
    "vehicle_number": "VH-SA-001",
    "vehicle_type": "bus",
    "capacity": 50,
    "insurance_expiry": "2025-12-31",
    "fitness_expiry": "2025-06-30",
    "gps_enabled": true,
    "status": "active"
  }'

# Response:
# {
#   "success": true,
#   "message": "Vehicle added successfully",
#   "data": {
#     "id": 5,
#     "vehicle_code": "VH20240119xyz789"
#   }
# }
```

### 11. Assign Driver to Vehicle

```bash
curl -X PUT http://localhost/api/drivers/1 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer {token}" \
  -d '{
    "vehicle_id": 5
  }'

# Response:
# {
#   "success": true,
#   "message": "Driver updated successfully"
# }
```

### 12. Record Incident

```bash
curl -X POST http://localhost/api/drivers/1/incidents \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer {token}" \
  -d '{
    "school_id": 1,
    "incident_type": "minor_collision",
    "severity": "minor",
    "description": "Minor fender bender at traffic light intersection",
    "incident_date": "2024-01-15",
    "incident_location": "Main Street & Oak Avenue",
    "student_involved": false,
    "parent_notified": false,
    "notes": "Other driver at fault. Driver reaction was appropriate."
  }'

# Response:
# {
#   "success": true,
#   "message": "Incident recorded",
#   "data": { "id": 1 }
# }
```

### 13. Get Driver Profile with Stats

```bash
curl -X GET http://localhost/api/drivers/1 \
  -H "Authorization: Bearer {token}"

# Response:
# {
#   "success": true,
#   "data": {
#     "id": 1,
#     "first_name": "John",
#     "last_name": "Ndlela",
#     "email": "driver.john@school.com",
#     "license_number": "DL-2024-001234-ZA",
#     "license_expiry_date": "2027-06-15",
#     "employment_status": "active",
#     "is_verified": true,
#     "vehicle_number": "VH-SA-001",
#     "total_docs": 5,
#     "approved_docs": 5,
#     "total_incidents": 1,
#     "open_incidents": 0,
#     "total_trips": 145,
#     "on_time_percentage": 98.5,
#     "ratings": 4.8
#   }
# }
```

### 14. Get Performance Dashboard

```bash
curl -X GET http://localhost/api/drivers/1/performance \
  -H "Authorization: Bearer {token}"

# Response:
# {
#   "success": true,
#   "data": {
#     "total_trips": 145,
#     "on_time_percentage": 98.5,
#     "completion_rate": 100,
#     "average_delay_minutes": 1.2,
#     "safety_score": 95,
#     "customer_rating": 4.8,
#     "incidents_this_month": 0,
#     "incidents_this_year": 1
#   }
# }
```

### 15. Update Driver Performance Rating

```bash
curl -X PUT http://localhost/api/drivers/1 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer {token}" \
  -d '{
    "on_time_percentage": 98.5,
    "ratings": 4.8,
    "notes": "Exceptional performance. Recommended for lead driver role."
  }'
```

### 16. Suspend Driver

```bash
curl -X PUT http://localhost/api/drivers/1 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer {token}" \
  -d '{
    "employment_status": "suspended",
    "notes": "Suspended pending investigation of incident #5"
  }'
```

### 17. Terminate Driver

```bash
curl -X PUT http://localhost/api/drivers/1 \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer {token}" \
  -d '{
    "employment_status": "terminated",
    "notes": "Terminated due to repeated safety violations"
  }'
```

### 18. List All Drivers (with pagination)

```bash
curl -X GET "http://localhost/api/drivers?school_id=1&page=1&limit=20&status=active" \
  -H "Authorization: Bearer {token}"

# Response:
# {
#   "success": true,
#   "data": {
#     "drivers": [
#       {
#         "id": 1,
#         "first_name": "John",
#         "last_name": "Ndlela",
#         "email": "driver.john@school.com",
#         "employment_status": "active",
#         "is_verified": true,
#         "vehicle_number": "VH-SA-001",
#         "pending_docs": 0,
#         "open_incidents": 0
#       }
#     ],
#     "pagination": {
#       "total": 5,
#       "page": 1,
#       "limit": 20,
#       "pages": 1
#     }
#   }
# }
```

### 19. Get Driver Documents

```bash
curl -X GET http://localhost/api/drivers/1/documents \
  -H "Authorization: Bearer {token}"

# Response:
# {
#   "success": true,
#   "data": [
#     {
#       "id": 1,
#       "document_type": "license",
#       "document_name": "Driver License 2024",
#       "verification_status": "approved",
#       "verified_at": "2024-01-18",
#       "expiry_date": "2027-06-15",
#       "file_path": "/uploads/drivers/DL-2024-001234.pdf"
#     },
#     {
#       "id": 2,
#       "document_type": "insurance",
#       "document_name": "Insurance Certificate",
#       "verification_status": "approved",
#       "verified_at": "2024-01-18",
#       "expiry_date": "2025-01-15",
#       "file_path": "/uploads/drivers/INS-2024-12345.pdf"
#     }
#   ]
# }
```

---

## Error Handling Examples

### Missing Required Field

```json
{
  "success": false,
  "message": "Field 'emergency_contact_phone' is required",
  "data": null,
  "code": 400
}
```

### Driver Not Found

```json
{
  "success": false,
  "message": "Driver not found",
  "data": null,
  "code": 404
}
```

### Insufficient Permissions

```json
{
  "success": false,
  "message": "Insufficient permissions to manage drivers",
  "data": null,
  "code": 403
}
```

### License Expired

```json
{
  "success": false,
  "message": "Driver license expired. Update required.",
  "data": {
    "field": "license_expiry_date",
    "value": "2023-06-15",
    "expired_days": 227
  },
  "code": 400
}
```

---

## Bulk Operations

### Bulk Upload Drivers from CSV

```bash
# drivers.csv
user_id,license_number,license_expiry_date,emergency_contact_name,emergency_contact_phone
42,DL-2024-001234-ZA,2027-06-15,Jane Ndlela,+27823456789
43,DL-2024-001235-ZA,2027-07-20,Sam Johnson,+27834567890
44,DL-2024-001236-ZA,2027-05-10,Mary Williams,+27845678901

curl -X POST http://localhost/api/drivers/bulk-import \
  -H "Authorization: Bearer {token}" \
  -F "file=@drivers.csv" \
  -F "school_id=1"

# Response:
# {
#   "success": true,
#   "message": "Bulk import completed",
#   "data": {
#     "total": 3,
#     "imported": 3,
#     "failed": 0,
#     "errors": []
#   }
# }
```

---

## Alerts & Notifications

### Check for Expiring Licenses (Automated)

```bash
curl -X GET "http://localhost/api/drivers/alerts?school_id=1&days_until_expiry=30" \
  -H "Authorization: Bearer {token}"

# Response:
# {
#   "success": true,
#   "data": {
#     "licenses_expiring_soon": [
#       {
#         "driver_id": 3,
#         "name": "Peter Smith",
#         "license_expiry_date": "2024-02-10",
#         "days_until_expiry": 22
#       }
#     ],
#     "insurance_expiring_soon": [...],
#     "medical_checks_due": [...]
#   }
# }
```

---

## Best Practices

1. **Always verify documents before assignment**
2. **Schedule medical checks annually**
3. **Monitor performance metrics regularly**
4. **Report incidents immediately**
5. **Keep license and insurance current**
6. **Use GPS tracking for accountability**
7. **Maintain emergency contact info**
8. **Document all interactions**
9. **Regular safety meetings**
10. **Background check expiry monitoring**

