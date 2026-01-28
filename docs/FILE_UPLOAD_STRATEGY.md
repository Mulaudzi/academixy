# 📁 File Upload Strategy - Complete Guide

## Directory Structure

```
academixy/
├── public/                          # Served directly by web server
│   ├── uploads/                     # User-accessible files
│   │   ├── logos/                   # School logos
│   │   ├── profiles/                # Profile images
│   │   ├── library/                 # Library resources
│   │   └── documents/               # User documents
│   └── ...existing files
│
├── storage/                         # Private storage (not web-accessible)
│   ├── backups/                     # Database backups
│   ├── temp/                        # Temporary files
│   ├── logs/                        # Application logs
│   └── cache/                       # Cache files
│
├── api/
│   ├── upload/                      # Upload handler scripts
│   │   ├── logo-upload.php
│   │   ├── profile-upload.php
│   │   ├── document-upload.php
│   │   └── library-upload.php
│   └── ...existing files
│
└── ...rest of project
```

---

## 🎯 Why This Structure?

### `public/uploads/` (Web-Accessible)
✅ **Use for**: Files that users need to download/view
- School logos
- Profile images
- Library PDFs
- Shareable resources

✅ **How it works**: 
```
User accesses: https://academixy.com/public/uploads/logos/school-logo.png
```

✅ **Security**: 
- No PHP/executable files allowed
- Only images, PDFs, videos
- Whitelist file types

### `storage/` (Server-Only)
✅ **Use for**: Files that should NOT be publicly accessible
- Database backups
- Temporary uploads during processing
- Server logs
- Application cache

✅ **How it works**:
- Not accessible via web browser
- Can only be accessed programmatically via PHP
- Better security

---

## 📋 Create the Folder Structure

Run these commands to create the directories:

```bash
# Create public uploads folders
mkdir -p public/uploads/logos
mkdir -p public/uploads/profiles
mkdir -p public/uploads/library
mkdir -p public/uploads/documents

# Create storage folders
mkdir -p storage/backups
mkdir -p storage/temp
mkdir -p storage/logs
mkdir -p storage/cache

# Set proper permissions (Linux/Mac)
chmod -R 755 public/uploads
chmod -R 755 storage
chmod -R 775 storage/temp
chmod -R 775 storage/logs
```

Or use **Windows PowerShell**:

```powershell
# Create directories
New-Item -Path "public/uploads/logos" -ItemType Directory -Force
New-Item -Path "public/uploads/profiles" -ItemType Directory -Force
New-Item -Path "public/uploads/library" -ItemType Directory -Force
New-Item -Path "public/uploads/documents" -ItemType Directory -Force
New-Item -Path "storage/backups" -ItemType Directory -Force
New-Item -Path "storage/temp" -ItemType Directory -Force
New-Item -Path "storage/logs" -ItemType Directory -Force
New-Item -Path "storage/cache" -ItemType Directory -Force
```

---

## 🔐 Security Configuration

### 1. **Block PHP execution in upload folders**

**`.htaccess` file in `public/uploads/.htaccess`**:
```apache
<FilesMatch "\.php$">
    Deny from all
</FilesMatch>

# Also block other dangerous files
<FilesMatch "\.(phtml|php3|php4|php5|phps|pht|phar|phpt)$">
    Deny from all
</FilesMatch>
```

**Or for Nginx**, add to server block:
```nginx
location ~* /uploads/.*\.php$ {
    deny all;
}
```

### 2. **Add .gitignore to storage folder**

**`storage/.gitignore`**:
```
*
!.gitignore
```

**`public/uploads/.gitignore`**:
```
*
!.gitignore
```

This prevents accidental commits of uploaded files while keeping folders in git.

---

## 📤 How File Uploads Work

### Frontend (React Component)
```tsx
// In FileUpload.tsx
const handleUpload = async () => {
  const formData = new FormData();
  formData.append('file', selectedFile);
  formData.append('type', 'logo');  // or 'profile', 'library', etc.
  
  const response = await fetch('/api/upload/file', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${token}`
    },
    body: formData
  });
  
  const result = await response.json();
  console.log(result.file_path);  // /public/uploads/logos/xxx.png
};
```

### Backend (PHP Handler)
```php
// api/upload/file-upload.php

$uploadDir = __DIR__ . '/../../public/uploads/' . $_POST['type'] . '/';

// Validate file
$allowedTypes = ['image/jpeg', 'image/png', 'application/pdf'];
if (!in_array($_FILES['file']['type'], $allowedTypes)) {
    echo json_encode(['error' => 'Invalid file type']);
    exit;
}

// Generate unique filename
$filename = uniqid() . '_' . basename($_FILES['file']['name']);
$filepath = $uploadDir . $filename;

// Move file
if (move_uploaded_file($_FILES['file']['tmp_name'], $filepath)) {
    // Save to database
    $dbPath = '/public/uploads/' . $_POST['type'] . '/' . $filename;
    
    // Store in school_files or user_files table
    $sql = "INSERT INTO school_files (school_id, file_path, file_name, file_size) 
            VALUES (?, ?, ?, ?)";
    
    echo json_encode([
        'success' => true,
        'file_path' => $dbPath,
        'file_size' => filesize($filepath)
    ]);
} else {
    echo json_encode(['error' => 'Upload failed']);
}
```

---

## 📊 File Organization by Type

### School Logo
- **Path**: `public/uploads/logos/school-[school-id].png`
- **Max Size**: 5 MB
- **Formats**: PNG, JPG
- **Table**: `school_files`
- **Access**: Public (displayed on website)

### Profile Images
- **Path**: `public/uploads/profiles/user-[user-id].jpg`
- **Max Size**: 2 MB
- **Formats**: JPG, PNG
- **Table**: `user_files`
- **Access**: Public (shown in listings)

### Library Resources
- **Path**: `public/uploads/library/resource-[resource-id].pdf`
- **Max Size**: 50 MB
- **Formats**: PDF, PNG, JPG, MP4
- **Table**: `library_resources`
- **Access**: Restricted (grade/class-based)

### Documents
- **Path**: `storage/documents/upload-[id].pdf`
- **Max Size**: 25 MB
- **Formats**: PDF only
- **Table**: `user_document_uploads`
- **Access**: Private (verification workflow)

---

## 🚀 Implementation Steps

### Step 1: Create Directories
```bash
# Windows PowerShell
New-Item -Path "public/uploads/logos", "public/uploads/profiles", "public/uploads/library", "public/uploads/documents", "storage/backups", "storage/temp", "storage/logs", "storage/cache" -ItemType Directory -Force
```

### Step 2: Create Security Files
- Add `.htaccess` to `public/uploads/`
- Add `.gitignore` to `public/uploads/` and `storage/`

### Step 3: Create Upload Handler
Create `api/controllers/UploadController.php` (if not exists):

```php
<?php
namespace App\Controllers;

class UploadController {
    private $uploadDir = __DIR__ . '/../../public/uploads/';
    private $maxFileSize = 52428800; // 50 MB
    private $allowedTypes = [
        'logo' => ['image/jpeg', 'image/png'],
        'profile' => ['image/jpeg', 'image/png'],
        'document' => ['application/pdf'],
        'library' => ['application/pdf', 'image/jpeg', 'image/png', 'video/mp4']
    ];
    
    public function uploadFile($data) {
        $type = $data['type'] ?? 'document';
        
        if (!isset($_FILES['file'])) {
            return ['success' => false, 'error' => 'No file provided'];
        }
        
        $file = $_FILES['file'];
        
        // Validate
        if ($file['size'] > $this->maxFileSize) {
            return ['success' => false, 'error' => 'File too large'];
        }
        
        if (!in_array($file['type'], $this->allowedTypes[$type] ?? [])) {
            return ['success' => false, 'error' => 'Invalid file type'];
        }
        
        // Save
        $filename = uniqid() . '_' . basename($file['name']);
        $path = $this->uploadDir . $type . '/' . $filename;
        
        if (move_uploaded_file($file['tmp_name'], $path)) {
            return [
                'success' => true,
                'file_path' => '/public/uploads/' . $type . '/' . $filename,
                'file_size' => $file['size']
            ];
        }
        
        return ['success' => false, 'error' => 'Upload failed'];
    }
}
```

### Step 4: Add Route
In `api/routes/api.php`:

```php
'POST:upload/file' => fn($p) => (new UploadController())->uploadFile($p),
```

### Step 5: Test Upload
Use the FileUpload component at `/communications/files`

---

## 📝 .gitignore Rules

### `public/uploads/.gitignore`
```
# Ignore all files in uploads
*
!.gitignore
```

### `storage/.gitignore`
```
# Ignore all files in storage
*
!.gitignore
!logs/.gitignore
!backups/.gitignore
!temp/.gitignore
!cache/.gitignore
```

---

## 🔍 File Size Limits

Set in `php.ini`:
```ini
upload_max_filesize = 50M
post_max_size = 50M
```

Or in `.htaccess`:
```apache
php_value upload_max_filesize 50M
php_value post_max_size 50M
```

---

## 💾 Backup Strategy

### Database Backups
```bash
# Automatic daily backup
mysqldump -u user -p database > storage/backups/db_$(date +%Y%m%d).sql
```

### File Backups
```bash
# Backup uploads folder
tar -czf storage/backups/uploads_$(date +%Y%m%d).tar.gz public/uploads/
```

### Retention Policy
- Keep last 30 daily backups
- Keep last 12 monthly backups
- Auto-delete older files

---

## ✅ Quick Checklist

- [ ] Create all required directories
- [ ] Add .htaccess security files
- [ ] Add .gitignore to prevent commits
- [ ] Create UploadController.php
- [ ] Add upload routes to api.php
- [ ] Test file upload functionality
- [ ] Verify files are served correctly
- [ ] Set proper file permissions
- [ ] Configure backup schedule

---

**Status**: Ready to implement! Create directories and run Step 1 above.

