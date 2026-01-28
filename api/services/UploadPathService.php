<?php
/**
 * Upload Path Service
 * Manages hierarchical upload directory structure
 * 
 * Structure:
 * uploads/
 *   └── {school_group}/
 *       └── {school_id}/
 *           ├── school_documents/
 *           ├── students/
 *           │   └── {student_id}/
 *           │       ├── reports/
 *           │       ├── assignments/
 *           │       └── portfolio/
 *           ├── parents/
 *           │   └── {parent_id}/
 *           ├── teachers/
 *           │   └── {teacher_id}/
 *           │       ├── resources/
 *           │       ├── assignments/
 *           │       └── exams/
 *           ├── staff/
 *           │   └── {staff_id}/
 *           ├── admin/
 *           ├── classes/
 *           │   └── {class_id}/
 *           │       ├── assignments/
 *           │       ├── exams/
 *           │       └── resources/
 *           ├── assignments/
 *           │   └── {assignment_id}/
 *           │       └── submissions/
 *           ├── exams/
 *           └── resources/
 */

class UploadPathService {
    private $baseUploadPath;
    private $db;
    private $maxFileSize = 52428800; // 50MB
    private $allowedMimeTypes = [
        'image/jpeg',
        'image/png',
        'image/gif',
        'image/webp',
        'application/pdf',
        'application/msword',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.ms-excel',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/plain',
        'video/mp4',
        'video/mpeg',
        'audio/mpeg',
        'audio/wav'
    ];

    public function __construct($db) {
        $this->db = $db;
        $this->baseUploadPath = __DIR__ . '/../../public/uploads';
    }

    /**
     * Get the complete path for uploading a file
     */
    public function getUploadPath($schoolId, $entityType, $entityId, $fileCategory, $schoolGroupId = null) {
        // Get or create school group designation
        if (!$schoolGroupId) {
            $schoolGroupId = $this->getSchoolGroupId($schoolId);
        }

        $path = $this->baseUploadPath . DIRECTORY_SEPARATOR . $schoolGroupId . DIRECTORY_SEPARATOR . $schoolId;

        switch ($entityType) {
            case 'student':
                $path .= DIRECTORY_SEPARATOR . 'students' . DIRECTORY_SEPARATOR . $entityId;
                if ($fileCategory === 'assignment') {
                    $path .= DIRECTORY_SEPARATOR . 'assignments';
                } elseif ($fileCategory === 'exam') {
                    $path .= DIRECTORY_SEPARATOR . 'exams';
                } elseif ($fileCategory === 'report') {
                    $path .= DIRECTORY_SEPARATOR . 'reports';
                } else {
                    $path .= DIRECTORY_SEPARATOR . 'portfolio';
                }
                break;

            case 'teacher':
                $path .= DIRECTORY_SEPARATOR . 'teachers' . DIRECTORY_SEPARATOR . $entityId;
                if ($fileCategory === 'resource') {
                    $path .= DIRECTORY_SEPARATOR . 'resources';
                } elseif ($fileCategory === 'assignment') {
                    $path .= DIRECTORY_SEPARATOR . 'assignments';
                } else {
                    $path .= DIRECTORY_SEPARATOR . 'exams';
                }
                break;

            case 'parent':
                $path .= DIRECTORY_SEPARATOR . 'parents' . DIRECTORY_SEPARATOR . $entityId;
                break;

            case 'staff':
                $path .= DIRECTORY_SEPARATOR . 'staff' . DIRECTORY_SEPARATOR . $entityId;
                break;

            case 'admin':
                $path .= DIRECTORY_SEPARATOR . 'admin';
                break;

            case 'class':
                $path .= DIRECTORY_SEPARATOR . 'classes' . DIRECTORY_SEPARATOR . $entityId;
                if ($fileCategory === 'assignment') {
                    $path .= DIRECTORY_SEPARATOR . 'assignments';
                } elseif ($fileCategory === 'exam') {
                    $path .= DIRECTORY_SEPARATOR . 'exams';
                } else {
                    $path .= DIRECTORY_SEPARATOR . 'resources';
                }
                break;

            case 'assignment':
                $path .= DIRECTORY_SEPARATOR . 'assignments' . DIRECTORY_SEPARATOR . $entityId . DIRECTORY_SEPARATOR . 'submissions';
                break;

            case 'exam':
                $path .= DIRECTORY_SEPARATOR . 'exams' . DIRECTORY_SEPARATOR . $entityId;
                break;

            case 'school':
                $path .= DIRECTORY_SEPARATOR . 'school_documents';
                break;

            default:
                $path .= DIRECTORY_SEPARATOR . 'documents';
        }

        return $path;
    }

    /**
     * Get relative path for database storage
     */
    public function getRelativePath($uploadPath, $filename) {
        $fullPath = $uploadPath . DIRECTORY_SEPARATOR . $filename;
        return str_replace($this->baseUploadPath . DIRECTORY_SEPARATOR, '', $fullPath);
    }

    /**
     * Create nested directories if they don't exist
     */
    public function ensureDirectoryExists($path) {
        if (!is_dir($path)) {
            if (!mkdir($path, 0755, true)) {
                throw new Exception("Failed to create directory: $path");
            }
        }
        return $path;
    }

    /**
     * Get school group ID (Primary, Secondary, JHS, etc.)
     */
    private function getSchoolGroupId($schoolId) {
        // Try to get from settings
        $query = "SELECT school_group_id FROM school_group_settings WHERE school_id = ?";
        $result = $this->db->prepare($query);
        $result->execute([$schoolId]);
        $row = $result->fetch(PDO::FETCH_ASSOC);

        if ($row && $row['school_group_id']) {
            return $row['school_group_id'];
        }

        // Get from schools table metadata or use a default
        // For now, use school type if available, otherwise 'default'
        return 'school_group_' . $schoolId;
    }

    /**
     * Generate unique filename
     */
    public function generateFilename($originalFilename) {
        $info = pathinfo($originalFilename);
        $extension = strtolower($info['extension']);
        $name = preg_replace('/[^A-Za-z0-9_-]/', '_', $info['filename']);
        return $name . '_' . uniqid() . '.' . $extension;
    }

    /**
     * Validate file before upload
     */
    public function validateFile($filename, $fileSize, $mimeType) {
        $errors = [];

        // Check file size
        if ($fileSize > $this->maxFileSize) {
            $errors[] = 'File size exceeds maximum of 50MB';
        }

        // Check MIME type
        if (!in_array($mimeType, $this->allowedMimeTypes)) {
            $errors[] = 'File type not allowed: ' . $mimeType;
        }

        // Check extension safety
        $extension = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
        $dangerousExtensions = ['php', 'php3', 'php4', 'php5', 'phtml', 'phar', 'pht', 'phpt', 'exe', 'com', 'bat', 'cmd', 'sh'];
        if (in_array($extension, $dangerousExtensions)) {
            $errors[] = 'File extension not allowed: .' . $extension;
        }

        return $errors;
    }

    /**
     * Save file metadata to database
     */
    public function saveFileMetadata($schoolId, $userId, $entityType, $entityId, $fileCategory, 
                                     $filename, $relativePath, $fileSize, $mimeType, $accessLevel = 'private') {
        $query = "INSERT INTO uploaded_files (
            school_id, user_id, entity_type, entity_id, file_category,
            file_name, file_path, relative_path, file_size, mime_type,
            access_level, uploaded_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())";

        $stmt = $this->db->prepare($query);
        $fullPath = $this->baseUploadPath . DIRECTORY_SEPARATOR . $relativePath;
        
        return $stmt->execute([
            $schoolId,
            $userId,
            $entityType,
            $entityId,
            $fileCategory,
            $filename,
            $fullPath,
            $relativePath,
            $fileSize,
            $mimeType,
            $accessLevel,
            $userId
        ]);
    }

    /**
     * Get user's uploaded files
     */
    public function getUserFiles($userId, $schoolId, $entityType = null, $fileCategory = null) {
        $query = "SELECT * FROM uploaded_files 
                  WHERE user_id = ? AND school_id = ? AND deleted_at IS NULL";
        $params = [$userId, $schoolId];

        if ($entityType) {
            $query .= " AND entity_type = ?";
            $params[] = $entityType;
        }

        if ($fileCategory) {
            $query .= " AND file_category = ?";
            $params[] = $fileCategory;
        }

        $query .= " ORDER BY created_at DESC";

        $stmt = $this->db->prepare($query);
        $stmt->execute($params);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Get entity's files (e.g., all files for a student)
     */
    public function getEntityFiles($schoolId, $entityType, $entityId, $fileCategory = null) {
        $query = "SELECT * FROM uploaded_files 
                  WHERE school_id = ? AND entity_type = ? AND entity_id = ? AND deleted_at IS NULL";
        $params = [$schoolId, $entityType, $entityId];

        if ($fileCategory) {
            $query .= " AND file_category = ?";
            $params[] = $fileCategory;
        }

        $query .= " ORDER BY created_at DESC";

        $stmt = $this->db->prepare($query);
        $stmt->execute($params);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    /**
     * Soft delete file
     */
    public function deleteFile($fileId, $userId) {
        $query = "UPDATE uploaded_files SET deleted_at = NOW() WHERE id = ? AND uploaded_by = ?";
        $stmt = $this->db->prepare($query);
        return $stmt->execute([$fileId, $userId]);
    }

    /**
     * Log file access
     */
    public function logFileAccess($fileId, $userId, $schoolId, $action, $ipAddress = null, $userAgent = null) {
        $query = "INSERT INTO file_access_logs (file_id, user_id, school_id, action, ip_address, user_agent, accessed_at)
                  VALUES (?, ?, ?, ?, ?, ?, NOW())";
        $stmt = $this->db->prepare($query);
        return $stmt->execute([$fileId, $userId, $schoolId, $action, $ipAddress, $userAgent]);
    }

    /**
     * Get upload quota for user
     */
    public function getUploadQuota($userId, $entityType = null, $entityId = null) {
        $query = "SELECT upload_limit_mb, total_uploaded_mb FROM user_entity_uploads WHERE user_id = ?";
        $params = [$userId];

        if ($entityType && $entityId) {
            $query .= " AND entity_type = ? AND entity_id = ?";
            $params[] = $entityType;
            $params[] = $entityId;
        }

        $stmt = $this->db->prepare($query);
        $stmt->execute($params);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    /**
     * Update upload quota
     */
    public function updateUploadQuota($userId, $addedMb, $entityType = null, $entityId = null) {
        if ($entityType && $entityId) {
            $query = "UPDATE user_entity_uploads 
                      SET total_uploaded_mb = total_uploaded_mb + ?
                      WHERE user_id = ? AND entity_type = ? AND entity_id = ?";
            $stmt = $this->db->prepare($query);
            return $stmt->execute([$addedMb, $userId, $entityType, $entityId]);
        }
        return false;
    }

    /**
     * Get base upload URL (for constructing download links)
     */
    public function getFileUrl($relativePath) {
        return '/uploads/' . str_replace(DIRECTORY_SEPARATOR, '/', $relativePath);
    }
}
?>
