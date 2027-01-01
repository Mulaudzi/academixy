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
require_once __DIR__ . '/../middleware/CoreScope.php';
require_once __DIR__ . '/../services/UploadPathService.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/UploadOperationService.php';
require_once __DIR__ . '/../services/UploadReplayService.php';

class UploadController {
    private $db;
    private $pathService;
    private $schoolId;
    private $userId;

    public function __construct() {
        $this->db = getDB();
        $this->pathService = new UploadPathService($this->db);
    }

    private function isDriverActor(array $actor): bool {
        return ($actor['role'] ?? '') === 'driver';
    }

    private function isPrivateDriverDocument($entityType, $category, $access): bool {
        return $entityType === 'driver' && $category === 'document' && $access === 'private';
    }

    /** Own-account photos are an explicit capability, not general upload permission. */
    public function uploadAvatar($userId, $params) {
        $actor = AuthMiddleware::authenticate();
        if (!ctype_digit((string)$userId) || (int)$userId !== (int)$actor['user_id']) return ApiResponse::error('Only your own profile photo can be changed',403);
        CoreScope::entityAccess($this->db,$actor,'user',$userId);
        foreach (['user_id','entity_id'] as $field) if (isset($params[$field]) && (string)$params[$field] !== (string)$userId) return ApiResponse::error('Photo ownership cannot be changed',403);
        if (isset($params['entity_type']) && $params['entity_type'] !== 'user') return ApiResponse::error('Invalid photo entity',422);
        if (isset($params['access_level']) && $params['access_level'] !== 'private') return ApiResponse::error('Profile photos are private',403);
        if (isset($params['file_category']) && !in_array($params['file_category'],['profile','avatar'],true)) return ApiResponse::error('Invalid photo category',422);
        $file=$_FILES['file']??null;
        if (!$file || !is_scalar($file['error']??null)) return ApiResponse::error('A photo is required',400);
        if (in_array($file['error'],[UPLOAD_ERR_INI_SIZE,UPLOAD_ERR_FORM_SIZE],true) || ($file['size']??0)>5242880) return ApiResponse::error('Photo exceeds 5 MB',413);
        if ($file['error']!==UPLOAD_ERR_OK || !is_string($file['tmp_name']??null) || !is_uploaded_file($file['tmp_name']) || ($file['size']??0)<1) return ApiResponse::error('Invalid photo upload',400);
        $types=['image/png'=>['png'],'image/jpeg'=>['jpg','jpeg'],'image/gif'=>['gif'],'image/webp'=>['webp']];
        // getimagesize validates the actual decoded image and does not require the
        // optional fileinfo extension used by generic document uploads.
        $dimensions=@getimagesize($file['tmp_name']);
        $mime=is_array($dimensions)&&is_string($dimensions['mime']??null)?$dimensions['mime']:null;
        $extension=strtolower(pathinfo((string)$file['name'],PATHINFO_EXTENSION));
        if (!isset($types[$mime]) || !in_array($extension,$types[$mime],true)) return ApiResponse::error('Upload a PNG, JPEG, GIF or WebP photo',422);
        if (!$dimensions || $dimensions[0]<1 || $dimensions[1]<1 || $dimensions[0]>4096 || $dimensions[1]>4096) return ApiResponse::error('Photo dimensions must be between 1 and 4096 pixels',422);
        $source=@imagecreatefromstring(file_get_contents($file['tmp_name']));
        if (!$source) return ApiResponse::error('Photo cannot be decoded',422);
        $scale=min(1,512/$dimensions[0],512/$dimensions[1]);$width=max(1,(int)round($dimensions[0]*$scale));$height=max(1,(int)round($dimensions[1]*$scale));
        $image=imagecreatetruecolor($width,$height);imagealphablending($image,false);imagesavealpha($image,true);
        imagecopyresampled($image,$source,0,0,0,0,$width,$height,$dimensions[0],$dimensions[1]);imagedestroy($source);
        $newPath=null;$oldPath=null;$commitAttempted=false;$ownsTransaction=!$this->db->inTransaction();
        try {
            if (!$ownsTransaction) throw new RuntimeException('Photo upload requires its own file/database transaction');
            $this->db->beginTransaction();
            $q=$this->db->prepare("SELECT avatar FROM users WHERE id=? AND school_id=? AND status<>'inactive' FOR UPDATE");$q->execute([$userId,$actor['school_id']]);$user=$q->fetch(PDO::FETCH_ASSOC);
            if (!$user) { $this->db->rollBack();return ApiResponse::error('User not found',404); }
            $old=null;
            if (preg_match('#^/api/users/'.(int)$userId.'/avatar/(\d+)$#',(string)$user['avatar'],$match)) {
                $q=$this->db->prepare("SELECT * FROM uploaded_files WHERE id=? AND school_id=? AND user_id=? AND entity_type='user' AND entity_id=? AND file_category='profile' AND access_level='private' AND deleted_at IS NULL FOR UPDATE");$q->execute([$match[1],$actor['school_id'],$userId,$userId]);$old=$q->fetch(PDO::FETCH_ASSOC);
            }
            $directory=$this->pathService->getUploadPath($actor['school_id'],'user',$userId,'profile');$this->pathService->ensureDirectoryExists($directory);
            $filename='avatar_'.bin2hex(random_bytes(16)).'.png';$newPath=$directory.DIRECTORY_SEPARATOR.$filename;
            if (!imagepng($image,$newPath,6)) throw new RuntimeException('Photo encoding failed');
            chmod($newPath,0600);$size=filesize($newPath);$quota=$this->pathService->getUploadQuota($userId);
            if ($quota['total_uploaded_mb']*1048576-($old['file_size']??0)+$size>500*1048576) { $this->db->rollBack();unlink($newPath);$newPath=null;return ApiResponse::error('Upload quota exceeded',413); }
            $relative=$this->pathService->getRelativePath($directory,$filename);
            $this->pathService->saveFileMetadata($actor['school_id'],$userId,'user',$userId,'profile','avatar.png',$relative,$size,'image/png','private');$id=(int)$this->db->lastInsertId();
            $url='/api/users/'.(int)$userId.'/avatar/'.$id;
            $this->db->prepare('UPDATE users SET avatar=?,updated_at=NOW() WHERE id=? AND school_id=?')->execute([$url,$userId,$actor['school_id']]);
            if ($old) { $this->db->prepare('UPDATE uploaded_files SET deleted_at=NOW() WHERE id=?')->execute([$old['id']]);$oldPath=$this->pathService->resolveStoredFile($old['file_path']); }
            $this->pathService->logFileAccess($id,$userId,$actor['school_id'],'uploaded',$_SERVER['REMOTE_ADDR']??null,$_SERVER['HTTP_USER_AGENT']??null);
            // A successful server commit can lose its acknowledgement. A later
            // ROLLBACK may succeed as a no-op; it cannot authorize deleting bytes.
            $commitAttempted=true;
            if (!$this->db->commit()) throw new RuntimeException('Photo commit was not confirmed');
            $newPath=null;
            if ($oldPath && !@unlink($oldPath)) error_log('Obsolete managed profile photo could not be removed');
            return ApiResponse::success(['id'=>$id,'url'=>$url,'size'=>$size,'width'=>$width,'height'=>$height],'Profile photo saved',201);
        } catch (Throwable $error) {
            $rolledBack=false;
            if ($ownsTransaction) {
                try {
                    if ($this->db->inTransaction()) $rolledBack=$this->db->rollBack();
                } catch (Throwable $rollbackError) { error_log('Profile photo rollback could not be confirmed'); }
            }
            $uncertain=$commitAttempted || ($newPath!==null && !$rolledBack);
            if ($newPath && !$commitAttempted && $rolledBack && is_file($newPath) && !@unlink($newPath)) $uncertain=true;
            if ($uncertain) {
                error_log('Profile photo outcome could not be confirmed; private bytes retained');
                return ApiResponse::error('We could not confirm whether your photo was saved. Reload your current photo before trying again.',503,['outcome'=>'OUTCOME_UNKNOWN']);
            }
            error_log('Profile photo could not be saved');return ApiResponse::error('Profile photo could not be saved',500);
        } finally { imagedestroy($image); }
    }

    public function teacherPhoto($userId) {
        require_once __DIR__.'/../services/FamilyChatAccess.php';
        $actor=RBACMiddleware::requirePermission('chat.send');
        if ($actor['role']!=='student' || !ctype_digit((string)$userId) || (int)$userId<1)
            return ApiResponse::error('Access denied',403);
        foreach ((new FamilyChatAccess($this->db))->peers($actor,null,(int)$userId) as $peer) {
            if ($peer['role']!=='teacher' || !$peer['photo']) continue;
            $q=$this->db->prepare("SELECT f.* FROM uploaded_files f
                JOIN users u ON u.school_id=f.school_id AND u.id=f.user_id AND u.status='active'
                JOIN teacher_contact_cards c ON c.school_id=u.school_id AND c.user_id=u.id AND BINARY c.shared_avatar=BINARY u.avatar
                WHERE f.school_id=? AND f.user_id=? AND f.entity_type='user' AND f.entity_id=u.id
                AND u.avatar=CONCAT('/api/users/',u.id,'/avatar/',f.id)
                AND f.file_category='profile' AND f.access_level='private' AND f.mime_type='image/png' AND f.deleted_at IS NULL");
            $q->execute([$actor['school_id'],$userId]);
            if ($file=$q->fetch(PDO::FETCH_ASSOC)) return $this->streamPrivateFile($file,$actor,true);
        }
        return ApiResponse::error('Access denied',403);
    }

    public function downloadAvatar($userId,$fileId) {
        $actor=AuthMiddleware::authenticate();CoreScope::entityAccess($this->db,$actor,'user',$userId);
        if ((int)$userId!==(int)$actor['user_id']) return ApiResponse::error('Access denied',403);
        if (!ctype_digit((string)$fileId)) return ApiResponse::error('Photo not found',404);
        $url='/api/users/'.(int)$userId.'/avatar/'.(int)$fileId;
        $q=$this->db->prepare("SELECT f.* FROM uploaded_files f JOIN users u ON u.id=f.entity_id AND u.avatar=? AND u.status<>'inactive' WHERE f.id=? AND f.school_id=? AND f.user_id=? AND f.entity_type='user' AND f.entity_id=? AND f.file_category='profile' AND f.access_level='private' AND f.deleted_at IS NULL");$q->execute([$url,$fileId,$actor['school_id'],$userId,$userId]);$file=$q->fetch(PDO::FETCH_ASSOC);
        if (!$file) return ApiResponse::error('Photo not found',404);
        return $this->streamPrivateFile($file,$actor,true);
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
            $entityType = $params['entity_type'] ?? 'student';
            $entityId = $params['entity_id'] ?? $payload['user_id'];
            CoreScope::entityAccess($this->db, $payload, $entityType, $entityId);
            if ($this->isDriverActor($payload) && !$this->isPrivateDriverDocument($entityType, $params['file_category'] ?? 'document', $params['access_level'] ?? 'private')) {
                return ApiResponse::error('Drivers may upload private driver documents only', 403);
            }
            if(array_key_exists('operation_id',$params)) {
                if(!is_string($params['operation_id']))return ApiResponse::error('Invalid upload operation key',422);
                $params['entity_type']=$entityType;$params['entity_id']=$entityId;
                $result=(new UploadOperationService($this->db,$this->pathService))->upload($payload,$params['operation_id'],$params,$_FILES['file']??[]);
                return $result['success']?ApiResponse::success($result['data'],$result['message'],$result['status']):ApiResponse::error($result['message'],$result['status'],$result['data']);
            }
            $params['entity_type']=$entityType;$params['entity_id']=$entityId;
            return (new UploadReplayService($this->db,$this->pathService,$payload))->run([$_FILES['file']??[]],$params,false,
                fn($file,$receipt,$index)=>$this->storeUpload($file,$payload,$entityType,$entityId,$params['file_category']??'document',$params['access_level']??'private',$receipt,$index));
        } catch (Throwable $error) {
            error_log('Private upload could not be saved');
            return ApiResponse::error('Upload failed', 500);
        }
    }

    public function uploadOperationStatus(string $key) {
        $actor=RBACMiddleware::requirePermission('uploads.create');
        $result=(new UploadOperationService($this->db,$this->pathService))->status($actor,$key);
        return $result['success']?ApiResponse::success($result['data'],$result['message'],200):ApiResponse::error($result['message'],$result['status'],$result['data']);
    }

    /** Each file retains the existing independent partial-result batch contract. */
    public function uploadMultiple($params) {
        try {
            $payload = RBACMiddleware::requirePermission('uploads.create');
            $files = $_FILES['files'] ?? null;
            if (!is_array($files) || !is_array($files['name'] ?? null)) return ApiResponse::error('No files uploaded', 400);
            $entityType = $params['entity_type'] ?? 'student';
            $entityId = $params['entity_id'] ?? $payload['user_id'];
            CoreScope::entityAccess($this->db, $payload, $entityType, $entityId);
            if ($this->isDriverActor($payload) && !$this->isPrivateDriverDocument($entityType, $params['file_category'] ?? 'document', $params['access_level'] ?? 'private')) {
                return ApiResponse::error('Drivers may upload private driver documents only', 403);
            }
            $items=[];
            foreach (array_keys($files['name']) as $index) {
                $file = [];
                foreach (['name','tmp_name','size','error'] as $field) $file[$field] = is_array($files[$field] ?? null) ? ($files[$field][$index] ?? null) : null;
                $items[]=$file;
            }
            $params['entity_type']=$entityType;$params['entity_id']=$entityId;
            return (new UploadReplayService($this->db,$this->pathService,$payload))->run($items,$params,true,
                fn($file,$receipt,$index)=>$this->storeUpload($file,$payload,$entityType,$entityId,$params['file_category']??'document',$params['access_level']??'private',$receipt,$index));
        } catch (Throwable $error) {
            error_log('Private batch upload could not be processed');
            return ApiResponse::error('Batch upload failed', 500);
        }
    }

    /** Each legacy file and its replay progress commit together. */
    private function storeUpload(array $file, array $actor, string $entityType, $entityId, string $category, string $access, ?UploadReplayService $replay=null, int $replayIndex=0): array {
        $failure = static fn($message, $status=500, $outcome='FAILED_BEFORE_COMMIT') => ['success'=>false, 'error'=>$message, 'status'=>$status, 'outcome'=>$outcome];
        $newPath = null; $commitAttempted = false; $ownsTransaction = false;
        try {
            $ownsTransaction = !$this->db->inTransaction();
            if (($file['error'] ?? null) !== UPLOAD_ERR_OK || !is_string($file['name'] ?? null) || !is_string($file['tmp_name'] ?? null) || !is_int($file['size'] ?? null) || $file['size'] < 0 || !is_uploaded_file($file['tmp_name'])) return $failure('No file uploaded or upload error', 400);
            $mime = UploadPathService::detectUploadedMime($file['tmp_name']);
            if (!is_string($mime)) return $failure('File type could not be determined', 400);
            $errors = $this->pathService->validateFile($file['name'], $file['size'], $mime);
            if ($errors) return $failure(implode(', ', $errors), 400);
            if (!$ownsTransaction) throw new RuntimeException('Upload requires its own transaction');
            if (!$this->db->beginTransaction()) throw new RuntimeException('Upload transaction could not begin');
            // The existing quota is per uploader across schools; share the user lock with avatar writes.
            $q = $this->db->prepare("SELECT id FROM users WHERE id=? AND status='active' FOR UPDATE");
            $q->execute([$actor['user_id']]);
            if (!$q->fetchColumn()) { $this->db->rollBack(); return $failure('Account is not active', 401); }
            $quota = $this->pathService->getUploadQuota($actor['user_id']);
            if ($quota['total_uploaded_mb'] + $file['size']/1048576 > $quota['upload_limit_mb']) { $this->db->rollBack(); return $failure('Upload quota exceeded', 413); }
            $directory = $this->pathService->getUploadPath($actor['school_id'], $entityType, $entityId, $category);
            $this->pathService->ensureDirectoryExists($directory);
            $filename = null;
            for ($attempt=0; $attempt<5; $attempt++) {
                $candidate = $this->pathService->generateFilename($file['name']);
                $path = $directory . DIRECTORY_SEPARATOR . $candidate;
                // Exclusive creation prevents overwriting another existing file, even on a name collision.
                $reserved = @fopen($path, 'x');
                if ($reserved === false) continue;
                fclose($reserved); $newPath = $path; $filename = $candidate; break;
            }
            if ($newPath === null) throw new RuntimeException('Could not reserve a private destination');
            if (!@chmod($newPath, 0600) || !@move_uploaded_file($file['tmp_name'], $newPath) || !@chmod($newPath, 0600)) throw new RuntimeException('Could not store private bytes');
            clearstatcache(true, $newPath);
            if (filesize($newPath) !== $file['size']) throw new RuntimeException('Private byte count changed');
            $relative = $this->pathService->getRelativePath($directory, $filename);
            if (!$this->pathService->saveFileMetadata($actor['school_id'], $actor['user_id'], $entityType, $entityId, $category, $file['name'], $relative, $file['size'], $mime, $access)) throw new RuntimeException('Metadata could not be saved');
            $id = (int)$this->db->lastInsertId();
            if ($id<1 || !$this->pathService->logFileAccess($id, $actor['user_id'], $actor['school_id'], 'uploaded', $_SERVER['REMOTE_ADDR'] ?? null, $_SERVER['HTTP_USER_AGENT'] ?? null)) throw new RuntimeException('Upload audit could not be saved');
            $data = ['filename'=>$filename, 'original_name'=>$file['name'], 'path'=>$relative, 'url'=>'/api/uploads/download/'.$id, 'size'=>$file['size'], 'entity_type'=>$entityType, 'entity_id'=>$entityId, 'category'=>$category];
            if($replay!==null)$replay->committed($replayIndex,$id,$data);
            $commitAttempted = true;
            if (!$this->db->commit()) throw new RuntimeException('Upload commit could not be confirmed');
            $newPath = null;
            return ['success'=>true, 'outcome'=>'COMMITTED', 'data'=>$data];
        } catch (Throwable $error) {
            $rolledBack = false;
            if ($ownsTransaction) {
                try { if ($this->db->inTransaction()) $rolledBack = $this->db->rollBack(); } catch (Throwable $rollbackError) { error_log('Private upload rollback could not be confirmed'); }
            }
            // ROLLBACK can succeed as a no-op after a committed transaction.
            // Never use it to authorize unlinking after ANY commit attempt.
            $uncertain = $commitAttempted || ($newPath !== null && !$rolledBack);
            if ($newPath !== null && !$commitAttempted && $rolledBack && is_file($newPath) && !@unlink($newPath)) $uncertain = true;
            error_log('Private upload could not be confirmed');
            return $uncertain
                ? $failure('Upload could not be confirmed; refresh files before retrying', 503, 'OUTCOME_UNKNOWN')
                : $failure('Upload failed', 500, $newPath !== null ? 'FAILED_AFTER_PARTIAL_WORK' : 'FAILED_BEFORE_COMMIT');
        }
    }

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
            CoreScope::entityAccess($this->db, $payload, $entityType, $entityId);
            if ($this->isDriverActor($payload)) $fileCategory = 'document';

            $files = $this->pathService->getEntityFiles(
                $this->schoolId,
                $entityType,
                $entityId,
                $fileCategory
            );

            $files=array_values(array_filter($files,fn($f)=>
                ($f['file_category']!=='profile'||(int)$f['user_id']===(int)$payload['user_id']) &&
                (!$this->isDriverActor($payload) || $this->isPrivateDriverDocument($f['entity_type'] ?? null, $f['file_category'] ?? null, $f['access_level'] ?? null)) &&
                ($f['access_level']==='school'||(int)$f['user_id']===(int)$payload['user_id']||in_array($payload['role'],['admin','master','owner','developer'],true))
            ));
            // Add download URLs
            foreach ($files as &$file) {
                $file['url'] = $this->pathService->getFileUrl($file['relative_path']);
                unset($file['file_path']);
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
            if ($this->isDriverActor($payload)) {
                $query=$this->db->prepare('SELECT id FROM drivers WHERE school_id=? AND user_id=?');
                $query->execute([$this->schoolId,$this->userId]);
                $driverId=$query->fetchColumn();
                $files=$driverId?$this->pathService->getEntityFiles($this->schoolId,'driver',$driverId,'document'):[];
                $files=array_values(array_filter($files,fn($f)=>
                    (int)($f['user_id']??0)===(int)$this->userId &&
                    $this->isPrivateDriverDocument($f['entity_type'] ?? null, $f['file_category'] ?? null, $f['access_level'] ?? null)
                ));
            } else {
                $files = $this->pathService->getUserFiles(
                    $this->userId,
                    $this->schoolId,
                    $entityType,
                    $fileCategory
                );
            }

            foreach ($files as &$file) {
                $file['url'] = $this->pathService->getFileUrl($file['relative_path']);
                unset($file['file_path']);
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
            if (!is_scalar($fileId) || !ctype_digit((string)$fileId)) return ApiResponse::error('File not found',404);

            // Verify ownership/permission
            $query = "SELECT * FROM uploaded_files WHERE id = ? AND school_id = ? AND deleted_at IS NULL";
            $stmt = $this->db->prepare($query);
            $stmt->execute([$fileId, $this->schoolId]);
            $file = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$file) {
                return ApiResponse::error('Access denied', 403);
            }

            if ($this->isDriverActor($payload) && (!$this->isPrivateDriverDocument($file['entity_type'] ?? null, $file['file_category'] ?? null, $file['access_level'] ?? null) || (int)$file['user_id'] !== (int)$this->userId)) {
                return ApiResponse::error('Unauthorized', 403);
            }
            if ($file['file_category']==='profile' && (int)$file['user_id']!==(int)$this->userId)
                return ApiResponse::error('Access denied',403);
            if ($file['entity_type']!=='school' || $file['access_level']!=='school')
                CoreScope::entityAccess($this->db,$payload,$file['entity_type'],$file['entity_id']);

            // Only creator or admin can delete
            if ($file['uploaded_by'] != $this->userId && !in_array($payload['role'], ['admin'], true)) {
                return ApiResponse::error('Unauthorized', 403);
            }

            try { $this->pathService->resolveStoredFile($file['file_path']); }
            catch (DomainException $e) { return ApiResponse::error('Invalid file location', 403); }
            $success = $this->pathService->deleteFile($fileId, $this->schoolId);
            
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
            if (!is_scalar($fileId) || !ctype_digit((string)$fileId)) return ApiResponse::error('File not found',404);

            $query = "SELECT * FROM uploaded_files WHERE id = ? AND school_id = ? AND deleted_at IS NULL";
            $stmt = $this->db->prepare($query);
            $stmt->execute([$fileId, $this->schoolId]);
            $file = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$file) {
                return ApiResponse::error('Access denied', 403);
            }

            if ($this->isDriverActor($payload) && (!$this->isPrivateDriverDocument($file['entity_type'] ?? null, $file['file_category'] ?? null, $file['access_level'] ?? null) || (int)$file['user_id'] !== (int)$this->userId)) {
                return ApiResponse::error('Access denied', 403);
            }
            if ($file['file_category']==='profile' && (int)$file['user_id']!==(int)$this->userId)
                return ApiResponse::error('Access denied',403);
            if ($file['entity_type']!=='school' || $file['access_level']!=='school')
                CoreScope::entityAccess($this->db,$payload,$file['entity_type'],$file['entity_id']);

            // Check access level
            if ($file['access_level'] === 'private' && $file['user_id'] != $this->userId && !in_array($payload['role'], ['admin','master','owner','developer'], true)) {
                return ApiResponse::error('Access denied', 403);
            }

            return $this->streamPrivateFile($file,$payload);
        } catch (Exception $e) {
            return ApiResponse::error('Download failed: ' . $e->getMessage(), 500);
        }
    }

    private function streamPrivateFile(array $file,array $actor,bool $avatar=false) {
        try {
            try { $filePath = $this->pathService->resolveStoredFile($file['file_path']); }
            catch (DomainException $e) { return ApiResponse::error('Invalid file location', 403); }
            if ($filePath === false) return ApiResponse::error('File not found on disk', 404);

            if (!file_exists($filePath)) {
                return ApiResponse::error('File not found on disk', 404);
            }

            // Log access
            $this->pathService->logFileAccess(
                $file['id'],
                $actor['user_id'],
                $actor['school_id'],
                'downloaded',
                $_SERVER['REMOTE_ADDR'] ?? null,
                $_SERVER['HTTP_USER_AGENT'] ?? null
            );

            // Send file
            while(ob_get_level()>0)ob_end_clean();
            header('Content-Type: ' . $file['mime_type']);
            header('Content-Length: ' . $file['file_size']);
            header('Content-Disposition: '.($avatar?'inline':'attachment').'; filename="' . str_replace(['"',chr(10),chr(13)],'_',$file['file_name']) . '"');
            header('X-Content-Type-Options: nosniff');
            header('Cache-Control: private, no-store');
            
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
            if ($this->isDriverActor($payload)) return ApiResponse::error('Access denied', 403);
            $this->schoolId = $payload['school_id'];

            $structure = [
                'school_documents' => $this->pathService->getUploadPath($this->schoolId, 'school', null, 'document'),
                'students' => $this->pathService->getUploadPath($this->schoolId, 'student', 'sample', 'portfolio'),
                'teachers' => $this->pathService->getUploadPath($this->schoolId, 'teacher', 'sample', 'resources'),
                'classes' => $this->pathService->getUploadPath($this->schoolId, 'class', 'sample', 'resources'),
                'assignments' => $this->pathService->getUploadPath($this->schoolId, 'assignment', 'sample', 'submission'),
            ];

            $structure = array_map(fn($path)=>rtrim($this->pathService->getRelativePath($path,''), DIRECTORY_SEPARATOR), $structure);
            return ApiResponse::success($structure, 'Directory structure retrieved');

        } catch (Exception $e) {
            return ApiResponse::error('Failed to retrieve structure: ' . $e->getMessage(), 500);
        }
    }
}
