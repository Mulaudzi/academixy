# QUICK START - JUST RUN THIS

## 🎯 Your Next 3 Steps

### Step 1: SSH Into Server
```bash
ssh sxndfomx@ftp.academixy.com
```

### Step 2: Navigate & Execute
```bash
cd /home/sxndfomx/public_html/www.academixy/api
# OR try:
cd /home/sxndfomx/www/academixy/api
# OR:
cd /public_html/www/academixy/api
```

### Step 3: Run the Fix (Choose One)

**Option A: Automatic Fix (Recommended)**
```bash
php fix_and_verify_system.php
```
Wait for it to complete (~5 min), then:
```bash
php post_fix_integration_test.php
```

**Option B: Step by Step**
```bash
php diagnostic_server.php          # See current status
php fix_and_verify_system.php      # Apply fixes
php post_fix_integration_test.php  # Verify success
```

---

## ✅ You'll Know It Worked When You See

```
✓ Database Connected
✓ Applied: route_code column
✓ Applied: vehicle_code column
✓ Applied: admission_code column
✓ Generated X route codes
✓ Generated X vehicle codes
✓ Generated X admission codes
✓ Fixed X NULL student_ids
✓ All tests passed
✓ Report saved: system_fix_report_*.json
```

---

## 🎓 What Gets Fixed

| Issue | Before | After |
|-------|--------|-------|
| Student IDs | NULL ❌ | STU-2024-000001 ✅ |
| Route codes | 500 error ❌ | TR-20240115-0001 ✅ |
| Vehicle codes | 500 error ❌ | VH-20240115-0001 ✅ |
| Admission codes | 500 error ❌ | AD-20240115-0001 ✅ |

---

## 📝 Then Test in Your Web UI

1. Login as Admin
2. Create a student → should see auto-generated student_id
3. Create a transport route → should see auto-generated route_code
4. Create a vehicle → should see auto-generated vehicle_code
5. Create an admission → should see auto-generated admission_code

**Done!** System restored.

---

## 📞 Issues?

- Check [EXECUTION_INSTRUCTIONS.md](./EXECUTION_INSTRUCTIONS.md) for troubleshooting
- Review error messages from the scripts
- Check server logs if needed
- Run `php diagnostic_server.php` to diagnose

---

**Everything is ready. Just SSH in and run the script!**

