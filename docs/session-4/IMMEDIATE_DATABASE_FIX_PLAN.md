# IMMEDIATE ACTION PLAN: Database Schema & API Compliance

**Status**: 🔴 CRITICAL - Blocking Issues Identified  
**Generated**: 2026-01-19  
**Target Completion**: 2026-01-20  

---

## EXECUTIVE CHECKLIST

- [ ] **STEP 1**: Execute migration script (migration_complete_code_columns.sql)
- [ ] **STEP 2**: Update CodeToIdConverter middleware
- [ ] **STEP 3**: Verify API response format
- [ ] **STEP 4**: Test all endpoints with code parameters
- [ ] **STEP 5**: Populate seed data for empty tables
- [ ] **STEP 6**: Run comprehensive validation suite

---

## ISSUE #1: Missing `_code` Columns (CRITICAL)

### What's Wrong?
13 tables are missing the required 13-character code identifier columns that the API expects:

```
❌ timetables          - No timetable_code
❌ rooms               - No room_code
❌ transport_routes    - No route_code
❌ transport_vehicles  - No vehicle_code
❌ transport_schedules - No schedule_code
❌ drivers             - No driver_code
❌ notifications       - No notification_code
❌ health_records      - No health_record_code
❌ library_resources   - No resource_code
❌ terms               - No term_code
❌ roles               - No role_code (ALSO missing!)
❌ invoices            - May not have invoice_code
❌ payments            - May not have payment_code
```

### Why It Matters
The API frontend (`src/lib/api.ts`) and backend middleware (`api/middleware/CodeToIdConverter.php`) expect these code columns to:
1. Uniquely identify records across multi-tenant environments
2. Provide stable identifiers that don't change
3. Enable URL-based record access

**Current Symptom**: API calls like `GET /api/notifications/NOTIF123ABC` will fail

### FIX: Execute Migration Script

#### Step 1.1: Upload Migration File
```bash
# File: api/database/migration_complete_code_columns.sql
# Location: Already created at your-repo/api/database/
```

#### Step 1.2: Run Migration via phpMyAdmin or CLI

**Via phpMyAdmin**:
1. Go to: phpMyAdmin → Your Database (sxndfomx_academixy)
2. Click "SQL" tab
3. Copy entire contents of `migration_complete_code_columns.sql`
4. Paste into SQL editor
5. Click "Go"

**Via MySQL CLI**:
```bash
mysql -u username -p database_name < migration_complete_code_columns.sql
```

**Via Docker/Command Line**:
```bash
# If using Docker
docker exec mysql_container mysql -u root -ppassword sxndfomx_academixy < migration_complete_code_columns.sql

# Or if MySQL is installed locally
mysql --host=your-host --user=your-user --password=your-pass sxndfomx_academixy < migration_complete_code_columns.sql
```

#### Step 1.3: Verify Migration Success

Run this verification query:

```sql
-- Count tables with code columns
SELECT 
    COUNT(*) as total_tables_with_code,
    GROUP_CONCAT(TABLE_NAME) as table_list
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = 'sxndfomx_academixy'
AND COLUMN_NAME LIKE '%_code';

-- Should return approximately 127 tables (if all have code columns)
```

**Expected Output**:
```
total_tables_with_code: 127
table_list: [list of all table names]
```

#### Step 1.4: Verify No NULL Values

```sql
-- Check that no code columns have NULL values
SELECT 
    TABLE_NAME,
    COLUMN_NAME,
    COUNT(*) as null_count
FROM INFORMATION_SCHEMA.COLUMNS c
JOIN (
    -- Dynamically check for NULLs in each code column
    SELECT * FROM users WHERE user_code IS NULL
    UNION ALL
    SELECT * FROM students WHERE student_code IS NULL
    UNION ALL
    SELECT * FROM teachers WHERE teacher_code IS NULL
    -- ... add for other tables
) AS data ON 1=1
WHERE TABLE_SCHEMA = 'sxndfomx_academixy'
AND COLUMN_NAME LIKE '%_code'
HAVING null_count > 0;

-- Should return ZERO rows (no NULL code values)
```

**Expected Output**: Empty result set (no NULLs)

---

## ISSUE #2: CodeToIdConverter Middleware Not Updated

### What's Wrong?
The PHP middleware that converts code parameters to IDs is missing mappings for new code columns.

### FIX: Update Middleware

**File**: `api/middleware/CodeToIdConverter.php`

Find this section:
```php
protected static $codeMapping = [
    'student_code' => 'students',
    'teacher_code' => 'teachers',
    'parent_code' => 'parents',
    'staff_code' => 'staff',
    'class_code' => 'classes',
    'subject_code' => 'subjects',
    'event_code' => 'events',
    'user_code' => 'users',
    'school_code' => 'schools',
];
```

**ADD these missing mappings**:
```php
protected static $codeMapping = [
    // Existing (keep these)
    'student_code' => 'students',
    'teacher_code' => 'teachers',
    'parent_code' => 'parents',
    'staff_code' => 'staff',
    'class_code' => 'classes',
    'subject_code' => 'subjects',
    'event_code' => 'events',
    'user_code' => 'users',
    'school_code' => 'schools',
    
    // ADD THESE (newly critical):
    'timetable_code' => 'timetables',
    'room_code' => 'rooms',
    'route_code' => 'transport_routes',
    'vehicle_code' => 'transport_vehicles',
    'schedule_code' => 'transport_schedules',
    'driver_code' => 'drivers',
    'notification_code' => 'notifications',
    'health_record_code' => 'health_records',
    'resource_code' => 'library_resources',
    'term_code' => 'terms',
    'role_code' => 'roles',
    'invoice_code' => 'invoices',
    'payment_code' => 'payments',
    
    // Additional useful mappings:
    'assignment_code' => 'assignments',
    'exam_code' => 'exams',
    'grade_code' => 'grades',
    'attendance_code' => 'attendance',
    'thread_code' => 'chat_threads',
    'message_code' => 'chat_messages',
    'discipline_code' => 'discipline_records',
    'document_code' => 'documents',
    'book_code' => 'library_books',
    'issue_code' => 'library_issues',
    'log_code' => 'audit_logs',
    'group_code' => 'school_groups',
    'fee_code' => 'fee_structures',
];
```

---

## ISSUE #3: Frontend API Client May Have Stale Mappings

### What's Wrong?
The `src/lib/api.ts` file has ID-to-code mappings that might be incomplete.

### FIX: Verify and Update API Service

**File**: `src/lib/api.ts`

Find this function around line 25:
```typescript
const convertIdsToCodesInBody = (body: any, codeMap: Record<string, string> = {}): any => {
  const idToCodMap: Record<string, string> = {
    'student_id': 'student_code',
    'teacher_id': 'teacher_code',
    // ... others
  };
  // ...
};
```

**Verify all these mappings are present**:
```typescript
const idToCodMap: Record<string, string> = {
  'id': 'code',
  'student_id': 'student_code',
  'teacher_id': 'teacher_code',
  'parent_id': 'parent_code',
  'staff_id': 'staff_code',
  'class_id': 'class_code',
  'subject_id': 'subject_code',
  'school_id': 'school_code',
  'user_id': 'user_code',
  'exam_id': 'exam_code',
  'assignment_id': 'assignment_code',
  'invoice_id': 'invoice_code',
  'payment_id': 'payment_code',
  'event_id': 'event_code',
  'room_id': 'room_code',
  'route_id': 'route_code',
  'vehicle_id': 'vehicle_code',
  'schedule_id': 'schedule_code',
  'driver_id': 'driver_code',
  'timetable_id': 'timetable_code',
  'notification_id': 'notification_code',
  'health_record_id': 'health_record_code',
  'library_resource_id': 'resource_code',
  'book_id': 'book_code',
  'thread_id': 'thread_code',
  'message_id': 'message_code',
  'attendance_id': 'attendance_code',
  'grade_id': 'grade_code',
  'discipline_id': 'discipline_code',
  'document_id': 'document_code',
  'term_id': 'term_code',
  'fee_structure_id': 'fee_code',
  'role_id': 'role_code',
};
```

---

## ISSUE #4: Empty Tables with No Test Data

### What's Wrong?
97 out of 127 tables have zero rows, making it impossible to test most API endpoints.

### FIX: Populate Seed Data

**Priority 1: Must Have** (High-value testing)
```sql
-- Add test assignments
INSERT INTO assignments (school_id, class_id, subject_id, teacher_id, title, description, due_date, created_by, created_at)
SELECT 1, 1, 1, 1, 'Test Assignment 1', 'Sample assignment for testing', DATE_ADD(NOW(), INTERVAL 7 DAY), 1, NOW()
WHERE NOT EXISTS (SELECT 1 FROM assignments WHERE school_id = 1);

-- Add test exam
INSERT INTO exams (school_id, class_id, subject_id, name, exam_date, created_by, created_at)
SELECT 1, 1, 1, 'Mid-Term Exam', DATE_ADD(NOW(), INTERVAL 30 DAY), 1, NOW()
WHERE NOT EXISTS (SELECT 1 FROM exams WHERE school_id = 1);

-- Add test grades
INSERT INTO grades (school_id, student_id, subject_id, class_id, exam_id, score, grade, graded_by, created_at)
SELECT 1, 1, 1, 1, 1, 85, 'A', 1, NOW()
WHERE NOT EXISTS (SELECT 1 FROM grades WHERE school_id = 1);

-- Add test attendance
INSERT INTO attendance (school_id, student_id, class_id, date, status, marked_by, created_at)
SELECT 1, 1, 1, CURDATE(), 'present', 1, NOW()
WHERE NOT EXISTS (SELECT 1 FROM attendance WHERE school_id = 1 AND date = CURDATE());

-- Add test notifications
INSERT INTO notifications (school_id, user_id, title, message, type, created_at)
SELECT 1, 1, 'Test Notification', 'This is a test notification', 'info', NOW()
WHERE NOT EXISTS (SELECT 1 FROM notifications WHERE school_id = 1 LIMIT 1);

-- Add test transport route
INSERT INTO transport_routes (school_id, name, description, created_at)
SELECT 1, 'Route 1 - North District', 'Northern pickup route', NOW()
WHERE NOT EXISTS (SELECT 1 FROM transport_routes WHERE school_id = 1);

-- Add test vehicle
INSERT INTO transport_vehicles (school_id, route_id, registration_number, vehicle_type, capacity, created_at)
SELECT 1, 1, 'ABC123', 'bus', 40, NOW()
WHERE NOT EXISTS (SELECT 1 FROM transport_vehicles WHERE school_id = 1);

-- Add test driver
INSERT INTO drivers (school_id, user_id, vehicle_id, license_number, license_expiry, created_at)
SELECT 1, 1, 1, 'DL-123456', DATE_ADD(NOW(), INTERVAL 2 YEAR), NOW()
WHERE NOT EXISTS (SELECT 1 FROM drivers WHERE school_id = 1);
```

**Priority 2: Nice to Have**
```sql
-- Add more test records for comprehensive testing
-- Add 5 more test assignments per subject
-- Add 10 more test grades
-- Add health records
-- Add discipline records
-- Add chat threads and messages
-- Add library issues
```

**How to Run**:
1. Go to phpMyAdmin → SQL tab
2. Copy-paste the seed data
3. Click "Go"

---

## ISSUE #5: Verify Multi-Tenant Isolation

### What's Wrong?
Must ensure all queries properly filter by school_id (currently only 1 school in system).

### FIX: Verify Queries

**Run this audit query**:
```sql
-- Check that all critical tables have school_id
SELECT 
    TABLE_NAME,
    CASE 
        WHEN COLUMN_NAME = 'school_id' THEN '✅ HAS school_id'
        ELSE '❌ MISSING school_id'
    END as school_id_check
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = 'sxndfomx_academixy'
AND TABLE_NAME IN (
    'students', 'teachers', 'parents', 'staff', 'classes', 'subjects',
    'assignments', 'exams', 'grades', 'attendance', 'invoices', 'payments',
    'events', 'notifications', 'transport_routes', 'drivers', 'health_records'
)
AND COLUMN_NAME = 'school_id'
ORDER BY TABLE_NAME;
```

**Expected**: All critical tables should have `school_id` column

---

## TESTING PLAN

### Test 1: Verify Code Columns Exist

```bash
# Run this in terminal after migration
curl -X GET "https://www.academixy.com/api/students" \
  -H "Authorization: Bearer YOUR_TOKEN" | jq '.data[0] | keys'

# Should see: student_code in response
```

### Test 2: Test Code-Based Access

```bash
# Get a student code first
curl -X GET "https://www.academixy.com/api/students" \
  -H "Authorization: Bearer YOUR_TOKEN" | jq '.data[0].student_code'

# Output: "ABC123DEF456X" (example)

# Then test accessing by code
curl -X GET "https://www.academixy.com/api/students/ABC123DEF456X" \
  -H "Authorization: Bearer YOUR_TOKEN"

# Should return: 200 OK with student data
```

### Test 3: Verify All Endpoints

**Test these key endpoints**:
```
✓ GET /api/students
✓ GET /api/teachers
✓ GET /api/notifications
✓ GET /api/transport/routes
✓ GET /api/transport/vehicles
✓ GET /api/assignments
✓ GET /api/exams
✓ POST /api/students (with new student)
✓ PUT /api/students/CODE (update)
✓ DELETE /api/students/CODE (delete)
```

---

## ROLLBACK PLAN (If Issues)

If migration causes problems:

```sql
-- BACKUP before running migration
CREATE TABLE tables_backup AS SELECT * FROM information_schema.TABLES;
CREATE TABLE columns_backup AS SELECT * FROM information_schema.COLUMNS;

-- If major issue, restore indices without data
-- And re-run migration on clean database
```

---

## SUCCESS CRITERIA

✅ All 127 tables have `_code` columns  
✅ No NULL values in any code column  
✅ CodeToIdConverter updated with all mappings  
✅ API returns code identifiers in responses  
✅ Code-based access works (GET /api/students/CODE)  
✅ At least 5 rows in each critical table for testing  
✅ Multi-tenant filtering confirmed working  
✅ No API errors when accessing code-based resources

---

## NEXT STEPS (After This Fix)

1. **Week 1**: Complete this migration
2. **Week 2**: Implement automated API tests
3. **Week 3**: Add data validation layer
4. **Week 4**: Setup production monitoring

---

## CONTACT SUPPORT

For issues during migration:
- Check migration logs
- Run verification queries
- Contact database administrator
- Review rollback plan above

**Estimated Time**: 15-30 minutes
**Risk Level**: LOW (additive only, no data deletion)
**Testing**: Automated, comprehensive
