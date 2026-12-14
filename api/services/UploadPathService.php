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

class PrivateStorageUnavailable extends RuntimeException {}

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
        $configured = getenv('PRIVATE_UPLOAD_PATH');
        $candidate = $configured ?: dirname(__DIR__, 2) . '/storage/private-uploads';
        if (!$configured && !is_dir($candidate) && !mkdir($candidate, 0700, true)) {
            throw new PrivateStorageUnavailable('Private storage unavailable');
        }
        $base = realpath($candidate);
        if (!$base || !is_dir($base) || !is_readable($base) || !is_writable($base)) {
            throw new PrivateStorageUnavailable('Private storage unavailable');
        }
        foreach ([dirname(__DIR__), $_SERVER['DOCUMENT_ROOT'] ?? '', getenv('PUBLIC_MEDIA_ROOT') ?: ''] as $public) {
            $public = $public ? realpath($public) : false;
            if ($public && self::within($base, $public)) {
                throw new PrivateStorageUnavailable('Private storage unavailable');
            }
        }
        $this->baseUploadPath = $base;
    }

    public function getPrivateRoot() { return $this->baseUploadPath; }

    private static function within($path, $root) {
        if (PHP_OS_FAMILY === 'Windows') { $path = strtolower($path); $root = strtolower($root); }
        return $path === $root || str_starts_with($path, rtrim($root, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR);
    }

    public function resolveStoredFile($path) {
        $this->assertPrivatePath($path);
        $resolved = realpath($path);
        if ($resolved === false || !is_file($resolved)) return false;
        if (!self::within($resolved, $this->baseUploadPath)) throw new DomainException('Invalid private file location');
        return $resolved;
    }

    private function assertPrivatePath($path) {
        if (strpos($path, chr(0)) !== false || preg_match('#(^|[\\\\/])\.\.([\\\\/]|$)#', $path) || !self::within($path, $this->baseUploadPath)) {
            throw new DomainException('Invalid private file location');
        }
        $ancestor = $path;
        while (!file_exists($ancestor) && !is_link($ancestor) && dirname($ancestor) !== $ancestor) $ancestor = dirname($ancestor);
        $resolved = realpath($ancestor);
        if (!$resolved || !self::within($resolved, $this->baseUploadPath)) throw new DomainException('Invalid private file location');
    }

    /**
     * Get the complete path for uploading a file
     */
    public function getUploadPath($schoolId, $entityType, $entityId, $fileCategory, $schoolGroupId = null) {
        foreach ([$schoolId,$entityId,$schoolGroupId] as $segment) {
            if ($segment !== null && (!is_scalar($segment) || !preg_match('/^[A-Za-z0-9_-]+$/', (string)$segment))) throw new DomainException('Invalid storage identifier');
        }
        // Get or create school group designation
        if (!$schoolGroupId) {
            $schoolGroupId = $this->getSchoolGroupId($schoolId);
        }

        $path = $this->baseUploadPath . DIRECTORY_SEPARATOR . $schoolGroupId . DIRECTORY_SEPARATOR . $schoolId;

        switch ($entityType) {
            case 'user':
                if (!is_string($fileCategory) || !preg_match('/^[A-Za-z0-9_-]+$/', $fileCategory)) throw new DomainException('Invalid storage category');
                $path .= DIRECTORY_SEPARATOR . 'users' . DIRECTORY_SEPARATOR . $entityId . DIRECTORY_SEPARATOR . $fileCategory;
                break;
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
        $this->assertPrivatePath($fullPath);
        return substr($fullPath, strlen($this->baseUploadPath) + 1);
    }

    /**
     * Create nested directories if they don't exist
     */
    public function ensureDirectoryExists($path) {
        $this->assertPrivatePath($path);
        if (!is_dir($path)) {
            if (!mkdir($path, 0700, true)) {
                throw new PrivateStorageUnavailable('Private storage unavailable');
            }
        }
        $this->assertPrivatePath($path);
        return $path;
    }

    /**
     * Get school group ID (Primary, Secondary, JHS, etc.)
     */
    private function getSchoolGroupId($schoolId) { return 'school_group_'.(int)$schoolId; }

    /**
     * Generate unique filename
     */
    public function generateFilename($originalFilename) {
        $info = pathinfo($originalFilename);
        $extension = substr(preg_replace('/[^A-Za-z0-9]/', '_', strtolower($info['extension'] ?? '')), 0, 30);
        $name = substr(preg_replace('/[^A-Za-z0-9_-]/', '_', $info['filename'] ?? 'document'), 0, 100);
        if ($name === '') $name = 'document';
        return $name . '_' . bin2hex(random_bytes(16)) . ($extension !== '' ? '.' . $extension : '');
    }


    public static function detectUploadedMime(string $path): ?string {
        if (class_exists('finfo')) {
            $mime = (new finfo(FILEINFO_MIME_TYPE))->file($path);
            return is_string($mime) ? $mime : null;
        }

        // Some hosts omit Fileinfo. Only admit formats whose bytes can be
        // recognized here. Private files are served as attachments.
        $image = @getimagesize($path);
        if (in_array($image['mime'] ?? null, ['image/png','image/jpeg','image/gif','image/webp'], true)) {
            return $image['mime'];
        }
        $stream = @fopen($path, 'rb');
        if (!$stream) return null;
        try {
            $header = fread($stream, 16);
            if (!is_string($header) || !preg_match('/\A%PDF-[12]\.[0-9](?:\r|\n)/', $header)) return null;
            $size = fstat($stream)['size'] ?? 0;
            if (fseek($stream, max(0, $size - 1024)) !== 0) return null;
            $tail = stream_get_contents($stream);
            return is_string($tail) && preg_match('/%%EOF[\x09\x0A\x0C\x0D\x20]*\z/', $tail)
                ? 'application/pdf' : null;
        } finally {
            fclose($stream);
        }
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
        $this->assertPrivatePath($fullPath);
        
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
    public function deleteFile($fileId, $schoolId) {
        $query = "UPDATE uploaded_files SET deleted_at = NOW() WHERE id = ? AND school_id = ? AND deleted_at IS NULL";
        $stmt = $this->db->prepare($query);
        $stmt->execute([$fileId, $schoolId]);
        return $stmt->rowCount() === 1;
    }

    /**
     * Log file access
     */
    public function logFileAccess($fileId,$userId,$schoolId,$action,$ipAddress=null,$userAgent=null) {
        $q=$this->db->prepare("INSERT INTO audit_logs(user_id,school_id,action,entity_type,entity_id,ip_address,user_agent) VALUES(?,?,?,'uploaded_file',?,?,?)");return $q->execute([$userId,$schoolId,$action,$fileId,$ipAddress,$userAgent]);
    }

    /**
     * Get upload quota for user
     */
    public function getUploadQuota($userId,$entityType=null,$entityId=null) {
        $q=$this->db->prepare('SELECT COALESCE(SUM(file_size),0) FROM uploaded_files WHERE user_id=? AND deleted_at IS NULL');$q->execute([$userId]);return ['upload_limit_mb'=>500,'total_uploaded_mb'=>(float)$q->fetchColumn()/1048576];
    }

    /**
     * Update upload quota
     */
    public function updateUploadQuota($userId,$addedMb,$entityType=null,$entityId=null) { return true; }

    /**
     * Get base upload URL (for constructing download links)
     */
    public function getFileUrl($relativePath) {
        $q=$this->db->prepare('SELECT id FROM uploaded_files WHERE relative_path=? AND deleted_at IS NULL');$q->execute([$relativePath]);return '/api/uploads/download/'.(int)$q->fetchColumn();
    }
}
