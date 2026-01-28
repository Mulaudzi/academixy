# Hierarchical File Upload System - Complete Implementation Guide

## Overview

This document outlines the new hierarchical file upload system for Academixy, organized by school groups, individual schools, entity types, and file categories.

## Architecture

### Directory Structure

```
public/uploads/
└── {school_group_id}/           # e.g., "Primary", "Secondary", "JHS"
    └── {school_id}/
        ├── school_documents/        # School-level documents
        │
        ├── students/
        │   └── {student_id}/
        │       ├── reports/         # Report cards, transcripts
        │       ├── assignments/     # Assignment submissions
        │       ├── exams/          # Exam papers, results
        │       └── portfolio/      # General portfolio items
        │
        ├── teachers/
        │   └── {teacher_id}/
        │       ├── resources/      # Teaching materials
        │       ├── assignments/    # Created assignments
        │       └── exams/         # Created exam papers
        │
        ├── parents/
        │   └── {parent_id}/
        │       └── [documents]/    # Parent-uploaded documents
        │
        ├── staff/
        │   └── {staff_id}/
        │       └── [documents]/    # Staff documents
        │
        ├── admin/
        │   └── [administrative files]
        │
        ├── classes/
        │   └── {class_id}/
        │       ├── assignments/    # Class assignments
        │       ├── exams/         # Class exams
        │       └── resources/     # Shared resources
        │
        ├── assignments/
        │   └── {assignment_id}/
        │       └── submissions/    # Student submissions
        │
        ├── exams/
        │   └── {exam_id}/
        │       └── [exam materials]/
        │
        └── resources/
            └── [shared library resources]/

storage/                           # Server-only (NOT accessible via web)
├── backups/                        # Database backups
├── temp/                          # Temporary files
├── logs/                          # Application logs
└── cache/                         # Cache files
```

### Database Schema

#### Main Tables

1. **uploaded_files**
   - Central tracking table for all uploads
   - Tracks: file path, ownership, access level, verification status
   - Soft deletes via `deleted_at` timestamp
   - Supports multi-school isolation via `school_id`

2. **school_group_settings**
   - Maps schools to school groups
   - Enables multi-school management while users see single school
   - Stores upload base path configuration

3. **user_entity_uploads**
   - Defines upload permissions per user-entity relationship
   - Tracks upload limits and usage quotas
   - Prevents unauthorized uploads

4. **file_access_logs**
   - Complete audit trail of all file operations
   - Tracks downloads, uploads, deletions, verifications
   - Includes IP address and user agent for security

5. **shared_folders**
   - Manages class/assignment/exam shared spaces
   - Defines folder structure and permissions

## API Endpoints

### New Hierarchical Endpoints

#### Upload Single File
```
POST /api/uploads/file
Headers: Authorization: Bearer {token}
Content-Type: multipart/form-data

Parameters:
- file (required): The file to upload
- entity_type (required): student|teacher|parent|staff|admin|class|assignment|school
- entity_id (required): ID of the entity
- file_category (required): profile|assignment|exam|report|portfolio|resource|submission|document
- access_level (optional): private|school|class|group|public (default: private)
```

#### Upload Multiple Files
```
POST /api/uploads/batch
Headers: Authorization: Bearer {token}
Content-Type: multipart/form-data

Parameters: Same as single file upload, but with multiple files
```

#### Get Entity's Files
```
GET /api/uploads/entity/{entity_type}/{entity_id}?file_category={category}
Headers: Authorization: Bearer {token}

Returns: Array of files for the entity
```

#### Get User's Files
```
GET /api/uploads/user?entity_type={type}&file_category={category}
Headers: Authorization: Bearer {token}

Returns: All files uploaded by the current user
```

#### Delete File (Soft Delete)
```
DELETE /api/uploads/{file_id}
Headers: Authorization: Bearer {token}

Returns: Success message
```

#### Download File
```
GET /api/uploads/download/{file_id}
Headers: Authorization: Bearer {token}

Returns: File binary data with appropriate headers
```

#### Get Upload Quota
```
GET /api/uploads/quota
Headers: Authorization: Bearer {token}

Returns: Upload limits and usage statistics
```

#### Get Directory Structure
```
GET /api/uploads/structure
Headers: Authorization: Bearer {token}

Returns: Directory structure information
```

## File Categories

Each category corresponds to a specific upload folder structure:

- **profile**: Profile pictures (students, teachers, parents, staff)
- **assignment**: Assignment submissions and materials
- **exam**: Exam papers and results
- **report**: Report cards and transcripts
- **portfolio**: General portfolio items
- **resource**: Teaching and learning resources
- **submission**: Student submission for assignments/projects
- **document**: General documents
- **school_document**: School-level administrative documents

## Implementation Details

### Services

#### UploadPathService (`api/services/UploadPathService.php`)

Main service for managing hierarchical upload paths.

**Key Methods:**

```php
// Get upload path for specific entity
getUploadPath($schoolId, $entityType, $entityId, $fileCategory, $schoolGroupId)

// Create directories if they don't exist
ensureDirectoryExists($path)

// Generate unique filename
generateFilename($originalFilename)

// Validate file before upload
validateFile($filename, $fileSize, $mimeType)

// Save file metadata to database
saveFileMetadata(...)

// Get user's files
getUserFiles($userId, $schoolId, $entityType, $fileCategory)

// Get entity's files
getEntityFiles($schoolId, $entityType, $entityId, $fileCategory)

// Soft delete file
deleteFile($fileId, $userId)

// Log file access
logFileAccess($fileId, $userId, $schoolId, $action, $ipAddress, $userAgent)

// Get/update upload quotas
getUploadQuota($userId)
updateUploadQuota($userId, $addedMb)

// Generate file URL
getFileUrl($relativePath)
```

### Controllers

#### UploadController (`api/controllers/UploadController.php`)

**Main Methods:**

```php
uploadFile($params)              // Upload single file with validation
uploadMultiple($params)           // Batch upload multiple files
getEntityFiles($params)           // Retrieve entity's files
getUserFiles($params)             // Retrieve user's uploaded files
deleteFile($fileId)               // Soft delete file
downloadFile($fileId)             // Serve file for download
getUploadQuota($params)           // Get upload limits
getDirectoryStructure($params)    // Get structure info
```

### Frontend Components

#### FileUpload Component (`src/pages/Communications/FileUpload.tsx`)

Features:
- Drag-and-drop file selection
- Multiple file upload
- Upload progress tracking
- File category selection
- Entity type configuration
- Access level control
- Directory structure visualization
- Uploaded files list with download/delete actions
- File verification status display

**State Management:**
- `uploadedFiles`: Array of uploaded files
- `uploadProgress`: Upload progress for each file
- `selectedFiles`: Files pending upload
- `entityType, entityId`: Current upload target
- `fileCategory, accessLevel`: Upload configuration

## Security Features

1. **File Validation**
   - MIME type checking
   - Extension blacklisting (PHP, EXE, COM, etc.)
   - File size limits (50MB max)
   - Unique filename generation (prevents collisions)

2. **Access Control**
   - RBAC middleware on all endpoints
   - School isolation via `school_id`
   - Private/public/class access levels
   - User ownership verification

3. **Server Security**
   - `.htaccess` blocks PHP execution in uploads
   - Private storage folder prevents direct access
   - Soft deletes maintain audit trail

4. **Audit Trail**
   - All operations logged in `file_access_logs`
   - IP address and user agent tracking
   - Verification tracking
   - Timestamp on all records

## Multi-School Management Strategy

### User Experience
- Users see and manage a single school interface
- Upload paths are automatically organized by school group

### Admin Experience
- Can view all schools' files via admin panel
- Can manage quotas and access levels across schools
- Directory structure ensures efficient organization

### Configuration
```php
// In school_group_settings table:
- school_id: 1
- school_group_id: "Primary"
- is_multi_school_enabled: true
- upload_base_path: /public/uploads/Primary/
```

## File Organization Examples

### Student Uploading Assignment
```
POST /api/uploads/file
- entity_type: student
- entity_id: 42
- file_category: assignment
- access_level: school (teacher can see)

Path: uploads/Primary/1/students/42/assignments/{filename}
Database: uploaded_files with entity_type='student', entity_id=42
```

### Teacher Creating Resource
```
POST /api/uploads/file
- entity_type: teacher
- entity_id: 15
- file_category: resource
- access_level: class

Path: uploads/Primary/1/teachers/15/resources/{filename}
Database: uploaded_files with access_level='class'
```

### Class Assignment Submissions
```
POST /api/uploads/file
- entity_type: assignment
- entity_id: 99
- file_category: submission
- access_level: school

Path: uploads/Primary/1/assignments/99/submissions/{filename}
Database: uploaded_files with entity_type='assignment'
Teacher can retrieve all submissions: GET /api/uploads/entity/assignment/99
```

## Quota Management

### Default Quotas
- Students: 500 MB total
- Teachers: 2 GB total
- Admin: Unlimited

### Tracking
```sql
SELECT * FROM user_entity_uploads 
WHERE user_id = ? AND entity_type = 'student'
-- Returns: upload_limit_mb (500), total_uploaded_mb (current)
```

### Enforcement
- Checked before upload
- Updated after successful upload
- Soft limit (warning at 80%)
- Hard limit (blocks at 100%)

## Implementation Checklist

- [x] Database migration with new tables
- [x] UploadPathService for path management
- [x] UploadController with hierarchical logic
- [x] API routes for new endpoints
- [x] FileUpload component with UI
- [ ] Directory initialization script
- [ ] .htaccess security configuration
- [ ] Frontend integration with other components
- [ ] Admin panel for quota management
- [ ] Backup strategy for stored files
- [ ] Performance optimization (caching)
- [ ] Testing suite

## Performance Considerations

1. **Indexing**
   - Index on `school_id` for school-wide queries
   - Index on `entity_type, entity_id` for entity queries
   - Index on `created_at` for date filtering
   - Index on `relative_path` for file lookup

2. **Query Optimization**
   - Use `LIMIT` for large result sets
   - Cache directory structure
   - Lazy load file lists

3. **Storage Optimization**
   - Regular backup cleanup
   - Archive old files to storage/
   - Monitor disk usage

## Troubleshooting

### Files Not Uploading
1. Check file size (max 50MB)
2. Verify MIME type is allowed
3. Check disk space available
4. Verify directory permissions (755)

### Can't Access Uploaded Files
1. Verify school_id matches
2. Check access_level permissions
3. Verify user ownership
4. Check file exists on disk

### Path Issues
1. Verify school_group_id is set
2. Check path permissions
3. Verify relative path is correct
4. Check symbolic links

## Future Enhancements

1. **Compression**: Auto-compress PDFs, images
2. **Caching**: Cache frequently accessed files
3. **CDN Integration**: Serve files from CDN
4. **Virus Scanning**: Integrate antivirus check
5. **OCR**: Extract text from documents
6. **Versioning**: Keep file version history
7. **Collaboration**: Real-time co-editing
8. **Export**: Bulk export by category/date

---

**Last Updated**: January 18, 2026
**Status**: Ready for Integration Testing
