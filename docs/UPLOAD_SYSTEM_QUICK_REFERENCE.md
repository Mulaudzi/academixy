# Hierarchical Upload System - Quick Reference

## What Was Changed

### 1. Database Migration
**File**: `api/database/migration_communications_system.sql`

**New Tables**:
- `uploaded_files` - Central file tracking with hierarchical paths
- `school_group_settings` - Multi-school management
- `user_entity_uploads` - Permission and quota tracking
- `file_access_logs` - Audit trail

### 2. Services
**New File**: `api/services/UploadPathService.php`

Manages:
- Hierarchical path generation
- File validation
- Quota management
- Access logging

### 3. Controllers
**Updated**: `api/controllers/UploadController.php`

Refactored with new methods:
- `uploadFile()` - Single file with hierarchy support
- `uploadMultiple()` - Batch upload
- `getEntityFiles()` - Retrieve by entity
- `getUserFiles()` - Retrieve user's files
- `deleteFile()` - Soft delete
- `downloadFile()` - Serve files
- `getUploadQuota()` - Quota info

### 4. API Routes
**Updated**: `api/routes/api.php`

**New Endpoints**:
```
POST   /api/uploads/file              - Upload single file
POST   /api/uploads/batch             - Upload multiple files
GET    /api/uploads/entity/{type}/{id} - Get entity files
GET    /api/uploads/user              - Get user's files
DELETE /api/uploads/{id}              - Delete file
GET    /api/uploads/download/{id}     - Download file
GET    /api/uploads/quota             - Get quota
GET    /api/uploads/structure         - Get structure info
```

### 5. Frontend Components
**Updated**: `src/pages/Communications/FileUpload.tsx`

New features:
- Drag-and-drop upload
- Multiple file support
- Upload progress tracking
- Entity type selection
- File category selection
- Access level control
- Directory structure visualization
- Comprehensive file management

## Directory Structure

```
uploads/
└── school_group_1/
    └── school_1/
        ├── school_documents/
        ├── students/
        │   └── {student_id}/
        │       ├── reports/
        │       ├── assignments/
        │       ├── exams/
        │       └── portfolio/
        ├── teachers/
        │   └── {teacher_id}/
        │       ├── resources/
        │       ├── assignments/
        │       └── exams/
        ├── classes/
        │   └── {class_id}/
        │       ├── assignments/
        │       ├── exams/
        │       └── resources/
        ├── assignments/
        │   └── {assignment_id}/
        │       └── submissions/
        └── [other categories...]

storage/
├── backups/
├── temp/
├── logs/
└── cache/
```

## How Multi-School Works

### Database Level
```sql
-- When school signs up for non-legacy package:
INSERT INTO school_group_settings (school_id, school_group_id)
VALUES (1, 'Primary');

-- All uploads go to:
-- uploads/Primary/1/...
```

### User Experience
- Users see single school interface
- Don't know files are in organized hierarchy
- Admin manages multiple schools transparently

### Admin Panel
- Can view all schools' organized files
- Easy to manage quotas per school
- Efficient backup/restore by school group

## API Usage Examples

### Upload Student Assignment
```javascript
const formData = new FormData();
formData.append('file', fileInput.files[0]);
formData.append('entity_type', 'student');
formData.append('entity_id', '42');
formData.append('file_category', 'assignment');
formData.append('access_level', 'school');

const response = await fetch('/api/uploads/file', {
  method: 'POST',
  body: formData,
  headers: {
    'Authorization': `Bearer ${token}`
  }
});

// Result path: uploads/Primary/1/students/42/assignments/{filename}
```

### Get All Files for Class
```javascript
const response = await fetch('/api/uploads/entity/class/99', {
  headers: {
    'Authorization': `Bearer ${token}`
  }
});

const files = await response.json();
// Returns all files in: uploads/Primary/1/classes/99/
```

### Download File
```javascript
const response = await fetch(`/api/uploads/download/123`, {
  headers: {
    'Authorization': `Bearer ${token}`
  }
});

// Browser downloads file with proper headers
```

## Security

✓ PHP execution blocked in uploads
✓ File type validation
✓ RBAC access control
✓ School isolation
✓ Private/public access levels
✓ Soft deletes maintain history
✓ Complete audit trail
✓ IP/user agent logging

## File Categories

- **profile** - Profile images
- **assignment** - Assignment materials
- **exam** - Exam papers
- **report** - Report cards
- **portfolio** - Portfolio items
- **resource** - Teaching resources
- **submission** - Student submissions
- **document** - General documents
- **school_document** - Administrative docs

## Entity Types

- **student** - Student uploads
- **teacher** - Teacher uploads
- **parent** - Parent uploads
- **staff** - Staff uploads
- **admin** - Admin uploads
- **class** - Class-level uploads
- **assignment** - Assignment submissions
- **school** - School-level documents

## Access Levels

- **private** - Only uploader
- **school** - All users in school
- **class** - Class members only
- **group** - Specific group
- **public** - Everyone (if enabled)

## Initialization

### Create Upload Directories
```bash
php api/scripts/initialize-uploads.php 1 "Primary"
```

### Database Migration
```bash
mysql -u root -p academixy < api/database/migration_communications_system.sql
```

### Clear Cache (if applicable)
```bash
rm -rf storage/cache/*
```

## Testing

### Test Upload
1. Go to Communications Hub
2. Click File Upload
3. Select entity type (Student)
4. Enter entity ID (42)
5. Select category (Portfolio)
6. Drag file or click select
7. Click Upload

### Verify Upload
```bash
# Check directory
ls -la public/uploads/Primary/1/students/42/portfolio/

# Check database
SELECT * FROM uploaded_files WHERE entity_type='student' AND entity_id=42;
```

### Test Access Levels
```javascript
// Private - only uploader can access
POST /api/uploads/file with access_level='private'

// School - all teachers can see
POST /api/uploads/file with access_level='school'
```

## Performance Tips

1. **Batch Upload**: Use `/api/uploads/batch` for multiple files
2. **Pagination**: Add `LIMIT` to large queries
3. **Caching**: Cache directory structures
4. **Cleanup**: Archive old files regularly
5. **Monitoring**: Check disk usage monthly

## Troubleshooting

### Upload Fails
- Check file size (max 50MB)
- Verify MIME type is allowed
- Check disk space
- Verify directory permissions (755)

### Can't Access File
- Verify school_id matches
- Check access_level
- Verify user ownership
- Check file exists

### Path Issues
- Verify school_group_id set
- Check path permissions
- Verify relative path
- Check symbolic links

## Next Steps

1. Run database migration
2. Run initialization script for each school
3. Test uploads via FileUpload component
4. Test API endpoints with Postman
5. Configure backups
6. Set up monitoring
7. Test multi-school workflows

---

**Last Updated**: January 18, 2026
**Status**: Ready for Integration Testing
