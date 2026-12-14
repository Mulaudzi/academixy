<?php
/** Single private-document operation receipts; legacy/batch/photo contracts are separate. */
class UploadOperationRejected extends RuntimeException {
    public function __construct(string $message,public readonly int $status){parent::__construct($message);}
}
class UploadOperationService {
    private const KIND='private_document_v1';
    private int $started;
    public function __construct(private PDO $db,private UploadPathService $paths){$this->started=hrtime(true);}
    public static function validKey($key):bool{return is_string($key)&&preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/D',$key)===1;}
    private function trace(string $phase,?int $id=null,?Throwable $error=null):void {
        if(getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')return;
        $entry=['run'=>getenv('CHECKPOINT_RUN'),'pid'=>getmypid(),'phase'=>$phase,'operation_row'=>$id,'wall_time'=>microtime(true),'elapsed_ms'=>(hrtime(true)-$this->started)/1000000,'error_type'=>$error?get_class($error):null,'sqlstate'=>$error instanceof PDOException?$error->getCode():null];
        error_log('UPLOAD_OPERATION_TRACE '.json_encode($entry));
        // Diagnostic append only in the marked local checkpoint; never operation authority.
        if(is_dir('/runtime'))@file_put_contents('/runtime/upload-operation-trace.jsonl',json_encode($entry).PHP_EOL,FILE_APPEND);
    }
    private function find(array $actor,string $key,bool $lock=false):?array {
        $q=$this->db->prepare('SELECT * FROM upload_operations WHERE actor_user_id=? AND school_id=? AND operation_type=? AND operation_key=?'.($lock?' FOR UPDATE':''));
        $q->execute([$actor['user_id'],$actor['school_id'],self::KIND,$key]);return $q->fetch(PDO::FETCH_ASSOC)?:null;
    }
    private function result(string $key,string $outcome,int $status,string $message,array $extra=[]):array {
        return ['success'=>$status<400,'status'=>$status,'message'=>$message,'data'=>['operation'=>['key'=>$key,'outcome'=>$outcome]+$extra]];
    }
    public function status(array $actor,string $key):array {
        if(!self::validKey($key))return $this->result($key,'OUTCOME_UNKNOWN',404,'Upload operation not observed');
        try {
            $row=$this->find($actor,$key);
            if(!$row)return $this->result($key,'OUTCOME_UNKNOWN',404,'Upload operation not observed');
            $request=json_decode($row['request_json'],true,512,JSON_THROW_ON_ERROR);
            // These existing authority checks run before any work transaction or receipt disclosure.
            CoreScope::entityAccess($this->db,$actor,$request['entity_type'],$request['entity_id']);
            if($row['status']==='COMMITTED')return $this->committed($actor,$row);
            return $this->result($key,$row['status'],200,$row['status']==='IN_PROGRESS'?'Upload has not reached a confirmed outcome':'Upload attempt did not commit');
        }catch(Throwable $error){$this->trace('status_unavailable',null,$error);return $this->result($key,'OUTCOME_UNKNOWN',503,'Upload status could not be confirmed');}
    }
    private function committed(array $actor,array $row):array {
        $q=$this->db->prepare('SELECT * FROM uploaded_files WHERE id=? AND user_id=? AND school_id=?');$q->execute([$row['uploaded_file_id'],$actor['user_id'],$actor['school_id']]);$file=$q->fetch(PDO::FETCH_ASSOC);
        if(!$file)return $this->result($row['operation_key'],'OUTCOME_UNKNOWN',503,'Committed metadata is unavailable');
        $request=json_decode($row['request_json'],true,512,JSON_THROW_ON_ERROR);
        foreach(['entity_type','entity_id','file_category','access_level','file_name','file_size','mime_type']as$field)if((string)$file[$field]!== (string)$request[$field])return $this->result($row['operation_key'],'OUTCOME_UNKNOWN',503,'Committed metadata identity could not be confirmed');
        if($file['deleted_at']!==null)return $this->result($row['operation_key'],'COMMITTED',410,'Upload completed and was subsequently deleted',['deleted'=>true]);
        try{$path=$this->paths->resolveStoredFile($file['file_path']);$ok=$path&&!is_link($file['file_path'])&&filesize($path)===(int)$file['file_size']&&hash_equals($row['content_sha256'],hash_file('sha256',$path));}catch(Throwable $error){$ok=false;}
        if(!$ok)return $this->result($row['operation_key'],'OUTCOME_UNKNOWN',503,'Committed private bytes could not be confirmed',['metadata_committed'=>true]);
        $result=$this->result($row['operation_key'],'COMMITTED',201,'Document upload confirmed',['file_id'=>(int)$file['id'],'sha256'=>$row['content_sha256']]);
        $result['data']+=['filename'=>basename($file['file_path']),'original_name'=>$file['file_name'],'path'=>$file['relative_path'],'url'=>'/api/uploads/download/'.(int)$file['id'],'size'=>(int)$file['file_size'],'entity_type'=>$file['entity_type'],'entity_id'=>(int)$file['entity_id'],'category'=>$file['file_category']];return $result;
    }
    private function ownedPath(array $row):string {
        $request=json_decode($row['request_json'],true,512,JSON_THROW_ON_ERROR);
        $directory=$this->paths->getUploadPath($row['school_id'],$request['entity_type'],$request['entity_id'],'document');
        $extension=substr(preg_replace('/[^A-Za-z0-9]/','_',strtolower(pathinfo($request['file_name'],PATHINFO_EXTENSION))),0,30);
        return $directory.DIRECTORY_SEPARATOR.'op_'.$row['id'].'_'.$row['request_hash'].($extension!==''?'.'.$extension:'');
    }
    private function references(string $path):bool {
        $q=$this->db->prepare('SELECT id FROM uploaded_files WHERE file_path=? LIMIT 1');$q->execute([$path]);return (bool)$q->fetchColumn();
    }
    /** Reacquire operation ownership after rollback; another retry may already have committed. */
    private function failed(array $actor,string $key,string $hash,?string $path,bool $partial):string {
        try {
            $this->db->beginTransaction();$row=$this->find($actor,$key,true);
            if(!$row||!hash_equals($row['request_hash'],$hash))throw new RuntimeException('Receipt changed');
            if($row['status']==='COMMITTED'){$this->db->rollBack();return 'OUTCOME_UNKNOWN';}
            $owned=$this->ownedPath($row);if($path!==null&&$path!==$owned)throw new RuntimeException('Staged ownership changed');$path=$owned;
            $partial=$partial||file_exists($path);
            if($path!==null&&file_exists($path)) {
                if(is_link($path)||$this->references($path))throw new RuntimeException('Private bytes must be retained');
                $resolved=$this->paths->resolveStoredFile($path);
                if(!$resolved||$resolved!==$path||!@unlink($path))throw new RuntimeException('Owned staged cleanup could not be confirmed');
            }
            $state=str_starts_with($row['status'],'FAILED_')?$row['status']:($partial?'FAILED_AFTER_PARTIAL_WORK':'FAILED_BEFORE_COMMIT');
            $q=$this->db->prepare('UPDATE upload_operations SET status=? WHERE id=? AND status<>?');$q->execute([$state,$row['id'],'COMMITTED']);$this->db->commit();return $state;
        }catch(Throwable $error){if($this->db->inTransaction())try{$this->db->rollBack();}catch(Throwable $ignored){}$this->trace('cleanup_unconfirmed',null,$error);return 'OUTCOME_UNKNOWN';}
    }
    public function upload(array $actor,string $key,array $params,array $file):array {
        if(!self::validKey($key))return $this->result($key,'OUTCOME_UNKNOWN',422,'A canonical upload operation key is required');
        if($this->db->inTransaction())return $this->result($key,'OUTCOME_UNKNOWN',503,'Upload requires an independent transaction');
        $path=null;$hash=null;$id=null;$working=false;$commitAttempted=false;$partial=false;$gate=null;
        try {
            $this->trace('entered');
            // A malformed retry must not overwrite or misclassify an already observed identity.
            if(($file['error']??null)!==UPLOAD_ERR_OK||!is_string($file['name']??null)||!is_string($file['tmp_name']??null)||!is_int($file['size']??null)||$file['size']<0||!is_uploaded_file($file['tmp_name']))return $this->result($key,'OUTCOME_UNKNOWN',422,'Upload payload is incomplete; check the operation status');
            $mime=UploadPathService::detectUploadedMime($file['tmp_name']);$content=hash_file('sha256',$file['tmp_name']);
            if($mime===null)return $this->result($key,'OUTCOME_UNKNOWN',422,'File type could not be identified; use a PDF or supported image');
            if(!is_string($content)||filesize($file['tmp_name'])!==$file['size'])throw new RuntimeException('Unconfirmed incoming bytes');
            $request=['kind'=>self::KIND,'actor_user_id'=>(int)$actor['user_id'],'school_id'=>(int)$actor['school_id'],'entity_type'=>(string)($params['entity_type']??'user'),'entity_id'=>(int)($params['entity_id']??$actor['user_id']),'file_category'=>(string)($params['file_category']??'document'),'access_level'=>(string)($params['access_level']??'private'),'file_name'=>$file['name'],'file_size'=>$file['size'],'mime_type'=>$mime,'content_sha256'=>$content];
            $json=json_encode($request,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE|JSON_UNESCAPED_SLASHES);$hash=hash('sha256',$json);
            // Serialize a single identity before INSERT takes actor FK locks. Otherwise a
            // duplicate reservation can hold a shared actor lock while waiting for this
            // operation row, deadlocking the writer's exclusive quota lock.
            $gateName='upload:'.substr(hash('sha256',$this->db->query('SELECT DATABASE()')->fetchColumn().'|'.$actor['user_id'].'|'.$actor['school_id'].'|'.self::KIND.'|'.$key),0,56);
            $q=$this->db->prepare('SELECT GET_LOCK(?,10)');$q->execute([$gateName]);
            if((int)$q->fetchColumn()!==1)return $this->result($key,'OUTCOME_UNKNOWN',503,'Another request is still resolving this operation');
            $gate=$gateName;
            $q=$this->db->prepare("INSERT INTO upload_operations(actor_user_id,school_id,operation_type,operation_key,request_hash,content_sha256,request_json) VALUES(?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE operation_key=VALUES(operation_key)");
            $q->execute([$actor['user_id'],$actor['school_id'],self::KIND,$key,$hash,$content,$json]);$this->trace('reserved');
            $this->db->beginTransaction();$working=true;$row=$this->find($actor,$key,true);$id=$row?(int)$row['id']:null;
            if(!$row)throw new RuntimeException('Receipt unavailable');
            if(!hash_equals($row['request_hash'],$hash)){$this->db->rollBack();$working=false;return $this->result($key,'OUTCOME_UNKNOWN',409,'Operation key cannot be reused for a changed payload');}
            $this->trace('operation_locked',$id);
            if($row['status']==='COMMITTED'){$this->db->rollBack();$working=false;return $this->committed($actor,$row);}
            if(str_starts_with($row['status'],'FAILED_')){$this->db->rollBack();$working=false;return $this->result($key,$row['status'],422,'This operation failed without a commit; use a new key for a new attempt');}
            if($request['file_category']!=='document'||$request['access_level']!=='private')throw new UploadOperationRejected('Recovery operations support private documents only',422);
            $errors=$this->paths->validateFile($file['name'],$file['size'],$mime);if($errors)throw new UploadOperationRejected(implode(', ',$errors),400);
            $q=$this->db->prepare("UPDATE upload_operations SET status='IN_PROGRESS' WHERE id=?");$q->execute([$id]);
            $this->trace('user_lock_wait',$id);$q=$this->db->prepare("SELECT id FROM users WHERE id=? AND status='active' FOR UPDATE");$q->execute([$actor['user_id']]);
            if(!$q->fetchColumn())throw new UploadOperationRejected('Account is not active',401);
            $this->trace('user_locked',$id);$quota=$this->paths->getUploadQuota($actor['user_id']);
            if($quota['total_uploaded_mb']+$file['size']/1048576>$quota['upload_limit_mb'])throw new UploadOperationRejected('Upload quota exceeded',413);
            $directory=$this->paths->getUploadPath($actor['school_id'],$request['entity_type'],$request['entity_id'],'document');$this->paths->ensureDirectoryExists($directory);
            $path=$this->ownedPath($row);$filename=basename($path);$this->trace('stage_begin',$id);
            if(is_link($path)||$this->references($path))throw new RuntimeException('Staged destination cannot be adopted');
            if(file_exists($path)) {
                $resolved=$this->paths->resolveStoredFile($path);
                if(!$resolved||$resolved!==$path)throw new RuntimeException('Invalid operation-owned stage');
                if(filesize($path)!==$file['size']||!hash_equals($content,hash_file('sha256',$path)))if(!@unlink($path))throw new RuntimeException('Incomplete owned stage cannot be replaced');
            }
            if(!file_exists($path)) {
                $reserved=@fopen($path,'x');if($reserved===false)throw new RuntimeException('Private destination unavailable');fclose($reserved);$partial=true;
                if(!@chmod($path,0600)||!@move_uploaded_file($file['tmp_name'],$path)||!@chmod($path,0600))throw new RuntimeException('Private write could not be completed');
            }else $partial=true;
            clearstatcache(true,$path);$handle=@fopen($path,'r+b');if(!$handle)throw new RuntimeException('Private bytes could not be opened');
            try{if(!fflush($handle)||(function_exists('fsync')&&!fsync($handle)))throw new RuntimeException('Private flush could not be confirmed');}finally{fclose($handle);}
            if(filesize($path)!==$file['size']||!hash_equals($content,hash_file('sha256',$path)))throw new RuntimeException('Private bytes changed');
            $this->trace('stage_verified',$id);$relative=$this->paths->getRelativePath($directory,$filename);
            if(!$this->paths->saveFileMetadata($actor['school_id'],$actor['user_id'],$request['entity_type'],$request['entity_id'],'document',$file['name'],$relative,$file['size'],$mime,'private'))throw new RuntimeException('Metadata unavailable');
            $fileId=(int)$this->db->lastInsertId();if($fileId<1||!$this->paths->logFileAccess($fileId,$actor['user_id'],$actor['school_id'],'uploaded',$_SERVER['REMOTE_ADDR']??null,$_SERVER['HTTP_USER_AGENT']??null))throw new RuntimeException('Upload audit unavailable');
            $q=$this->db->prepare("UPDATE upload_operations SET status='COMMITTED',uploaded_file_id=? WHERE id=?");$q->execute([$fileId,$id]);
            $this->trace('commit_begin',$id);$commitAttempted=true;$this->db->commit();$working=false;$path=null;$row['status']='COMMITTED';$row['uploaded_file_id']=$fileId;$this->trace('committed',$id);return $this->committed($actor,$row);
        }catch(Throwable $error){
            $rolledBack=false;if($working&&$this->db->inTransaction())try{$rolledBack=$this->db->rollBack();}catch(Throwable $ignored){}
            $this->trace('attempt_error',$id,$error);
            $state=$rolledBack&&$hash!==null?$this->failed($actor,$key,$hash,$path,$partial):'OUTCOME_UNKNOWN';
            // Commit acknowledgement uncertainty never authorizes deleting possibly committed bytes.
            if($commitAttempted&&!$rolledBack)$state='OUTCOME_UNKNOWN';
            return $this->result($key,$state,$error instanceof UploadOperationRejected?$error->status:503,$error instanceof UploadOperationRejected?$error->getMessage():'Upload outcome could not be confirmed; check its status');
        }finally{
            if($gate!==null)try{$q=$this->db->prepare('SELECT RELEASE_LOCK(?)');$q->execute([$gate]);}catch(Throwable $ignored){$this->trace('operation_gate_release_unconfirmed',$id);}
        }
    }
}
