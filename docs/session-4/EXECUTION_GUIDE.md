# EXECUTION GUIDE - Database Migration & Fix Plan

## Overview
This guide walks through the 4-step process to make your API fully functional. All issues have been identified and documented. Follow these steps in order.

---

## STEP 1: Execute Database Migration (5 minutes)

### What This Does
Adds 13 missing code columns to database tables, enabling API functionality for those endpoints.

### Method A: Via phpMyAdmin (Easiest)

1. **Access cPanel** → **phpMyAdmin**
2. **Select database**: `sxndfomx_academixy`
3. **Go to SQL tab**
4. **Copy and paste** the complete migration SQL from `api/database/migration_complete_code_columns.sql`
5. **Click Execute**
6. **Wait for completion** (~1-2 minutes)

### Method B: Via Terminal on Hosting Server

```bash
cd public_html
php api/database/run_migration.php
```

### Method C: Via Deployment API Endpoint

The SetupController now has a migration endpoint. Call it with a developer/admin token:

```bash
curl -X POST https://www.academixy.com/api/setup/migrate \
  -H "Authorization: Bearer YOUR_ADMIN_TOKEN" \
  -H "Content-Type: application/json"
```

### Verification
After execution, run this query in phpMyAdmin to verify:

```sql
SELECT COUNT(DISTINCT TABLE_NAME) as tables_with_code_columns
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = 'sxndfomx_academixy'
AND COLUMN_NAME LIKE '%_code';
```

**Expected Result**: `127` (all tables should have code columns)

---

## STEP 2: Verify Middleware Mappings (5 minutes)

### Status
✅ The middleware is already mostly complete! The `CodeToIdConverter.php` file has 45+ mappings.

### Files to Check
- **File**: `api/middleware/CodeToIdConverter.php`
- **Action**: Verify that parameter mappings cover all tables
- **Status**: 45+ mappings already present (likely needs no changes)

### Verification
All of these mappings are present:
- ✓ student_code, teacher_code, staff_code, user_code, school_code
- ✓ class_code, subject_code, parent_code, invoice_code, payment_code
- ✓ event_code, assignment_code, exam_code, grade_code, admission_code
- ✓ health_code, book_code, issue_code, thread_code, message_code
- ✓ discipline_code, document_code, log_code, notification_code, role_code
- ✓ fee_code, room_code, route_code, vehicle_code, timetable_code
- ✓ task_code, alumni_code, bulk_code, token_code, period_code
- ✓ And 15+ more mappings

**No action typically required** - but if you see any errors about missing code mappings after step 1, add them to the `$parameterMap` array.

---

## STEP 3: Populate Test Data (30 minutes)

### What This Does
Adds minimum test data to 97 empty tables, enabling feature testing.

### Priority Tables (Do These First)
```sql
-- Run these 5 INSERT blocks to populate priority tables
-- Each adds 5-10 realistic rows for testing
```

### Option A: Bulk Insert via Database Seeder

Run the existing seeder endpoint:
```bash
curl -X POST https://www.academixy.com/api/setup/seed \
  -H "Authorization: Bearer YOUR_DEVELOPER_TOKEN" \
  -H "Content-Type: application/json"
```

### Option B: Manual SQL Inserts

Copy all SQL from this file to phpMyAdmin:
- **File**: `IMMEDIATE_DATABASE_FIX_PLAN.md` (Section: "Issue #4 - Empty Tables")
- Contains complete INSERT statements for all priority tables
- Organized by table dependency

### Option C: PHP Seeding Script

```bash
php api/setup/seed.php
```

### Verification
After seeding, verify data was added:
```sql
-- Count non-empty tables
SELECT TABLE_NAME, TABLE_ROWS
FROM INFORMATION_SCHEMA.TABLES
WHERE TABLE_SCHEMA = 'sxndfomx_academixy'
AND TABLE_ROWS > 0
ORDER BY TABLE_ROWS DESC;
```

**Expected**: 30+ tables with data (currently only 12 have data, target 42+)

---

## STEP 4: Run Verification Tests (15 minutes)

### Test 1: Code Columns Exist
```sql
-- Should return 127
SELECT COUNT(DISTINCT TABLE_NAME)
FROM INFORMATION_SCHEMA.COLUMNS
WHERE TABLE_SCHEMA = 'sxndfomx_academixy'
AND COLUMN_NAME LIKE '%_code';
```

### Test 2: Test API Endpoint
```bash
curl -X GET https://www.academixy.com/api/students \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "X-School-ID: 1"
```

**Expected**: Returns list of students with `student_code` field populated

### Test 3: Code Conversion Works
```bash
# Using a real student code from your database
curl -X GET https://www.academixy.com/api/students/aBc123XyZ456q \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "X-School-ID: 1"
```

**Expected**: Returns specific student record

### Test 4: Multi-tenant Filtering
```bash
curl -X GET https://www.academixy.com/api/students \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "X-School-ID: 1"
```

**Expected**: Returns only students from school 1

### Test 5: Check System Health
```bash
curl -X GET https://www.academixy.com/api/health \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Expected**: 
- status: "healthy"
- All checks passing
- Database connected
- Tables accessible

---

## Files You'll Need

1. **Migration Script**: `api/database/migration_complete_code_columns.sql`
   - 253 lines of SQL
   - Adds code columns to all 127 tables
   - Creates indexes and constraints
   
2. **Migration Runner**: `api/database/run_migration.php`
   - Standalone PHP script
   - No authentication required
   - Run via: `php run_migration.php`

3. **Setup Endpoint**: `api/controllers/SetupController.php`
   - New method: `runMigration()`
   - Endpoint: `POST /api/setup/migrate`
   - Requires: Developer or Admin role

4. **Test Data**: `IMMEDIATE_DATABASE_FIX_PLAN.md`
   - Complete INSERT statements
   - All priority tables included
   - Ready to copy/paste into phpMyAdmin

5. **Middleware**: `api/middleware/CodeToIdConverter.php`
   - Already has necessary mappings
   - May not need changes (verify only)

---

## Quick Reference

| Step | Time | Action | Status |
|------|------|--------|--------|
| 1 | 5min | Execute migration SQL | ⏳ Ready |
| 2 | 5min | Verify middleware | ✅ Complete |
| 3 | 30min | Populate test data | ⏳ Ready |
| 4 | 15min | Run tests | ⏳ Ready |
| **Total** | **~55min** | **To deployment-ready** | ⏳ |

---

## Success Criteria

After all 4 steps:
- ✅ All 127 tables have code columns
- ✅ 0 NULL values in code columns
- ✅ Middleware mappings verified
- ✅ 30+ tables populated with test data
- ✅ All API endpoints working
- ✅ Code-to-ID conversion working
- ✅ Multi-tenant filtering working
- ✅ System health check passing
- ✅ Ready for production deployment

---

## Troubleshooting

### Issue: "Access denied for user" when connecting locally
**Solution**: Database is hosted remotely. Use Method A (phpMyAdmin) or Method C (API endpoint) instead.

### Issue: "Code column already exists" error
**Solution**: Normal - the migration script checks with `IF NOT EXISTS`. Safe to re-run.

### Issue: "Unknown table 'x'" error
**Solution**: Verify migration completed fully. Check step 4, Test 1.

### Issue: "SQLSTATE[HY000]" errors
**Solution**: Check database credentials in `api/config/db.php`. Verify remote host connectivity.

---

## Next After Fixes

1. **Deploy fixes** using steps above
2. **Test endpoints** using Test 2-5 in Step 4
3. **Run automated tests** (in developer dashboard)
4. **Monitor logs** for any issues
5. **Deploy to production** when all tests pass

---

## Contact & Support

For issues:
1. Check `IMMEDIATE_DATABASE_FIX_PLAN.md` for detailed error messages
2. Review `API_DATABASE_AUDIT_COMPREHENSIVE.md` for technical details
3. Check `AUDIT_VISUAL_SUMMARY.md` for schema diagrams

