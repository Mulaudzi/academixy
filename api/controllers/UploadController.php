<?php
/**
 * Upload Controller
 * Handles file uploads for profile photos, documents, etc.
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class UploadController {
    private $db;
    private $uploadPath;
    private $allowedImageTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    private $allowedDocTypes = ['application/pdf', 'image/jpeg', 'image/png', 'application/msword', 
                                 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'];
    private $maxFileSize = 10485760; // 10MB

    public function __construct() {
        $this->db = getDB();
        $this->uploadPath = __DIR__ . '/../uploads/';
    }

    /**
     * Upload profile photo
     */
    public function uploadProfilePhoto($entityType, $entityId) {
        $payload = RBACMiddleware::requirePermission('uploads.create');

        if (!isset($_FILES['photo']) || $_FILES['photo']['error'] !== UPLOAD_ERR_OK) {
            return $this->error('No file uploaded or upload error', 400);
        }

        $file = $_FILES['photo'];
        
        // Validate file type
        if (!in_array($file['type'], $this->allowedImageTypes)) {
            return $this->error('Invalid file type. Allowed: JPG, PNG, GIF, WebP', 400);
        }

        // Validate file size
        if ($file['size'] > $this->maxFileSize) {
            return $this->error('File too large. Maximum size: 10MB', 400);
        }

        // Determine save path based on entity type
        $schoolId = $payload['school_id'];
        $savePath = $this->uploadPath . "schools/school_{$schoolId}/profiles/{$entityType}/";
        
        if (!is_dir($savePath)) {
            mkdir($savePath, 0755, true);
        }

        // Generate unique filename
        $extension = pathinfo($file['name'], PATHINFO_EXTENSION);
        $filename = "{$entityType}_{$entityId}_" . time() . ".{$extension}";
        $fullPath = $savePath . $filename;

        // Move uploaded file
        if (!move_uploaded_file($file['tmp_name'], $fullPath)) {
            return $this->error('Failed to save file', 500);
        }

        // Update entity with photo path
        $relativePath = "schools/school_{$schoolId}/profiles/{$entityType}/{$filename}";
        $this->updateEntityPhoto($entityType, $entityId, $relativePath, $schoolId);

        $this->logAudit($payload['user_id'], 'photo_upload', "Uploaded photo for {$entityType} ID: {$entityId}");

        return $this->success([
            'path' => $relativePath,
            'url' => '/api/uploads/' . $relativePath
        ], 'Photo uploaded successfully');
    }

    /**
     * Upload document
     */
    public function uploadDocument($entityType, $entityId, $documentType = 'general') {
        $payload = RBACMiddleware::requirePermission('uploads.create');

        if (!isset($_FILES['document']) || $_FILES['document']['error'] !== UPLOAD_ERR_OK) {
            return $this->error('No file uploaded or upload error', 400);
        }

        $file = $_FILES['document'];
        
        // Validate file type
        if (!in_array($file['type'], $this->allowedDocTypes)) {
            return $this->error('Invalid file type. Allowed: PDF, JPG, PNG, DOC, DOCX', 400);
        }

        // Validate file size
        if ($file['size'] > $this->maxFileSize) {
            return $this->error('File too large. Maximum size: 10MB', 400);
        }

        // Determine save path
        $schoolId = $payload['school_id'];
        $savePath = $this->uploadPath . "schools/school_{$schoolId}/documents/{$entityType}/";
        
        if (!is_dir($savePath)) {
            mkdir($savePath, 0755, true);
        }

        // Generate unique filename
        $extension = pathinfo($file['name'], PATHINFO_EXTENSION);
        $originalName = pathinfo($file['name'], PATHINFO_FILENAME);
        $safeOriginalName = preg_replace('/[^a-zA-Z0-9_-]/', '_', $originalName);
        $filename = "{$entityType}_{$entityId}_{$documentType}_" . time() . ".{$extension}";
        $fullPath = $savePath . $filename;

        // Move uploaded file
        if (!move_uploaded_file($file['tmp_name'], $fullPath)) {
            return $this->error('Failed to save file', 500);
        }

        // Save document record
        $relativePath = "schools/school_{$schoolId}/documents/{$entityType}/{$filename}";
        $documentId = $this->saveDocumentRecord($entityType, $entityId, $documentType, $relativePath, $file['name'], $schoolId, $payload['user_id']);

        $this->logAudit($payload['user_id'], 'document_upload', "Uploaded {$documentType} for {$entityType} ID: {$entityId}");

        return $this->success([
            'id' => $documentId,
            'path' => $relativePath,
            'url' => '/api/uploads/' . $relativePath,
            'original_name' => $file['name']
        ], 'Document uploaded successfully');
    }

    /**
     * Upload multiple documents
     */
    public function uploadMultiple($entityType, $entityId) {
        $payload = RBACMiddleware::requirePermission('uploads.create');

        if (!isset($_FILES['documents']) || !is_array($_FILES['documents']['name'])) {
            return $this->error('No files uploaded', 400);
        }

        $results = [];
        $files = $_FILES['documents'];
        $documentType = $_POST['document_type'] ?? 'general';

        for ($i = 0; $i < count($files['name']); $i++) {
            if ($files['error'][$i] !== UPLOAD_ERR_OK) {
                $results[] = ['name' => $files['name'][$i], 'success' => false, 'error' => 'Upload error'];
                continue;
            }

            // Validate file type
            if (!in_array($files['type'][$i], $this->allowedDocTypes)) {
                $results[] = ['name' => $files['name'][$i], 'success' => false, 'error' => 'Invalid file type'];
                continue;
            }

            // Validate file size
            if ($files['size'][$i] > $this->maxFileSize) {
                $results[] = ['name' => $files['name'][$i], 'success' => false, 'error' => 'File too large'];
                continue;
            }

            $schoolId = $payload['school_id'];
            $savePath = $this->uploadPath . "schools/school_{$schoolId}/documents/{$entityType}/";
            
            if (!is_dir($savePath)) {
                mkdir($savePath, 0755, true);
            }

            $extension = pathinfo($files['name'][$i], PATHINFO_EXTENSION);
            $filename = "{$entityType}_{$entityId}_{$documentType}_" . time() . "_{$i}.{$extension}";
            $fullPath = $savePath . $filename;

            if (move_uploaded_file($files['tmp_name'][$i], $fullPath)) {
                $relativePath = "schools/school_{$schoolId}/documents/{$entityType}/{$filename}";
                $docId = $this->saveDocumentRecord($entityType, $entityId, $documentType, $relativePath, $files['name'][$i], $schoolId, $payload['user_id']);
                
                $results[] = [
                    'name' => $files['name'][$i],
                    'success' => true,
                    'id' => $docId,
                    'path' => $relativePath
                ];
            } else {
                $results[] = ['name' => $files['name'][$i], 'success' => false, 'error' => 'Failed to save'];
            }
        }

        return $this->success($results, 'Files processed');
    }

    /**
     * Get documents for entity
     */
    public function getDocuments($entityType, $entityId) {
        $payload = RBACMiddleware::requirePermission('uploads.view');

        $stmt = $this->db->prepare("
            SELECT * FROM documents 
            WHERE entity_type = ? AND entity_id = ? AND school_id = ?
            ORDER BY created_at DESC
        ");
        $stmt->execute([$entityType, $entityId, $payload['school_id']]);
        $documents = $stmt->fetchAll();

        return $this->success($documents);
    }

    /**
     * Delete document
     */
    public function deleteDocument($documentId) {
        $payload = RBACMiddleware::requirePermission('uploads.delete');

        $stmt = $this->db->prepare("SELECT * FROM documents WHERE id = ? AND school_id = ?");
        $stmt->execute([$documentId, $payload['school_id']]);
        $document = $stmt->fetch();

        if (!$document) {
            return $this->error('Document not found', 404);
        }

        // Delete file from disk
        $fullPath = $this->uploadPath . $document['file_path'];
        if (file_exists($fullPath)) {
            unlink($fullPath);
        }

        // Delete record
        $stmt = $this->db->prepare("DELETE FROM documents WHERE id = ?");
        $stmt->execute([$documentId]);

        $this->logAudit($payload['user_id'], 'document_delete', "Deleted document ID: {$documentId}");

        return $this->success(null, 'Document deleted successfully');
    }

    /**
     * Serve file (for viewing/downloading)
     */
    public function serveFile($path) {
        $payload = RBACMiddleware::requirePermission('uploads.view');

        // Security: Ensure path is within uploads directory and belongs to user's school
        $schoolId = $payload['school_id'];
        if (strpos($path, "schools/school_{$schoolId}/") !== 0) {
            return $this->error('Access denied', 403);
        }

        $fullPath = $this->uploadPath . $path;
        
        if (!file_exists($fullPath)) {
            return $this->error('File not found', 404);
        }

        // Get mime type
        $finfo = finfo_open(FILEINFO_MIME_TYPE);
        $mimeType = finfo_file($finfo, $fullPath);
        finfo_close($finfo);

        // Set headers and output file
        header('Content-Type: ' . $mimeType);
        header('Content-Length: ' . filesize($fullPath));
        header('Content-Disposition: inline; filename="' . basename($fullPath) . '"');
        
        readfile($fullPath);
        exit;
    }

    private function updateEntityPhoto($entityType, $entityId, $path, $schoolId) {
        $table = '';
        switch ($entityType) {
            case 'student': $table = 'students'; break;
            case 'teacher': $table = 'teachers'; break;
            case 'parent': $table = 'parents'; break;
            case 'staff': $table = 'staff'; break;
            default: return;
        }

        $stmt = $this->db->prepare("
            UPDATE {$table} SET profile_photo = ?, updated_at = NOW() 
            WHERE id = ? AND school_id = ?
        ");
        $stmt->execute([$path, $entityId, $schoolId]);
    }

    private function saveDocumentRecord($entityType, $entityId, $documentType, $path, $originalName, $schoolId, $userId) {
        $stmt = $this->db->prepare("
            INSERT INTO documents (school_id, entity_type, entity_id, document_type, file_path, original_name, uploaded_by, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
        ");
        $stmt->execute([$schoolId, $entityType, $entityId, $documentType, $path, $originalName, $userId]);
        return $this->db->lastInsertId();
    }

    private function logAudit($userId, $action, $details) {
        $stmt = $this->db->prepare("
            INSERT INTO audit_logs (user_id, action, details, ip_address, created_at)
            VALUES (?, ?, ?, ?, NOW())
        ");
        $stmt->execute([$userId, $action, $details, $_SERVER['REMOTE_ADDR'] ?? 'unknown']);
    }

    private function success($data, $message = 'Success', $code = 200) {
        http_response_code($code);
        return ['success' => true, 'data' => $data, 'message' => $message];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'data' => null, 'message' => $message];
    }
}
