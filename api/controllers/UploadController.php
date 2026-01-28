<?php
/**
 * Upload Controller
 * Handles hierarchical file uploads with school groups and entity-specific paths
 * 
 * Manages:
 * - Student uploads (assignments, exams, reports, portfolio)
 * - Teacher uploads (resources, assignments, exams)
 * - Parent uploads
 * - Staff uploads
 * - Class resources and assignments
 * - Shared documents
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/UploadPathService.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class UploadController {
    private $db;
    private $pathService;
    private $schoolId;
    private $userId;

    public function __construct() {
        $this->db = getDB();
        $this->pathService = new UploadPathService($this->db);
    }

    /**
     * Upload file with hierarchical organization
     * 
     * @param array $params - POST data containing:
     *   - entity_type: 'student', 'teacher', 'parent', 'staff', 'admin', 'class', 'assignment'
     *   - entity_id: ID of the entity
     *   - file_category: 'profile', 'assignment', 'exam', 'report', 'portfolio', 'resource', 'submission', 'document'
     *   - access_level: 'private', 'school', 'class', 'group', 'public'
     */
    public function uploadFile($params) {
        try {
            $payload = RBACMiddleware::requirePermission('uploads.create');
            $this->schoolId = $payload['school_id'];
            $this->userId = $payload['user_id'];

            if (!isset($_FILES['file']) || $_FILES['file']['error'] !== UPLOAD_ERR_OK) {
                return ApiResponse::error('No file uploaded or upload error', 400);
            }

            $file = $_FILES['file'];
            $entityType = $params['entity_type'] ?? 'student';
            $entityId = $params['entity_id'] ?? $this->userId;
            $fileCategory = $params['file_category'] ?? 'document';
            $accessLevel = $params['access_level'] ?? 'private';

            // Validate file
            $validationErrors = $this->pathService->validateFile($file['name'], $file['size'], $file['type']);
            if (!empty($validationErrors)) {
                return ApiResponse::error(implode(', ', $validationErrors), 400);
            }

            // Get upload path
            $uploadPath = $this->pathService->getUploadPath(
                $this->schoolId,
                $entityType,
                $entityId,
                $fileCategory
            );

            // Ensure directory exists
            $this->pathService->ensureDirectoryExists($uploadPath);

            // Generate unique filename
            $uniqueFilename = $this->pathService->generateFilename($file['name']);
            $fullPath = $uploadPath . DIRECTORY_SEPARATOR . $uniqueFilename;

            // Move uploaded file
            if (!move_uploaded_file($file['tmp_name'], $fullPath)) {
                return ApiResponse::error('Failed to save file', 500);
            }

            // Save metadata to database
            $relativePath = $this->pathService->getRelativePath($uploadPath, $uniqueFilename);
            $this->pathService->saveFileMetadata(
                $this->schoolId,
                $this->userId,
                $entityType,
                $entityId,
                $fileCategory,
                $file['name'],
                $relativePath,
                $file['size'],
                $file['type'],
                $accessLevel
            );

            // Log access
            $this->pathService->logFileAccess(
                $this->db->lastInsertId(),
                $this->userId,
                $this->schoolId,
                'uploaded',
                $_SERVER['REMOTE_ADDR'] ?? null,
                $_SERVER['HTTP_USER_AGENT'] ?? null
            );

            return ApiResponse::success([
                'filename' => $uniqueFilename,
                'original_name' => $file['name'],
                'path' => $relativePath,
                'url' => $this->pathService->getFileUrl($relativePath),
                'size' => $file['size'],
                'entity_type' => $entityType,
                'entity_id' => $entityId,
                'category' => $fileCategory
            ], 'File uploaded successfully', 201);

        } catch (Exception $e) {
            error_log('Upload error: ' . $e->getMessage());
            return ApiResponse::error('Upload failed: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Upload multiple files
     */
    public function uploadMultiple($params) {
        try {
            $payload = RBACMiddleware::requirePermission('uploads.create');
            $this->schoolId = $payload['school_id'];
            $this->userId = $payload['user_id'];

            if (!isset($_FILES['files']) || !is_array($_FILES['files']['name'])) {
                return ApiResponse::error('No files uploaded', 400);
            }

            $entityType = $params['entity_type'] ?? 'student';
            $entityId = $params['entity_id'] ?? $this->userId;
            $fileCategory = $params['file_category'] ?? 'document';
            $accessLevel = $params['access_level'] ?? 'private';

            $results = [];
            $files = $_FILES['files'];

            for ($i = 0; $i < count($files['name']); $i++) {
                if ($files['error'][$i] !== UPLOAD_ERR_OK) {
                    $results[] = [
                        'name' => $files['name'][$i],
                        'success' => false,
                        'error' => 'Upload error'
                    ];
                    continue;
                }

                // Validate file
                $validationErrors = $this->pathService->validateFile(
                    $files['name'][$i],
                    $files['size'][$i],
                    $files['type'][$i]
                );

                if (!empty($validationErrors)) {
                    $results[] = [
                        'name' => $files['name'][$i],
                        'success' => false,
                        'error' => implode(', ', $validationErrors)
                    ];
                    continue;
                }

                try {
                    // Get upload path
                    $uploadPath = $this->pathService->getUploadPath(
                        $this->schoolId,
                        $entityType,
                        $entityId,
                        $fileCategory
                    );

                    $this->pathService->ensureDirectoryExists($uploadPath);

                    $uniqueFilename = $this->pathService->generateFilename($files['name'][$i]);
                    $fullPath = $uploadPath . DIRECTORY_SEPARATOR . $uniqueFilename;

                    if (move_uploaded_file($files['tmp_name'][$i], $fullPath)) {
                        $relativePath = $this->pathService->getRelativePath($uploadPath, $uniqueFilename);
                        
                        $this->pathService->saveFileMetadata(
                            $this->schoolId,
                            $this->userId,
                            $entityType,
                            $entityId,
                            $fileCategory,
                            $files['name'][$i],
                            $relativePath,
                            $files['size'][$i],
                            $files['type'][$i],
                            $accessLevel
                        );

                        $results[] = [
                            'name' => $files['name'][$i],
                            'success' => true,
                            'size' => $files['size'][$i],
                            'path' => $relativePath,
                            'url' => $this->pathService->getFileUrl($relativePath)
                        ];
                    } else {
                        $results[] = [
                            'name' => $files['name'][$i],
                            'success' => false,
                            'error' => 'Failed to save file'
                        ];
                    }
                } catch (Exception $e) {
                    $results[] = [
                        'name' => $files['name'][$i],
                        'success' => false,
                        'error' => $e->getMessage()
                    ];
                }
            }

            return ApiResponse::success($results, 'Batch upload completed', 201);

        } catch (Exception $e) {
            return ApiResponse::error('Batch upload failed: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Get entity's files
     */
    public function getEntityFiles($params) {
        try {
            $payload = RBACMiddleware::requirePermission('uploads.view');
            $this->schoolId = $payload['school_id'];

            $entityType = $params['entity_type'] ?? 'student';
            $entityId = $params['entity_id'] ?? null;
            $fileCategory = $params['file_category'] ?? null;

            if (!$entityId) {
                return ApiResponse::error('Entity ID required', 400);
            }

            $files = $this->pathService->getEntityFiles(
                $this->schoolId,
                $entityType,
                $entityId,
                $fileCategory
            );

            // Add download URLs
            foreach ($files as &$file) {
                $file['url'] = $this->pathService->getFileUrl($file['relative_path']);
            }

            return ApiResponse::success($files, 'Files retrieved successfully');

        } catch (Exception $e) {
            return ApiResponse::error('Failed to retrieve files: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Get user's files
     */
    public function getUserFiles($params) {
        try {
            $payload = RBACMiddleware::requirePermission('uploads.view');
            $this->schoolId = $payload['school_id'];
            $this->userId = $payload['user_id'];

            $entityType = $params['entity_type'] ?? null;
            $fileCategory = $params['file_category'] ?? null;

            $files = $this->pathService->getUserFiles(
                $this->userId,
                $this->schoolId,
                $entityType,
                $fileCategory
            );

            foreach ($files as &$file) {
                $file['url'] = $this->pathService->getFileUrl($file['relative_path']);
            }

            return ApiResponse::success($files, 'User files retrieved successfully');

        } catch (Exception $e) {
            return ApiResponse::error('Failed to retrieve files: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Delete file (soft delete)
     */
    public function deleteFile($fileId) {
        try {
            $payload = RBACMiddleware::requirePermission('uploads.delete');
            $this->schoolId = $payload['school_id'];
            $this->userId = $payload['user_id'];

            // Verify ownership/permission
            $query = "SELECT * FROM uploaded_files WHERE id = ? AND school_id = ?";
            $stmt = $this->db->prepare($query);
            $stmt->execute([$fileId, $this->schoolId]);
            $file = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$file) {
                return ApiResponse::error('File not found', 404);
            }

            // Only creator or admin can delete
            if ($file['uploaded_by'] != $this->userId && $payload['role'] !== 'admin') {
                return ApiResponse::error('Unauthorized', 403);
            }

            $success = $this->pathService->deleteFile($fileId, $this->userId);
            
            if ($success) {
                return ApiResponse::success(null, 'File deleted successfully');
            } else {
                return ApiResponse::error('Failed to delete file', 500);
            }

        } catch (Exception $e) {
            return ApiResponse::error('Delete failed: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Download/serve file
     */
    public function downloadFile($fileId) {
        try {
            $payload = RBACMiddleware::requirePermission('uploads.view');
            $this->schoolId = $payload['school_id'];
            $this->userId = $payload['user_id'];

            $query = "SELECT * FROM uploaded_files WHERE id = ? AND school_id = ? AND deleted_at IS NULL";
            $stmt = $this->db->prepare($query);
            $stmt->execute([$fileId, $this->schoolId]);
            $file = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$file) {
                return ApiResponse::error('File not found', 404);
            }

            // Check access level
            if ($file['access_level'] === 'private' && $file['user_id'] != $this->userId && $payload['role'] !== 'admin') {
                return ApiResponse::error('Access denied', 403);
            }

            $filePath = $file['file_path'];

            if (!file_exists($filePath)) {
                return ApiResponse::error('File not found on disk', 404);
            }

            // Log access
            $this->pathService->logFileAccess(
                $fileId,
                $this->userId,
                $this->schoolId,
                'downloaded',
                $_SERVER['REMOTE_ADDR'] ?? null,
                $_SERVER['HTTP_USER_AGENT'] ?? null
            );

            // Send file
            header('Content-Type: ' . $file['mime_type']);
            header('Content-Length: ' . $file['file_size']);
            header('Content-Disposition: attachment; filename="' . $file['file_name'] . '"');
            header('Cache-Control: private');
            
            readfile($filePath);
            exit;

        } catch (Exception $e) {
            return ApiResponse::error('Download failed: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Get upload quota for user
     */
    public function getUploadQuota($params) {
        try {
            $payload = RBACMiddleware::requirePermission('uploads.view');
            $this->schoolId = $payload['school_id'];
            $this->userId = $payload['user_id'];

            $quota = $this->pathService->getUploadQuota($this->userId);

            return ApiResponse::success($quota, 'Quota retrieved successfully');

        } catch (Exception $e) {
            return ApiResponse::error('Failed to retrieve quota: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Get directory structure/info
     */
    public function getDirectoryStructure($params) {
        try {
            $payload = RBACMiddleware::requirePermission('uploads.view');
            $this->schoolId = $payload['school_id'];

            $structure = [
                'school_documents' => $this->pathService->getUploadPath($this->schoolId, 'school', null, 'document'),
                'students' => $this->pathService->getUploadPath($this->schoolId, 'student', 'sample', 'portfolio'),
                'teachers' => $this->pathService->getUploadPath($this->schoolId, 'teacher', 'sample', 'resources'),
                'classes' => $this->pathService->getUploadPath($this->schoolId, 'class', 'sample', 'resources'),
                'assignments' => $this->pathService->getUploadPath($this->schoolId, 'assignment', 'sample', 'submission'),
            ];

            return ApiResponse::success($structure, 'Directory structure retrieved');

        } catch (Exception $e) {
            return ApiResponse::error('Failed to retrieve structure: ' . $e->getMessage(), 500);
        }
    }
}
?>

