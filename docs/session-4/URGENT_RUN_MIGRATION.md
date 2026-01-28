# URGENT: Run Database Migration

## The Problem
Backend code is deployed but database migration hasn't been run. This is why:
- POST endpoints return 500 errors
- Code generation not working
- Frontend CREATE buttons fail

## The Solution: 3 Steps

### Step 1: Locate Migration File
```
File: /api/database/migration_complete_code_columns.sql
Size: ~253 lines
Purpose: Adds _code columns to all database tables
```

### Step 2: Run Migration
Choose ONE method:

#### Method A: Via SQL Command Line (FASTEST)
```bash
mysql -u sxndfomx_academixy -p sxndfomx_academixy < migration_complete_code_columns.sql
```

Then enter password: `AcademixyFromIeosuia2026`

#### Method B: Via phpMyAdmin (if available)
1. Open phpmyadmin
2. Select database: `sxndfomx_academixy`
3. Click "Import" tab
4. Choose file: `migration_complete_code_columns.sql`
5. Click "Import" button

#### Method C: Via PHP Script
```bash
php /api/database/run_migration.php
```

### Step 3: Verify Migration
```sql
-- Check if columns now exist
SHOW COLUMNS FROM admissions LIKE '%code%';
SHOW COLUMNS FROM invoices LIKE '%code%';
SHOW COLUMNS FROM payments LIKE '%code%';
SHOW COLUMNS FROM payroll_records LIKE '%code%';
```

Should show:
- admissions_code
- invoice_code  
- payment_code
- payroll_code
- (plus 18+ other code columns)

## What Gets Added
The migration will:
- Add `_code` columns (VARCHAR 13, UNIQUE, NOT NULL) to 22 tables
- Create indexes for fast lookup
- Generate codes for existing records
- Create MySQL function for future code generation

## Time Required
- Execution: ~5 minutes
- Verification: ~1 minute
- **Total: ~6 minutes**

## After Migration
✅ All POST endpoints will work  
✅ Code generation will function  
✅ Frontend CREATE buttons will work  
✅ Test suite should pass  

## Questions?
Check the detailed report: [COMPREHENSIVE_TEST_REPORT.md](COMPREHENSIVE_TEST_REPORT.md)
