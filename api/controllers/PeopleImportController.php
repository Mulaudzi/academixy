<?php
require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../middleware/RBACMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../services/CoreAccount.php';
require_once __DIR__.'/../services/JsonTextField.php';
require_once __DIR__.'/../services/DomainEventService.php';

/** Atomic, replay-safe CSV imports for the people directories. */
class PeopleImportController {
    private PDO $db;
    private const MAX_BYTES=1048576;
    private const MAX_ROWS=200;
    private const SPECS=[
        'students'=>['permission'=>'students.create','headers'=>['first_name','last_name','email','phone','date_of_birth','gender','grade','class_code','parent_code','relationship','address','medical_info','emergency_contact']],
        'teachers'=>['permission'=>'teachers.create','headers'=>['first_name','last_name','email','phone','qualification','specialization','experience_years','hire_date']],
        'parents'=>['permission'=>'parents.create','headers'=>['first_name','last_name','email','phone','alternate_phone','occupation','address','city','postal_code','student_code','relationship']],
        'staff'=>['permission'=>'staff.create','headers'=>['first_name','last_name','email','phone','department','position','hire_date','address']],
        'drivers'=>['permission'=>'drivers.create','headers'=>['first_name','last_name','email','phone','license_number','license_class','license_expiry_date','emergency_contact_name','emergency_contact_phone','employment_date','blood_type','years_experience']],
    ];

    public function __construct(){ $this->db=getDB(); }

    public function preview(string $resource,array $data): array {
        $spec=$this->spec($resource);if(!$spec)return $this->fail('Import resource not found',404);$actor=RBACMiddleware::requirePermission($spec['permission']);
        $csv=$data['csv']??null;
        if(!is_string($csv)||$csv==='')return $this->fail('CSV content is required',422);
        if(strlen($csv)>self::MAX_BYTES)return $this->fail('The CSV must be 1 MB or smaller',413);
        try{$parsed=$this->parseCsv($csv);}catch(DomainException $error){return $this->fail($error->getMessage(),422);}
        if(count($parsed)<2)return $this->fail('The CSV needs a header and at least one data row',422);
        $headers=array_map(fn($value)=>trim((string)$value),array_shift($parsed));
        if(count(array_unique($headers))!==count($headers))return $this->fail('CSV headers must be unique',422);
        $unknown=array_values(array_diff($headers,$spec['headers']));
        if($unknown)return $this->fail('Unknown columns: '.implode(', ',$unknown),422);
        foreach(['first_name','last_name'] as $required)if(!in_array($required,$headers,true))return $this->fail("Missing required column: {$required}",422);
        if(count($parsed)>self::MAX_ROWS)return $this->fail('A single import is limited to 200 records',422);
        $rows=[];$errors=[];$emails=[];
        foreach($parsed as $offset=>$values){
            $line=$offset+2;
            if(count($values)!==count($headers)){$errors[]=$this->rowError($line,'Column count does not match the header');continue;}
            $row=array_fill_keys($spec['headers'],'');foreach($headers as $index=>$header)$row[$header]=trim((string)$values[$index]);
            $rowErrors=$this->validateRow($resource,$row,(int)$actor['school_id'],$emails);
            if($rowErrors)foreach($rowErrors as $message)$errors[]=$this->rowError($line,$message);
            $rows[]=['row'=>$line,'values'=>$row];
        }
        if($errors)return ApiResponse::success(['valid'=>false,'rows'=>$this->safePreview($rows),'errors'=>$errors],'CSV validation failed');
        $preview=['resource'=>$resource,'rows'=>$rows];$json=json_encode($preview,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);$hash=hash('sha256',$resource."\n".$csv);
        $prior=$this->db->prepare('SELECT import_token,state FROM people_imports WHERE actor_user_id=? AND school_id=? AND resource=? AND request_hash=?');$prior->execute([$actor['user_id'],$actor['school_id'],$resource,$hash]);$existing=$prior->fetch(PDO::FETCH_ASSOC);
        if($existing)return ApiResponse::success(['valid'=>true,'token'=>$existing['import_token'],'state'=>$existing['state'],'rows'=>$this->safePreview($rows),'errors'=>[]],'Existing CSV preview recovered');
        $token=$this->uuid();
        $statement=$this->db->prepare('INSERT INTO people_imports(import_token,actor_user_id,school_id,resource,request_hash,preview_json) VALUES(?,?,?,?,?,?)');
        try{$statement->execute([$token,$actor['user_id'],$actor['school_id'],$resource,$hash,$json]);}
        catch(PDOException $error){
            if($error->getCode()!=='23000')throw $error;
            $prior->execute([$actor['user_id'],$actor['school_id'],$resource,$hash]);$existing=$prior->fetch(PDO::FETCH_ASSOC);
            if(!$existing)throw $error;
            return ApiResponse::success(['valid'=>true,'token'=>$existing['import_token'],'state'=>$existing['state'],'rows'=>$this->safePreview($rows),'errors'=>[]],'Existing CSV preview recovered');
        }
        return ApiResponse::success(['valid'=>true,'token'=>$token,'rows'=>$this->safePreview($rows),'errors'=>[]],'CSV preview is ready');
    }

    public function commit(string $resource,array $data): array {
        $spec=$this->spec($resource);if(!$spec)return $this->fail('Import resource not found',404);$actor=RBACMiddleware::requirePermission($spec['permission']);$token=$data['token']??'';
        if(!is_string($token)||!preg_match('/^[0-9a-f-]{36}$/D',$token))return $this->fail('A valid import token is required',422);
        $lock='people-import:'.hash('sha256',$token);$lockStatement=$this->db->prepare('SELECT GET_LOCK(?,10)');$lockStatement->execute([$lock]);
        if((int)$lockStatement->fetchColumn()!==1)return $this->fail('This import is already being committed',409);
        try{
            $this->db->beginTransaction();
            $query=$this->db->prepare('SELECT * FROM people_imports WHERE import_token=? AND actor_user_id=? AND school_id=? AND resource=? FOR UPDATE');
            $query->execute([$token,$actor['user_id'],$actor['school_id'],$resource]);$receipt=$query->fetch(PDO::FETCH_ASSOC);
            if(!$receipt){$this->db->rollBack();return $this->fail('Import preview not found',404);}
            if($receipt['state']!=='PREVIEWED'){$response=json_decode($receipt['response_json'],true,512,JSON_THROW_ON_ERROR);$this->db->commit();http_response_code((int)$response['status']);return $response['body'];}
            $preview=json_decode($receipt['preview_json'],true,512,JSON_THROW_ON_ERROR);$created=[];
            try{
                foreach($preview['rows'] as $item)$created[]=$this->insertRow($resource,$item,$actor);
                $body=ApiResponse::success(['token'=>$token,'outcome'=>'COMMITTED','created'=>$created,'count'=>count($created)],count($created).' records imported');
                $stored=json_encode(['status'=>201,'body'=>$body],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
                $update=$this->db->prepare("UPDATE people_imports SET state='COMMITTED',preview_json='{\"redacted\":true}',response_json=?,committed_at=NOW() WHERE id=? AND state='PREVIEWED'");$update->execute([$stored,$receipt['id']]);
                $this->audit($actor,$resource,$token,count($created));
                (new DomainEventService($this->db))->append(
                    (int)$actor['school_id'],(int)$actor['user_id'],'people_import',(string)$receipt['id'],'people_import.committed',
                    ['import_token'=>$token,'resource'=>$resource,'count'=>count($created),'created'=>$created],
                    "people-import:{$token}:committed"
                );
            }catch(Throwable $error){
                if($this->db->inTransaction())$this->db->rollBack();
                return $this->fail($error instanceof DomainException?$error->getMessage():'Import could not be committed; no records were created',409);
            }
            try{$this->db->commit();}catch(Throwable $error){return $this->uncertain();}
            http_response_code(201);return $body;
        }finally{
            if($this->db->inTransaction())$this->db->rollBack();
            try{$release=$this->db->prepare('SELECT RELEASE_LOCK(?)');$release->execute([$lock]);}catch(Throwable $ignored){}
        }
    }

    public function status(string $resource,string $token): array {
        $spec=$this->spec($resource);if(!$spec)return $this->fail('Import resource not found',404);$actor=RBACMiddleware::requirePermission($spec['permission']);
        if(!preg_match('/^[0-9a-f-]{36}$/D',$token))return $this->fail('A valid import token is required',422);
        header('Cache-Control: private, no-store, max-age=0');header('Pragma: no-cache');
        $query=$this->db->prepare('SELECT state,response_json FROM people_imports WHERE import_token=? AND actor_user_id=? AND school_id=? AND resource=?');
        $query->execute([$token,$actor['user_id'],$actor['school_id'],$resource]);$receipt=$query->fetch(PDO::FETCH_ASSOC);
        if(!$receipt)return $this->fail('Import preview not found',404);
        if($receipt['state']==='PREVIEWED')return ApiResponse::success(['token'=>$token,'outcome'=>'PREVIEWED','retryable'=>true],'No committed receipt was found; retry the same import token');
        if($receipt['state']!=='COMMITTED'||!is_string($receipt['response_json'])||$receipt['response_json']==='')return $this->fail('Import receipt is invalid',500);
        try{$stored=json_decode($receipt['response_json'],true,512,JSON_THROW_ON_ERROR);}catch(JsonException $error){return $this->fail('Import receipt is invalid',500);}
        $body=$stored['body']??null;
        if(!is_array($body)||($body['success']??false)!==true||($body['data']['outcome']??null)!=='COMMITTED')return $this->fail('Import receipt is invalid',500);
        return ApiResponse::success($body['data'],'Committed import receipt recovered');
    }

    private function spec(string $resource): ?array {return self::SPECS[$resource]??null;}
    private function parseCsv(string $csv): array {
        $csv=preg_replace('/^\xEF\xBB\xBF/','',$csv);$stream=fopen('php://temp','r+');fwrite($stream,$csv);rewind($stream);$rows=[];
        while(($row=fgetcsv($stream,0,',','"',''))!==false){if($row===[null])continue;$rows[]=$row;}fclose($stream);
        if(substr_count($csv,'"')%2!==0)throw new DomainException('The CSV contains an unclosed quoted value');
        return $rows;
    }
    private function validateRow(string $resource,array &$row,int $school,array &$emails): array {
        $errors=[];foreach(['first_name','last_name'] as $field)if(($row[$field]??'')==='')$errors[]="{$field} is required";
        if($resource==='drivers')foreach(['email','license_number','license_expiry_date','emergency_contact_name','emergency_contact_phone']as$field)if(($row[$field]??'')==='')$errors[]="{$field} is required";
        $limits=['first_name'=>100,'last_name'=>100,'email'=>255,'phone'=>50,'grade'=>50,'class_code'=>13,'parent_code'=>13,'student_code'=>13,'relationship'=>20,'emergency_contact'=>255,'qualification'=>255,'specialization'=>255,'alternate_phone'=>50,'occupation'=>100,'city'=>100,'postal_code'=>20,'department'=>100,'position'=>100,'license_number'=>100,'license_class'=>50,'emergency_contact_name'=>255,'emergency_contact_phone'=>20,'blood_type'=>10];
        foreach($limits as $field=>$limit)if(($row[$field]??'')!==''&&$this->length($row[$field])>$limit)$errors[]="{$field} must be {$limit} characters or fewer";
        if(($row['email']??'')!==''){
            $row['email']=strtolower($row['email']);if(!filter_var($row['email'],FILTER_VALIDATE_EMAIL))$errors[]='Email is invalid';
            elseif(isset($emails[$row['email']]))$errors[]='Email is duplicated in this CSV';else{$emails[$row['email']]=true;$q=$this->db->prepare('SELECT id FROM users WHERE email=?');$q->execute([$row['email']]);if($q->fetch())$errors[]='Email already belongs to an account';}
        }
        foreach(['date_of_birth','hire_date','license_expiry_date','employment_date'] as $field)if(($row[$field]??'')!==''&&!$this->date($row[$field]))$errors[]="{$field} must use YYYY-MM-DD";
        if(($row['gender']??'')!==''&&!in_array($row['gender'],['male','female','other'],true))$errors[]='Gender must be male, female or other';
        foreach(['experience_years','years_experience']as$field)if(($row[$field]??'')!==''&&(!ctype_digit($row[$field])||(int)$row[$field]>80))$errors[]="{$field} must be between 0 and 80";
        foreach(['class_code'=>'classes','parent_code'=>'parents','student_code'=>'students'] as $field=>$table)if(($row[$field]??'')!==''){try{$id=$this->codeId($table,$field,$row[$field],$school);if(!$id)$errors[]="{$field} was not found in this school";else$row[substr($field,0,-5).'_id']=$id;}catch(DomainException $error){$errors[]=$error->getMessage();}}
        if(($row['relationship']??'')!==''&&!in_array($row['relationship'],['father','mother','guardian','grandparent','sibling','other'],true))$errors[]='Relationship is invalid';
        return $errors;
    }
    private function insertRow(string $resource,array $item,array $actor): array {
        $data=$item['values'];$school=(int)$actor['school_id'];
        foreach(['class_code'=>'classes','parent_code'=>'parents','student_code'=>'students'] as $field=>$table)if(($data[$field]??'')!==''){$resolved=$this->codeId($table,$field,$data[$field],$school);$idField=substr($field,0,-5).'_id';if(!$resolved||$resolved!==(int)($data[$idField]??0))throw new DomainException("{$field} changed after preview; preview the CSV again");$data[$idField]=$resolved;}
        if(($data['email']??'')!==''){$existing=$this->db->prepare('SELECT id FROM users WHERE email=? FOR UPDATE');$existing->execute([$data['email']]);if($existing->fetch())throw new DomainException('An email from this import now belongs to an account; preview the CSV again');}
        $user=CoreAccount::link($this->db,$data,$actor,rtrim($resource,'s'));$code=$this->code();
        if($resource==='students'){
            $number='STU'.date('Y').strtoupper(bin2hex(random_bytes(5)));$q=$this->db->prepare("INSERT INTO students(student_id,user_id,school_id,first_name,last_name,date_of_birth,gender,grade,class_id,address,medical_info,emergency_contact,student_code,status,admission_date,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'active',NOW(),NOW())");
            $q->execute([$number,$user,$school,$data['first_name'],$data['last_name'],$data['date_of_birth']?:null,$data['gender']?:null,$data['grade']?:'Grade 1',$data['class_id']??null,$data['address']?:null,JsonTextField::encodeNullable($data['medical_info']?:null),$data['emergency_contact']?:null,$code]);$id=(int)$this->db->lastInsertId();
            if(!empty($data['parent_id']))$this->db->prepare('INSERT INTO student_parents(student_id,parent_id,relation) VALUES(?,?,?)')->execute([$id,$data['parent_id'],$data['relationship']?:'guardian']);
            return ['row'=>$item['row'],'code'=>$code,'record_id'=>$number];
        }
        if($resource==='teachers'){
            $number='TCH'.date('Y').strtoupper(bin2hex(random_bytes(5)));$q=$this->db->prepare("INSERT INTO teachers(employee_id,user_id,school_id,first_name,last_name,email,phone,qualification,specialization,experience_years,hire_date,teacher_code,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?, 'active',NOW())");
            $q->execute([$number,$user,$school,$data['first_name'],$data['last_name'],$data['email']?:null,$data['phone']?:null,$data['qualification']?:null,$data['specialization']?:null,$data['experience_years']?:0,$data['hire_date']?:date('Y-m-d'),$code]);return ['row'=>$item['row'],'code'=>$code,'record_id'=>$number];
        }
        if($resource==='parents'){
            $number='PAR'.date('Y').strtoupper(bin2hex(random_bytes(5)));$q=$this->db->prepare("INSERT INTO parents(parent_id,user_id,school_id,first_name,last_name,email,phone,alternate_phone,occupation,address,city,postal_code,preferred_contact,parent_code,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?, 'email',?,'active',NOW())");
            $q->execute([$number,$user,$school,$data['first_name'],$data['last_name'],$data['email']?:null,$data['phone']?:null,$data['alternate_phone']?:null,$data['occupation']?:null,$data['address']?:null,$data['city']?:null,$data['postal_code']?:null,$code]);$id=(int)$this->db->lastInsertId();
            if(!empty($data['student_id']))$this->db->prepare('INSERT INTO student_parents(student_id,parent_id,relation) VALUES(?,?,?)')->execute([$data['student_id'],$id,$data['relationship']?:'guardian']);
            return ['row'=>$item['row'],'code'=>$code,'record_id'=>$number];
        }
        if($resource==='drivers'){
            $q=$this->db->prepare("INSERT INTO drivers(user_id,school_id,license_number,license_class,license_expiry_date,blood_type,emergency_contact_name,emergency_contact_phone,employment_date,employment_status,years_experience,drivers_code,created_at) VALUES(?,?,?,?,?,?,?,?,?,'active',?,?,NOW())");
            $q->execute([$user,$school,$data['license_number'],$data['license_class']?:'C',$data['license_expiry_date'],$data['blood_type']?:null,$data['emergency_contact_name'],$data['emergency_contact_phone'],$data['employment_date']?:date('Y-m-d'),$data['years_experience']?:0,$code]);
            return ['row'=>$item['row'],'code'=>$code,'record_id'=>(string)$this->db->lastInsertId()];
        }
        $number='STF'.date('Y').strtoupper(bin2hex(random_bytes(5)));$q=$this->db->prepare("INSERT INTO staff(employee_id,user_id,school_id,first_name,last_name,email,phone,department,position,hire_date,address,staff_code,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?, 'active',NOW())");
        $q->execute([$number,$user,$school,$data['first_name'],$data['last_name'],$data['email']?:null,$data['phone']?:null,$data['department']?:null,$data['position']?:null,$data['hire_date']?:date('Y-m-d'),$data['address']?:null,$code]);return ['row'=>$item['row'],'code'=>$code,'record_id'=>$number];
    }
    private function codeId(string $table,string $column,string $value,int $school): ?int {$allowed=['classes'=>'class_code','parents'=>'parent_code','students'=>'student_code'];if(($allowed[$table]??null)!==$column)return null;$q=$this->db->prepare("SELECT id FROM `{$table}` WHERE `{$column}`=? AND school_id=? ORDER BY id LIMIT 2");$q->execute([$value,$school]);$ids=$q->fetchAll(PDO::FETCH_COLUMN);if(count($ids)>1)throw new DomainException("{$column} is ambiguous in this school; repair duplicate stable codes before importing");return $ids?(int)$ids[0]:null;}
    private function safePreview(array $rows): array {return array_map(function($item){$values=$item['values'];unset($values['password'],$values['class_id'],$values['parent_id'],$values['student_id']);return ['row'=>$item['row'],'values'=>$values];},$rows);}
    private function rowError(int $row,string $message): array {return ['row'=>$row,'message'=>$message];}
    private function date(string $value): bool {$date=DateTimeImmutable::createFromFormat('!Y-m-d',$value);return $date&&$date->format('Y-m-d')===$value;}
    private function length(string $value): int {if(function_exists('mb_strlen'))return mb_strlen($value,'UTF-8');preg_match_all('/./us',$value,$matches);return count($matches[0]);}
    private function code(): string {return substr(bin2hex(random_bytes(7)),0,13);}
    private function uuid(): string {$hex=bin2hex(random_bytes(16));return substr($hex,0,8).'-'.substr($hex,8,4).'-4'.substr($hex,13,3).'-'.dechex((hexdec($hex[16])&3)|8).substr($hex,17,3).'-'.substr($hex,20);}
    private function audit(array $actor,string $resource,string $token,int $count): void {$q=$this->db->prepare("INSERT INTO audit_logs(school_id,user_id,action,entity_type,new_values,ip_address,user_agent) VALUES(?,?,'people_import.committed','people_import',?,?,?)");$q->execute([$actor['school_id'],$actor['user_id'],json_encode(['token'=>$token,'resource'=>$resource,'count'=>$count],JSON_THROW_ON_ERROR),$_SERVER['REMOTE_ADDR']??'unknown',$_SERVER['HTTP_USER_AGENT']??'unknown']);}
    private function fail(string $message,int $status): array {http_response_code($status);return ['success'=>false,'message'=>$message,'data'=>null];}
    private function uncertain(): array {http_response_code(503);return ['success'=>false,'message'=>'The import outcome could not be confirmed. Retry the same import token to reconcile it; do not start a replacement import.','data'=>['outcome'=>'OUTCOME_UNKNOWN']];}
}
