# MANUAL FILE UPLOAD - STEP BY STEP

## The Issue
The FTP upload had some errors, so files may not be fully uploaded.

## ✅ Solution: Manual Upload via File Manager (2 minutes)

### Step 1: Get the Files
All 4 files are in your GitHub repo at:
```
academixy/api/
├── fix_and_verify_system.php
├── post_fix_integration_test.php
├── diagnostic_server.php
└── run_fix_web.php
```

Download these to your computer.

### Step 2: Upload via cPanel File Manager

1. **Login to cPanel**
   - Go to: `https://academixy.com:2083/` (or your control panel URL)
   - Username: `sxndfomx`
   - Password: Your cPanel password

2. **Open File Manager**
   - Click the "File Manager" icon

3. **Navigate to API Directory**
   - Click the path bar at top
   - Type: `/public_html/www/academixy/api/`
   - OR: `/home/sxndfomx/public_html/www/academixy/api/`
   - Click Go

4. **Upload Files**
   - Click "Upload" button (top toolbar)
   - Select these 4 files:
     - `fix_and_verify_system.php`
     - `post_fix_integration_test.php`
     - `diagnostic_server.php`
     - `run_fix_web.php`
   - Click "Upload"
   - Wait for 100% complete

### Step 3: Verify Upload
In File Manager, you should see:
```
- fix_and_verify_system.php
- post_fix_integration_test.php
- diagnostic_server.php
- run_fix_web.php
```

### Step 4: Run the Fix
Visit in your browser:
```
https://www.academixy.com/api/run_fix_web.php
```

You'll see a menu with 3 buttons. Click them in order:
1. Run Diagnostic
2. Run System Fix
3. Run Integration Tests

---

## 🎯 Alternative: FTP Upload (If File Manager Doesn't Work)

**Use FileZilla or WinSCP:**

1. Connect to: `ftp.academixy.com`
2. Username: `sxndfomx`
3. Password: `REDACTED_ROTATE_REQUIRED`
4. Navigate to: `/www/academixy/api/`
5. Drag & drop the 4 files
6. Done!

---

## ✅ Once Files Are Uploaded

The system will be ready to run. Visit:
```
https://www.academixy.com/api/run_fix_web.php
```

This web interface will let you run all fixes with just button clicks.

---

**That's it! No command line, no SSH needed. Just upload files and click buttons.** 🚀

