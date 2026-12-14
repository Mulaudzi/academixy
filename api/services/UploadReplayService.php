<?php
/** Legacy/batch transport replay protection. Never resumes an incomplete batch. */
class UploadReplayRejected extends RuntimeException {
    public function __construct(string $message,public readonly int $status){parent::__construct($message);}
}
class UploadReplayService {
    private ?string $gate=null;
    private int $id=0;
    private array $snapshot=[];
    private array $request=[];
    private bool $batch=false;
    public function __construct(private PDO $db,private UploadPathService $paths,private array $actor){}
    private function json(array $value):string{return json_encode($value,JSON_THROW_ON_ERROR|JSON_UNESCAPED_SLASHES|JSON_UNESCAPED_UNICODE);}
    private function identity():string {
        if(array_key_exists('HTTP_IDEMPOTENCY_KEY',$_SERVER)) {
            $key=$_SERVER['HTTP_IDEMPOTENCY_KEY'];
            if(!UploadOperationService::validKey($key))throw new UploadReplayRejected('Invalid upload idempotency key',422);
            return hash('sha256','explicit:'.$key);
        }
        // Native HTTP resends retain the serialized multipart boundary. A new
        // FormData serialization has a new boundary and remains a new intent.
        $type=$_SERVER['CONTENT_TYPE']??'';
        if(!is_string($type)||!preg_match('/^multipart\/form-data\s*;.*\bboundary=(?:"([^"\r\n]{1,70})"|([^;\s]{1,70}))(?:\s*;|\s*$)/iD',$type,$match))throw new UploadReplayRejected('Multipart upload identity is required',400);
        return hash('sha256','multipart:'.($match[1]!==''?$match[1]:$match[2]));
    }
    private function describe(array $file):array {
        $valid=($file['error']??null)===UPLOAD_ERR_OK&&is_string($file['tmp_name']??null)&&is_uploaded_file($file['tmp_name']);
        return ['name'=>is_string($file['name']??null)?$file['name']:null,'size'=>is_int($file['size']??null)?$file['size']:null,'error'=>$file['error']??null,
            'sha256'=>$valid?hash_file('sha256',$file['tmp_name']):null,'mime'=>$valid?UploadPathService::detectUploadedMime($file['tmp_name']):null];
    }
    private function update(string $state='IN_PROGRESS'):void {
        $q=$this->db->prepare('UPDATE upload_replay_receipts SET state=?,response_json=? WHERE id=? AND state=\'IN_PROGRESS\'');
        $q->execute([$state,$this->json($this->snapshot),$this->id]);
        if($q->rowCount()!==1)throw new RuntimeException('Replay progress unavailable');
    }
    /** Must be called inside the same transaction as metadata and its audit. */
    public function committed(int $index,int $fileId,array $data):void {
        if(!$this->db->inTransaction())throw new RuntimeException('Replay receipt requires the file transaction');
        $this->snapshot['results'][$index]=$this->batch
            ?['name'=>$this->request['files'][$index]['name'],'success'=>true,'outcome'=>'COMMITTED','size'=>$data['size'],'path'=>$data['path'],'url'=>$data['url']]
            :['success'=>true,'outcome'=>'COMMITTED','data'=>$data];
        $this->snapshot['committed'][(string)$index]=['id'=>$fileId,'sha256'=>$this->request['files'][$index]['sha256']];
        $this->update();
    }
    private function verifyCommitted():bool {
        foreach($this->snapshot['committed'] as $index=>$item) {
            $q=$this->db->prepare('SELECT * FROM uploaded_files WHERE id=? AND user_id=? AND school_id=?');$q->execute([$item['id'],$this->actor['user_id'],$this->actor['school_id']]);$file=$q->fetch(PDO::FETCH_ASSOC);
            if(!$file)throw new RuntimeException('Replay metadata unavailable');
            foreach(['entity_type','entity_id','file_category','access_level'] as $field)if((string)$file[$field]!== (string)$this->request[$field])throw new RuntimeException('Replay metadata scope changed');
            $expected=$this->request['files'][$index];
            if($file['file_name']!==$expected['name']||(int)$file['file_size']!==$expected['size']||$file['mime_type']!==$expected['mime'])throw new RuntimeException('Replay file identity changed');
            if($file['deleted_at']!==null)return false;
            $path=$this->paths->resolveStoredFile($file['file_path']);
            if(!$path||is_link($file['file_path'])||filesize($path)!==(int)$file['file_size']||!hash_equals($item['sha256'],hash_file('sha256',$path)))throw new RuntimeException('Replay private bytes unavailable');
        }
        return true;
    }
    private function uncertain():array {
        $data=$this->batch?($this->snapshot['results']??[]):['outcome'=>'OUTCOME_UNKNOWN'];
        return ApiResponse::error('Upload outcome could not be confirmed; do not resubmit this operation',503,$data)+['_legacy_upload_uncertain'=>true];
    }
    private function replay(array $row):array {
        $this->snapshot=json_decode($row['response_json'],true,512,JSON_THROW_ON_ERROR);
        if(!$this->verifyCommitted())return ApiResponse::error('Upload completed and was subsequently deleted',410,['outcome'=>'COMMITTED','deleted'=>true]);
        if($row['state']==='DONE') {http_response_code($this->snapshot['http_status']);return $this->snapshot['body'];}
        // A single committed file can be confirmed from its atomic receipt even
        // when its acknowledgement/final response was lost. A batch never starts
        // its absent suffix on replay, including after owner/process loss.
        if(!$this->batch&&($this->snapshot['results'][0]['outcome']??null)==='COMMITTED')return ApiResponse::success($this->snapshot['results'][0]['data']+['outcome'=>'COMMITTED'],'File uploaded successfully',201);
        return $this->uncertain();
    }
    public function run(array $files,array $params,bool $batch,callable $writer):array {
        $this->batch=$batch;
        try {
            if($this->db->inTransaction())throw new RuntimeException('Replay admission requires an independent connection');
            $key=$this->identity();$kind=$batch?'legacy_batch_v1':'legacy_single_v1';
            $this->request=['actor_user_id'=>(int)$this->actor['user_id'],'school_id'=>(int)$this->actor['school_id'],'kind'=>$kind,
                'entity_type'=>(string)$params['entity_type'],'entity_id'=>(int)$params['entity_id'],'file_category'=>(string)($params['file_category']??'document'),'access_level'=>(string)($params['access_level']??'private'),
                'files'=>array_map(fn($file)=>$this->describe($file),$files)];
            $json=$this->json($this->request);$hash=hash('sha256',$json);
            $gate='replay:'.substr(hash('sha256',$this->db->query('SELECT DATABASE()')->fetchColumn().'|'.$this->actor['user_id'].'|'.$this->actor['school_id'].'|'.$kind.'|'.$key),0,56);
            $q=$this->db->prepare('SELECT GET_LOCK(?,10)');$q->execute([$gate]);if((int)$q->fetchColumn()!==1)throw new RuntimeException('Replay owner is still resolving');$this->gate=$gate;
            $q=$this->db->prepare('SELECT * FROM upload_replay_receipts WHERE actor_user_id=? AND school_id=? AND operation_kind=? AND replay_key=?');$q->execute([$this->actor['user_id'],$this->actor['school_id'],$kind,$key]);$row=$q->fetch(PDO::FETCH_ASSOC);
            if($row){if(!hash_equals($row['request_hash'],$hash))throw new UploadReplayRejected('Upload identity cannot be reused with a changed payload',409);return $this->replay($row);}
            $this->snapshot=['results'=>array_map(fn($file)=>['name'=>is_string($file['name']??null)?$file['name']:'Upload file','success'=>false,'outcome'=>'NOT_STARTED','error'=>'Not started'], $files),'committed'=>[]];
            $q=$this->db->prepare('INSERT INTO upload_replay_receipts(actor_user_id,school_id,operation_kind,replay_key,request_hash,request_json,response_json) VALUES(?,?,?,?,?,?,?)');
            $q->execute([$this->actor['user_id'],$this->actor['school_id'],$kind,$key,$hash,$json,$this->json($this->snapshot)]);$this->id=(int)$this->db->lastInsertId();
            $results=[];$uncertain=false;$single=null;
            foreach($files as $index=>$file) {
                if($uncertain){$results[]=['name'=>is_string($file['name']??null)?$file['name']:'Upload file','success'=>false,'outcome'=>'NOT_STARTED','error'=>'Not started because an earlier upload could not be confirmed'];continue;}
                $this->snapshot['results'][$index]=['name'=>is_string($file['name']??null)?$file['name']:'Upload file','success'=>false,'outcome'=>'OUTCOME_UNKNOWN','error'=>'Upload attempt has not reached a confirmed outcome'];$this->update();
                $result=$writer($file,$this,$index);$single=$result;
                if($result['success'])$results[]=['name'=>$file['name'],'success'=>true,'outcome'=>'COMMITTED','size'=>$result['data']['size'],'path'=>$result['data']['path'],'url'=>$result['data']['url']];
                else {
                    $results[]=['name'=>is_string($file['name']??null)?$file['name']:'Upload file','success'=>false,'outcome'=>$result['outcome'],'error'=>$result['error']];
                    $uncertain=$result['outcome']==='OUTCOME_UNKNOWN';
                    if(!$uncertain){$this->snapshot['results'][$index]=end($results);unset($this->snapshot['committed'][(string)$index]);$this->update();}
                }
            }
            if($batch){$body=$uncertain?ApiResponse::error('Some upload outcomes could not be confirmed. Refresh files before retrying; do not resubmit the whole batch.',503,$results)+['_legacy_upload_uncertain'=>true]:ApiResponse::success($results,'Batch upload completed',201);$status=$uncertain?503:201;}
            elseif($single['success']){$body=ApiResponse::success($single['data']+['outcome'=>'COMMITTED'],'File uploaded successfully',201);$status=201;}
            else{$status=$single['status'];$body=ApiResponse::error($single['error'],$status,['outcome'=>$single['outcome']]);if($uncertain)$body['_legacy_upload_uncertain']=true;}
            // Unknown COMMIT outcomes never overwrite the atomic progress receipt,
            // and never cause additional file/database work during a resend.
            if(!$uncertain){$this->snapshot['body']=$body;$this->snapshot['http_status']=$status;$this->update('DONE');}
            return $body;
        }catch(UploadReplayRejected $error){return ApiResponse::error($error->getMessage(),$error->status,['outcome'=>'OUTCOME_UNKNOWN']);}
        catch(Throwable $error){error_log('Upload replay receipt could not be confirmed');return $this->uncertain();}
        finally {if($this->gate!==null)try{$q=$this->db->prepare('SELECT RELEASE_LOCK(?)');$q->execute([$this->gate]);}catch(Throwable $ignored){error_log('Upload replay gate release could not be confirmed');}}
    }
}
