# ACADEMIXY SYSTEM FIX - EXECUTION INSTRUCTIONS

**Status**: Files Uploaded  
**Next Action**: Complete setup and run the fix

---

## ✅ UPLOAD STATUS

Files uploaded to: `ftp://ftp.academixy.com/www.academixy/api/`
- ✅ fix_and_verify_system.php
- ✅ post_fix_integration_test.php  
- ✅ diagnostic_server.php
- ✅ run_fix_web.php (Web interface - OPTIONAL)

---

## 🚀 CHOOSE YOUR EXECUTION METHOD

### **METHOD 1: Web Interface (EASIEST)**

1. Upload `api/run_fix_web.php` to your server via FTP
2. Access via browser:
   ```
   https://www.academixy.com/api/run_fix_web.php
   ```
3. Click buttons in order:
   - Step 1: Run Diagnostic
   - Step 2: Run System Fix
   - Step 3: Run Integration Tests

---

### **METHOD 2: SSH Command Line (FASTEST)**

SSH into your server and execute:

```bash
# Navigate to API directory
cd /home/sxndfomx/public_html/www.academixy/api
# or
cd /home/sxndfomx/www/academixy/api

# Run the fix (takes ~3-5 minutes)
php fix_and_verify_system.php

# Run verification tests
php post_fix_integration_test.php
```

---

### **METHOD 3: File Manager / cPanel Terminal**

1. Login to cPanel
2. Open Terminal or File Manager
3. Navigate to: `/public_html/www/academixy/api/`
4. Execute:
   ```bash
   php fix_and_verify_system.php
   ```

---

## 📋 WHAT THE SCRIPTS DO

### fix_and_verify_system.php (Main)
```
✓ Adds missing database columns
✓ Populates existing records with codes
✓ Fixes NULL student IDs
✓ Verifies data integrity
✓ Generates system_fix_report_*.json
Time: ~3-5 minutes
```

### post_fix_integration_test.php (Verification)
```
✓ Verifies all columns exist
✓ Checks all codes populated
✓ Validates code formats
✓ Tests relationships
✓ Generates integration_test_report_*.json
Time: ~2-3 minutes
Status: 25+ test cases
```

### run_fix_web.php (Web Interface)
```
✓ Click to run any script
✓ See output in browser
✓ No command line needed
✓ Simple menu interface
```

---

## 🎯 STEP-BY-STEP EXECUTION

### Step 1: Run Diagnostic (Optional but Recommended)
```bash
php diagnostic_server.php
```
This shows current system status before making changes.

### Step 2: Run Main Fix Script
```bash
php fix_and_verify_system.php
```

**Expected output**:
```
✓ Database Connected
✓ Applied: route_code column
✓ Applied: vehicle_code column
✓ Applied: admission_code column
✓ Generated 23 route codes
✓ Generated 15 vehicle codes
✓ Generated 8 admission codes
✓ Fixed 12 NULL student_ids
... more status lines ...
✓ Detailed report saved: system_fix_report_2024-01-19_14-30-45.json
```

### Step 3: Run Integration Tests
```bash
php post_fix_integration_test.php
```

**Expected result**:
```
✓ route_code column exists
✓ vehicle_code column exists
✓ admission_code column exists
✓ No NULL student_ids
✓ No NULL route_codes
✓ No NULL vehicle_codes
✓ No NULL admission_codes
... more test results ...
Passed: 25
Failed: 0
Pass Rate: 100%
✓ ALL TESTS PASSED - System is ready!
```

---

## 📊 EXPECTED RESULTS

After successful execution:

| Before | After |
|--------|-------|
| Student IDs = NULL | Student IDs = STU-2024-000001 |
| Creating routes = 500 error | Creating routes = Success |
| Creating vehicles = 500 error | Creating vehicles = Success |
| Creating admissions = 500 error | Creating admissions = Success |

---

## 📝 AFTER EXECUTION

### Download Generated Reports
From your server's `/public_html/www/academixy/` directory, download:
- `system_fix_report_*.json` 
- `integration_test_report_*.json`

### Review Reports
These JSON files contain:
- All fixes applied
- Any errors or warnings
- Data statistics
- Pass/fail status

### Test in Web UI
1. Login as Admin
2. Create a new student → verify student_id shows
3. Create a transport route → verify route_code shows
4. Create a vehicle → verify vehicle_code shows
5. Create an admission → verify admission_code shows

---

## ✅ VERIFICATION CHECKLIST

After running the scripts:

- [ ] No errors during script execution
- [ ] Reports generated successfully
- [ ] Integration tests show 100% pass
- [ ] Can create students with auto-generated student_id
- [ ] Can create routes with auto-generated route_code
- [ ] Can create vehicles with auto-generated vehicle_code
- [ ] Can create admissions with auto-generated admission_code
- [ ] Can delete records without errors
- [ ] Can export data with all fields
- [ ] All user roles can access data

---

## 🚨 TROUBLESHOOTING

### If Script Says "Database connection failed"
```
Reason: Database credentials incorrect or server down
Solution: Verify api/config/db.php has correct credentials
```

### If Script Says "Unknown column"
```
Reason: Column wasn't added to database
Solution: Manually add: ALTER TABLE table_name ADD COLUMN code VARCHAR(20);
```

### If Integration Tests Fail
```
Reason: Some fixes didn't apply correctly
Solution: Check the JSON report for specific errors
Re-run: php fix_and_verify_system.php again
```

### If Still Seeing 500 Errors
```
Reason: Controllers might have different issue
Solution: Check server error logs:
  /var/log/php-errors.log
  /var/log/apache2/error.log
  /var/log/mysql/error.log
```

---

## 🔍 SCRIPT FILE LOCATIONS

After uploading, scripts will be at:

```
/home/sxndfomx/public_html/www/academixy/api/
  ├── fix_and_verify_system.php
  ├── post_fix_integration_test.php
  ├── diagnostic_server.php
  ├── run_fix_web.php
  └── [other API files]
```

---

## 📞 NEED HELP?

1. Check error messages in JSON reports
2. Review server error logs
3. Verify FTP upload was successful
4. Confirm all 3 scripts uploaded
5. Try running diagnostic first: `php diagnostic_server.php`

---

## 🎯 NEXT ACTION

**Choose one execution method above and run it now!**

**Recommended**: SSH method (fastest, most reliable)

```bash
cd /home/sxndfomx/public_html/www/academixy/api
php fix_and_verify_system.php
php post_fix_integration_test.php
```

---

**Everything is ready. The system fix will be complete in ~1 hour including testing.**

