<?php
require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../middleware/RBACMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../services/CoreAccount.php';
require_once __DIR__.'/../services/JsonTextField.php';
require_once __DIR__.'/../services/DomainEventService.php';
require_once __DIR__.'/../services/ContactSyncService.php';
require_once __DIR__.'/../services/PeopleImportFieldValidator.php';
require_once __DIR__.'/../services/WorkbookReferenceGraph.php';

/** Atomic, replay-safe CSV imports for people and foundational academic records. */
class PeopleImportController {
    private PDO $db;
    private const MAX_BYTES=1048576;
    private const MAX_ROWS=200;
    private const WORKBOOK_ORDER=['teachers','staff','drivers','subjects','classes','parents','students','admissions'];
    private const SPECS=[
        'students'=>['permission'=>'students.create','required'=>['first_name','last_name'],'headers'=>['first_name','last_name','email','phone','date_of_birth','gender','grade','class_code','parent_code','relationship','address','medical_info','emergency_contact']],
        'teachers'=>['permission'=>'teachers.create','required'=>['first_name','last_name'],'headers'=>['first_name','last_name','email','phone','qualification','specialization','experience_years','hire_date']],
        'parents'=>['permission'=>'parents.create','required'=>['first_name','last_name'],'headers'=>['first_name','last_name','email','phone','alternate_phone','occupation','address','city','postal_code','student_code','relationship']],
        'staff'=>['permission'=>'staff.create','required'=>['first_name','last_name'],'headers'=>['first_name','last_name','email','phone','department','position','hire_date','address']],
        'drivers'=>['permission'=>'drivers.create','required'=>['first_name','last_name','email','license_number','license_expiry_date','emergency_contact_name','emergency_contact_phone'],'headers'=>['first_name','last_name','email','phone','license_number','license_class','license_expiry_date','emergency_contact_name','emergency_contact_phone','employment_date','blood_type','years_experience']],
        'classes'=>['permission'=>'classes.create','required'=>['name','grade'],'headers'=>['name','grade','section','teacher_code','capacity','academic_year']],
        'subjects'=>['permission'=>'subjects.create','required'=>['name'],'headers'=>['name','code','description','credits','is_elective']],
        'admissions'=>['permission'=>'admissions.create','required'=>['first_name','last_name','date_of_birth','grade_applying','parent_name','parent_phone'],'headers'=>['first_name','last_name','date_of_birth','gender','grade_applying','academic_year','parent_name','parent_email','parent_phone','address','previous_school']],
    ];
    private const WORKBOOK_FIELDS=[
        'teachers'=>['import_ref'],'classes'=>['import_ref','teacher_ref'],'parents'=>['import_ref','student_ref'],'students'=>['import_ref','class_ref','parent_ref'],
    ];

    public function __construct(){ $this->db=getDB(); }

    public function preview(string $resource,array $data): array {
        $spec=$this->spec($resource);if(!$spec)return $this->fail('Import resource not found',404);$actor=RBACMiddleware::requireSchoolPermission($spec['permission'],true);
        if (SchoolRolePolicy::blocked($actor,'import.'.$resource)) return $this->fail('School import disabled',403);
        
        $csv=$data['csv']??null;
        if(!is_string($csv)||$csv==='')return $this->fail('CSV content is required',422);
        if(strlen($csv)>self::MAX_BYTES)return $this->fail('The CSV must be 1 MB or smaller',413);
        try{$parsed=$this->parseCsv($csv);}catch(DomainException $error){return $this->fail($error->getMessage(),422);}
        if(count($parsed)<2)return $this->fail('The CSV needs a header and at least one data row',422);
        $headers=array_map(fn($value)=>trim((string)$value),array_shift($parsed));
        if(count(array_unique($headers))!==count($headers))return $this->fail('CSV headers must be unique',422);
        $unknown=array_values(array_diff($headers,$spec['headers']));
        if($unknown)return $this->fail('Unknown columns: '.implode(', ',$unknown),422);
        foreach($spec['required'] as $required)if(!in_array($required,$headers,true))return $this->fail("Missing required column: {$required}",422);
        if(count($parsed)>self::MAX_ROWS)return $this->fail('A single import is limited to 200 records',422);
        $rows=[];$errors=[];$emails=[];$identities=[];
        foreach($parsed as $offset=>$values){
            $line=$offset+2;
            if(count($values)!==count($headers)){$errors[]=$this->rowError($line,'Column count does not match the header');continue;}
            $row=array_fill_keys($spec['headers'],'');foreach($headers as $index=>$header)$row[$header]=trim((string)$values[$index]," \t\n\r");
            $rowErrors=$this->validateRow($resource,$row,(int)$actor['school_id'],$emails,$identities);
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

    /** Preview all workbook sections as one immutable, all-or-nothing operation. */
    public function previewWorkbook(array $data): array {
        $actor=RBACMiddleware::requireSchoolPermission('settings.update',true);$sections=$data['sections']??null;
        if(!is_array($sections)||$sections===[])return $this->fail('At least one workbook section is required',422);
        $unknown=array_values(array_diff(array_keys($sections),array_keys(self::SPECS)));
        if($unknown)return $this->fail('Unknown workbook sections: '.implode(', ',$unknown),422);
        foreach (array_keys($sections) as $resource) {
            if (SchoolRolePolicy::blocked($actor,'import.'.$resource) || !RBACMiddleware::allowsPermission($actor,self::SPECS[$resource]['permission'])) return $this->fail('Access denied',403);
        }
        $bytes=0;$totalRows=0;$parsedSections=[];$errors=[];$canonical=[];$emails=[];$identities=[];
        foreach(self::WORKBOOK_ORDER as$resource){
            if(!array_key_exists($resource,$sections))continue;$csv=$sections[$resource];
            if(!is_string($csv)||$csv===''){$errors[]=['resource'=>$resource,'row'=>1,'message'=>'CSV content is required'];continue;}
            $bytes+=strlen($csv);$canonical[$resource]=$csv;
            try{$parsed=$this->parseCsv($csv);}catch(DomainException $error){$errors[]=['resource'=>$resource,'row'=>1,'message'=>$error->getMessage()];continue;}
            if(count($parsed)<2){$errors[]=['resource'=>$resource,'row'=>1,'message'=>'The worksheet needs a header and at least one data row'];continue;}
            $headers=array_map(fn($value)=>trim((string)$value),array_shift($parsed));$spec=$this->spec($resource);$allowed=array_merge($spec['headers'],self::WORKBOOK_FIELDS[$resource]??[]);
            if(count(array_unique($headers))!==count($headers)){$errors[]=['resource'=>$resource,'row'=>1,'message'=>'Worksheet headers must be unique'];continue;}
            $unknownHeaders=array_values(array_diff($headers,$allowed));if($unknownHeaders){$errors[]=['resource'=>$resource,'row'=>1,'message'=>'Unknown columns: '.implode(', ',$unknownHeaders)];continue;}
            foreach($spec['required']as$required)if(!in_array($required,$headers,true))$errors[]=['resource'=>$resource,'row'=>1,'message'=>"Missing required column: {$required}"];
            if(count($parsed)>self::MAX_ROWS){$errors[]=['resource'=>$resource,'row'=>1,'message'=>'A worksheet is limited to 200 records'];continue;}
            $totalRows+=count($parsed);$rows=[];
            foreach($parsed as$offset=>$values){
                $line=$offset+2;if(count($values)!==count($headers)){$errors[]=['resource'=>$resource,'row'=>$line,'message'=>'Column count does not match the header'];continue;}
                $row=array_fill_keys($allowed,'');foreach($headers as$index=>$header)$row[$header]=trim((string)$values[$index]," \t\n\r");
                foreach($this->validateRow($resource,$row,(int)$actor['school_id'],$emails,$identities)as$message)$errors[]=['resource'=>$resource,'row'=>$line,'message'=>$message];
                $rows[]=['row'=>$line,'values'=>$row];
            }
            $parsedSections[$resource]=$rows;
        }
        if($bytes>self::MAX_BYTES)return $this->fail('The combined workbook data must be 1 MB or smaller',413);
        if($totalRows>1000)$errors[]=['resource'=>'workbook','row'=>1,'message'=>'A workbook is limited to 1,000 total records'];
        $errors=array_merge($errors,WorkbookReferenceGraph::validate($parsedSections));
        $summaries=$this->workbookSummaries($parsedSections,$errors);
        if($errors)return ApiResponse::success(['valid'=>false,'sections'=>$summaries,'errors'=>$errors],'Workbook validation failed');
        $preview=['resource'=>'workbook','sections'=>$parsedSections];$json=json_encode($preview,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);$request=json_encode($canonical,JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);$hash=hash('sha256',"workbook\n".$request);
        $prior=$this->db->prepare("SELECT import_token,state FROM people_imports WHERE actor_user_id=? AND school_id=? AND resource='workbook' AND request_hash=?");$prior->execute([$actor['user_id'],$actor['school_id'],$hash]);$existing=$prior->fetch(PDO::FETCH_ASSOC);
        if($existing)return ApiResponse::success(['valid'=>true,'token'=>$existing['import_token'],'state'=>$existing['state'],'sections'=>$summaries,'errors'=>[]],'Existing workbook preview recovered');
        $token=$this->uuid();$statement=$this->db->prepare("INSERT INTO people_imports(import_token,actor_user_id,school_id,resource,request_hash,preview_json) VALUES(?,?,?,'workbook',?,?)");
        try{$statement->execute([$token,$actor['user_id'],$actor['school_id'],$hash,$json]);}catch(PDOException $error){
            if($error->getCode()!=='23000')throw$error;$prior->execute([$actor['user_id'],$actor['school_id'],$hash]);$existing=$prior->fetch(PDO::FETCH_ASSOC);if(!$existing)throw$error;
            return ApiResponse::success(['valid'=>true,'token'=>$existing['import_token'],'state'=>$existing['state'],'sections'=>$summaries,'errors'=>[]],'Existing workbook preview recovered');
        }
        return ApiResponse::success(['valid'=>true,'token'=>$token,'sections'=>$summaries,'errors'=>[]],'Workbook preview is ready');
    }

    public function commit(string $resource,array $data): array {
        $spec=$this->spec($resource);if(!$spec)return $this->fail('Import resource not found',404);$actor=RBACMiddleware::requireSchoolPermission($spec['permission'],true);
        if (SchoolRolePolicy::blocked($actor,'import.'.$resource)) return $this->fail('School import disabled',403);
        $token=$data['token']??'';
        if(!is_string($token)||!preg_match('/^[0-9a-f-]{36}$/D',$token))return $this->fail('A valid import token is required',422);
        $lock='people-import:'.hash('sha256',$token);$lockStatement=$this->db->prepare('SELECT GET_LOCK(?,10)');$lockStatement->execute([$lock]);
        if((int)$lockStatement->fetchColumn()!==1)return $this->fail('This import is already being committed',409);
        try{
            $this->db->beginTransaction();
            $query=$this->db->prepare('SELECT * FROM people_imports WHERE import_token=? AND actor_user_id=? AND school_id=? AND resource=? FOR UPDATE');
            $query->execute([$token,$actor['user_id'],$actor['school_id'],$resource]);$receipt=$query->fetch(PDO::FETCH_ASSOC);
            if(!$receipt){$this->db->rollBack();return $this->fail('Access denied',403);}
            if($receipt['state']!=='PREVIEWED'){$response=json_decode($receipt['response_json'],true,512,JSON_THROW_ON_ERROR);$this->db->commit();http_response_code((int)$response['status']);return $response['body'];}
            $preview=json_decode($receipt['preview_json'],true,512,JSON_THROW_ON_ERROR);$created=[];
            try{
                foreach($preview['rows'] as $item)$created[]=$this->insertRow($resource,$item,$actor,$token);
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

    /** Commit every reviewed workbook section in one transaction. */
    public function commitWorkbook(array $data): array {
        $actor=RBACMiddleware::requireSchoolPermission('settings.update',true);$token=$data['token']??'';
        if(!is_string($token)||!preg_match('/^[0-9a-f-]{36}$/D',$token))return $this->fail('A valid import token is required',422);
        $lock='people-import:'.hash('sha256',$token);$lockStatement=$this->db->prepare('SELECT GET_LOCK(?,10)');$lockStatement->execute([$lock]);
        if((int)$lockStatement->fetchColumn()!==1)return $this->fail('This workbook import is already being committed',409);
        try{
            $this->db->beginTransaction();$query=$this->db->prepare("SELECT * FROM people_imports WHERE import_token=? AND actor_user_id=? AND school_id=? AND resource='workbook' FOR UPDATE");$query->execute([$token,$actor['user_id'],$actor['school_id']]);$receipt=$query->fetch(PDO::FETCH_ASSOC);
            if(!$receipt){$this->db->rollBack();return$this->fail('Access denied',403);}
            if($receipt['state']!=='PREVIEWED'){$response=json_decode($receipt['response_json'],true,512,JSON_THROW_ON_ERROR);$this->db->commit();http_response_code((int)$response['status']);return$response['body'];}
            $preview=json_decode($receipt['preview_json'],true,512,JSON_THROW_ON_ERROR);$sections=$preview['sections']??[];$ids=[];$created=[];$deferred=[];
            foreach (array_keys($sections) as $resource) {
                if (!isset(self::SPECS[$resource]) || SchoolRolePolicy::blocked($actor,'import.'.$resource) || !RBACMiddleware::allowsPermission($actor,self::SPECS[$resource]['permission'])) {
                    $this->db->rollBack();
                    return $this->fail('Access denied',403);
                }
            }
            try{
                foreach(self::WORKBOOK_ORDER as$resource)foreach($sections[$resource]??[]as$item){
                    $values=&$item['values'];
                    foreach(['teacher_ref'=>'teachers','class_ref'=>'classes','parent_ref'=>'parents']as$field=>$target)if(($values[$field]??'')!=='')$values[substr($field,0,-4).'_id']=$ids[$target][$values[$field]]??throw new DomainException("{$field} could not be resolved from this workbook");
                    $result=$this->insertRow($resource,$item,$actor,$token);$created[$resource][]=$result;
                    $kind=WorkbookReferenceGraph::ownKind($resource);$ref=$values['import_ref']??'';
                    $createdId=null;if($kind){$createdId=$this->codeId($resource,$kind.'_code',$result['code'],$actor['school_id']);if(!$createdId)throw new DomainException("Created {$kind} reference could not be recovered");if($ref!=='')$ids[$resource][$ref]=$createdId;}
                    if($resource==='parents'&&($values['student_ref']??'')!=='')$deferred[]=['parent_id'=>$createdId,'student_ref'=>$values['student_ref'],'relationship'=>$values['relationship']?:'guardian'];
                }
                foreach($deferred as$link){$student=$ids['students'][$link['student_ref']]??throw new DomainException('student_ref could not be resolved from this workbook');$parent=(int)$link['parent_id'];if($this->linkStudentParent($student,$parent,$link['relationship']))(new DomainEventService($this->db))->append((int)$actor['school_id'],(int)$actor['user_id'],'student',(string)$student,'student.parent_linked',['student_id'=>$student,'parent_id'=>$parent,'relationship'=>$link['relationship'],'source'=>'people_import'],"people-import:{$token}:student:{$student}:parent:{$parent}:linked");}
                $count=array_sum(array_map('count',$created));$body=ApiResponse::success(['token'=>$token,'outcome'=>'COMMITTED','created'=>$created,'count'=>$count],$count.' workbook records imported');$stored=json_encode(['status'=>201,'body'=>$body],JSON_THROW_ON_ERROR|JSON_UNESCAPED_UNICODE);
                $update=$this->db->prepare("UPDATE people_imports SET state='COMMITTED',preview_json='{\"redacted\":true}',response_json=?,committed_at=NOW() WHERE id=? AND state='PREVIEWED'");$update->execute([$stored,$receipt['id']]);$this->audit($actor,'workbook',$token,$count);
                (new DomainEventService($this->db))->append((int)$actor['school_id'],(int)$actor['user_id'],'people_import',(string)$receipt['id'],'people_import.committed',['import_token'=>$token,'resource'=>'workbook','count'=>$count,'sections'=>array_map('count',$created)],"people-import:{$token}:committed");
            }catch(Throwable$error){if($this->db->inTransaction())$this->db->rollBack();return$this->fail($error instanceof DomainException?$error->getMessage():'Workbook import could not be committed; no records were created',409);}
            try{$this->db->commit();}catch(Throwable$error){return$this->uncertain();}http_response_code(201);return$body;
        }finally{if($this->db->inTransaction())$this->db->rollBack();try{$release=$this->db->prepare('SELECT RELEASE_LOCK(?)');$release->execute([$lock]);}catch(Throwable$ignored){}}
    }

    public function status(string $resource,string $token): array {
        if($resource==='workbook')$actor=RBACMiddleware::requirePermission('settings.update');else{$spec=$this->spec($resource);if(!$spec)return $this->fail('Import resource not found',404);$actor=RBACMiddleware::requirePermission($spec['permission']);}
        if(!preg_match('/^[0-9a-f-]{36}$/D',$token))return $this->fail('A valid import token is required',422);
        header('Cache-Control: private, no-store, max-age=0');header('Pragma: no-cache');
        $query=$this->db->prepare('SELECT state,response_json FROM people_imports WHERE import_token=? AND actor_user_id=? AND school_id=? AND resource=?');
        $query->execute([$token,$actor['user_id'],$actor['school_id'],$resource]);$receipt=$query->fetch(PDO::FETCH_ASSOC);
        if(!$receipt)return $this->fail('Access denied',403);
        if($receipt['state']==='PREVIEWED')return ApiResponse::success(['token'=>$token,'outcome'=>'PREVIEWED','retryable'=>true],'No committed receipt was found; retry the same import token');
        if($receipt['state']!=='COMMITTED'||!is_string($receipt['response_json'])||$receipt['response_json']==='')return $this->fail('Import receipt is invalid',500);
        try{$stored=json_decode($receipt['response_json'],true,512,JSON_THROW_ON_ERROR);}catch(JsonException $error){return $this->fail('Import receipt is invalid',500);}
        $body=$stored['body']??null;
        if(!is_array($body)||($body['success']??false)!==true||($body['data']['outcome']??null)!=='COMMITTED')return $this->fail('Import receipt is invalid',500);
        return ApiResponse::success($body['data'],'Committed import receipt recovered');
    }

    public function workbookStatus(string $token): array {
        RBACMiddleware::requirePermission('settings.update');return$this->status('workbook',$token);
    }

    private function spec(string $resource): ?array {return self::SPECS[$resource]??null;}
    private function parseCsv(string $csv): array {
        $csv=preg_replace('/^\xEF\xBB\xBF/','',$csv);$stream=fopen('php://temp','r+');fwrite($stream,$csv);rewind($stream);$rows=[];
        while(($row=fgetcsv($stream,0,',','"',''))!==false){if($row===[null])continue;$rows[]=$row;}fclose($stream);
        if(substr_count($csv,'"')%2!==0)throw new DomainException('The CSV contains an unclosed quoted value');
        return $rows;
    }
    private function validateRow(string $resource,array &$row,int $school,array &$emails,array &$identities): array {
        $errors=PeopleImportFieldValidator::validate($row);$spec=$this->spec($resource);foreach($spec['required'] as $field)if(($row[$field]??'')==='')$errors[]="{$field} is required";
        $limits=['first_name'=>100,'last_name'=>100,'name'=>255,'email'=>255,'parent_email'=>255,'phone'=>50,'parent_phone'=>50,'grade'=>50,'grade_applying'=>50,'section'=>50,'code'=>50,'class_code'=>13,'teacher_code'=>13,'parent_code'=>13,'student_code'=>13,'relationship'=>20,'emergency_contact'=>255,'qualification'=>255,'specialization'=>255,'alternate_phone'=>50,'occupation'=>100,'city'=>100,'postal_code'=>20,'department'=>100,'position'=>100,'license_number'=>100,'license_class'=>50,'emergency_contact_name'=>255,'emergency_contact_phone'=>20,'blood_type'=>10,'parent_name'=>255,'previous_school'=>255,'address'=>1000,'description'=>2000];
        foreach($limits as $field=>$limit)if(($row[$field]??'')!==''&&$this->length($row[$field])>$limit)$errors[]="{$field} must be {$limit} characters or fewer";
        if(($row['email']??'')!==''){
            $row['email']=strtolower($row['email']);if(!filter_var($row['email'],FILTER_VALIDATE_EMAIL))$errors[]='Email is invalid';
            elseif(isset($emails[$resource][$row['email']])) $errors[]='Email is duplicated in this directory';
            else {
                $emails[$resource][$row['email']]=true;
                if(CoreAccount::exists($this->db,$school,$resource,$row['email'])) $errors[]='This directory already contains this email';
            }
        }
        if(($row['parent_email']??'')!==''){$row['parent_email']=strtolower($row['parent_email']);if(!filter_var($row['parent_email'],FILTER_VALIDATE_EMAIL))$errors[]='parent_email is invalid';}
        foreach(['date_of_birth','hire_date','license_expiry_date','employment_date'] as $field)if(($row[$field]??'')!==''&&!$this->date($row[$field]))$errors[]="{$field} must use YYYY-MM-DD";
        if(($row['date_of_birth']??'')!==''&&$this->date($row['date_of_birth'])&&$row['date_of_birth']>date('Y-m-d'))$errors[]='date_of_birth cannot be in the future';
        if(($row['gender']??'')!==''&&!in_array($row['gender'],['male','female','other'],true))$errors[]='Gender must be male, female or other';
        foreach(['experience_years','years_experience']as$field)if(($row[$field]??'')!==''&&(!ctype_digit($row[$field])||(int)$row[$field]>80))$errors[]="{$field} must be between 0 and 80";
        foreach(['capacity'=>[1,500],'academic_year'=>[2000,2100],'credits'=>[0,100]]as$field=>[$min,$max])if(($row[$field]??'')!==''&&(!ctype_digit($row[$field])||(int)$row[$field]<$min||(int)$row[$field]>$max))$errors[]="{$field} must be between {$min} and {$max}";
        if(($row['is_elective']??'')!==''&&!in_array(strtolower($row['is_elective']),['0','1','true','false','yes','no'],true))$errors[]='is_elective must be yes, no, true, false, 1 or 0';
        foreach(['class_code'=>'classes','teacher_code'=>'teachers','parent_code'=>'parents','student_code'=>'students'] as $field=>$table)if(($row[$field]??'')!==''){try{$id=$this->codeId($table,$field,$row[$field],$school);if(!$id)$errors[]="{$field} was not found in this school";else$row[substr($field,0,-5).'_id']=$id;}catch(DomainException $error){$errors[]=$error->getMessage();}}
        if(($row['relationship']??'')!==''&&!in_array($row['relationship'],['father','mother','guardian','grandparent','sibling','other'],true))$errors[]='Relationship is invalid';
        if($resource==='classes'){$identity=strtolower($row['name'].'|'.$row['grade']);if(isset($identities[$resource][$identity]))$errors[]='Class name and grade are duplicated in this CSV';else{$identities[$resource][$identity]=true;$q=$this->db->prepare('SELECT id FROM classes WHERE school_id=? AND name=? AND grade=?');$q->execute([$school,$row['name'],$row['grade']]);if($q->fetch())$errors[]='A class with this name already exists in this grade';}}
        if($resource==='subjects'){$identity=strtolower($row['name']);if(isset($identities[$resource][$identity]))$errors[]='Subject name is duplicated in this CSV';else{$identities[$resource][$identity]=true;$q=$this->db->prepare('SELECT id FROM subjects WHERE school_id=? AND (name=? OR (?<>\'\' AND code=?))');$q->execute([$school,$row['name'],$row['code'],$row['code']]);if($q->fetch())$errors[]='A subject with this name or code already exists';}}
        return $errors;
    }
    private function insertRow(string $resource,array $item,array $actor,string $token): array {
        $data=$item['values'];$school=(int)$actor['school_id'];
        foreach(['class_code'=>'classes','teacher_code'=>'teachers','parent_code'=>'parents','student_code'=>'students'] as $field=>$table)if(($data[$field]??'')!==''){$resolved=$this->codeId($table,$field,$data[$field],$school);$idField=substr($field,0,-5).'_id';if(!$resolved||$resolved!==(int)($data[$idField]??0))throw new DomainException("{$field} changed after preview; preview the CSV again");$data[$idField]=$resolved;}
        $code=$this->code();
        if($resource==='classes'){
            $duplicate=$this->db->prepare('SELECT id FROM classes WHERE school_id=? AND name=? AND grade=? FOR UPDATE');$duplicate->execute([$school,$data['name'],$data['grade']]);if($duplicate->fetch())throw new DomainException('A class from this import now exists; preview the CSV again');
            $q=$this->db->prepare("INSERT INTO classes(school_id,name,grade,section,class_teacher_id,capacity,academic_year,class_code,status,created_at) VALUES(?,?,?,?,?,?,?,?, 'active',NOW())");$q->execute([$school,$data['name'],$data['grade'],$data['section']?:null,$data['teacher_id']??null,$data['capacity']?:40,$data['academic_year']?:date('Y'),$code]);$id=(int)$this->db->lastInsertId();
            (new DomainEventService($this->db))->append($school,(int)$actor['user_id'],'class',(string)$id,'class.created',['class_id'=>$id,'class_teacher_id'=>$data['teacher_id']??null],"academic-import:{$token}:row:{$item['row']}:class.created");
            return ['row'=>$item['row'],'code'=>$code,'record_id'=>(string)$id];
        }
        if($resource==='subjects'){
            $duplicate=$this->db->prepare('SELECT id FROM subjects WHERE school_id=? AND (name=? OR (?<>\'\' AND code=?)) FOR UPDATE');$duplicate->execute([$school,$data['name'],$data['code'],$data['code']]);if($duplicate->fetch())throw new DomainException('A subject from this import now exists; preview the CSV again');
            $elective=in_array(strtolower($data['is_elective']??''),['1','true','yes'],true)?1:0;$q=$this->db->prepare("INSERT INTO subjects(school_id,name,code,subject_code,description,credits,is_elective,status) VALUES(?,?,?,?,?,?,?,'active')");$q->execute([$school,$data['name'],$data['code']?:null,$code,$data['description']?:null,$data['credits']?:1,$elective]);$id=(int)$this->db->lastInsertId();
            (new DomainEventService($this->db))->append($school,(int)$actor['user_id'],'subject',(string)$id,'subject.created',['subject_id'=>$id],"academic-import:{$token}:row:{$item['row']}:subject.created");
            return ['row'=>$item['row'],'code'=>$code,'record_id'=>(string)$id];
        }
        if($resource==='admissions'){
            $application='APP'.date('Y').strtoupper(bin2hex(random_bytes(4)));$q=$this->db->prepare("INSERT INTO admissions(school_id,application_number,first_name,last_name,date_of_birth,gender,grade_applying,academic_year,parent_name,parent_email,parent_phone,address,previous_school,documents,admission_code,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'[]',?,'pending')");$q->execute([$school,$application,$data['first_name'],$data['last_name'],$data['date_of_birth'],$data['gender']?:null,$data['grade_applying'],$data['academic_year']?:date('Y'),$data['parent_name'],$data['parent_email']?:null,$data['parent_phone'],$data['address']?:null,$data['previous_school']?:null,$code]);$id=(int)$this->db->lastInsertId();
            (new DomainEventService($this->db))->append($school,(int)$actor['user_id'],'admission',(string)$id,'admission.created',['admission_id'=>$id,'status'=>'pending'],"academic-import:{$token}:row:{$item['row']}:admission.created");
            return ['row'=>$item['row'],'code'=>$code,'record_id'=>$application];
        }
        if(CoreAccount::exists($this->db,$school,$resource,$data['email']??'',true)) {
            throw new DomainException('This directory already contains an email from the import. Review the file again.');
        }
        $user=null; // Record-only import, including for drivers.
        if($resource==='students'){
            $number='STU'.date('Y').strtoupper(bin2hex(random_bytes(5)));$q=$this->db->prepare("INSERT INTO students(student_id,user_id,school_id,first_name,last_name,email,phone,date_of_birth,gender,grade,class_id,address,medical_info,emergency_contact,student_code,status,admission_date,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,'active',NOW(),NOW())");
            $q->execute([$number,$user,$school,$data['first_name'],$data['last_name'],$data['email']?:null,$data['phone']?:null,$data['date_of_birth']?:null,$data['gender']?:null,$data['grade']?:'Grade 1',$data['class_id']??null,$data['address']?:null,JsonTextField::encodeNullable($data['medical_info']?:null),$data['emergency_contact']?:null,$code]);$id=(int)$this->db->lastInsertId();
            if(!empty($data['parent_id']))$this->db->prepare('INSERT INTO student_parents(student_id,parent_id,relation) VALUES(?,?,?)')->execute([$id,$data['parent_id'],$data['relationship']?:'guardian']);
            (new ContactSyncService($this->db))->sync($school,(int)$actor['user_id'],'student',$id,$user,$data);
            $this->personEvent($actor,$token,$item,'student',$id,['class_id'=>$data['class_id']??null,'parent_id'=>$data['parent_id']??null]);
            return ['row'=>$item['row'],'code'=>$code,'record_id'=>$number];
        }
        if($resource==='teachers'){
            $number='TCH'.date('Y').strtoupper(bin2hex(random_bytes(5)));$q=$this->db->prepare("INSERT INTO teachers(employee_id,user_id,school_id,first_name,last_name,email,phone,qualification,specialization,experience_years,hire_date,teacher_code,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?, 'active',NOW())");
            $q->execute([$number,$user,$school,$data['first_name'],$data['last_name'],$data['email']?:null,$data['phone']?:null,$data['qualification']?:null,$data['specialization']?:null,$data['experience_years']?:0,$data['hire_date']?:date('Y-m-d'),$code]);$id=(int)$this->db->lastInsertId();(new ContactSyncService($this->db))->sync($school,(int)$actor['user_id'],'teacher',$id,$user,$data);$this->personEvent($actor,$token,$item,'teacher',$id);return ['row'=>$item['row'],'code'=>$code,'record_id'=>$number];
        }
        if($resource==='parents'){
            $number='PAR'.date('Y').strtoupper(bin2hex(random_bytes(5)));$q=$this->db->prepare("INSERT INTO parents(parent_id,user_id,school_id,first_name,last_name,email,phone,alternate_phone,occupation,address,city,postal_code,preferred_contact,parent_code,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?, 'email',?,'active',NOW())");
            $q->execute([$number,$user,$school,$data['first_name'],$data['last_name'],$data['email']?:null,$data['phone']?:null,$data['alternate_phone']?:null,$data['occupation']?:null,$data['address']?:null,$data['city']?:null,$data['postal_code']?:null,$code]);$id=(int)$this->db->lastInsertId();
            if(!empty($data['student_id']))$this->db->prepare('INSERT INTO student_parents(student_id,parent_id,relation) VALUES(?,?,?)')->execute([$data['student_id'],$id,$data['relationship']?:'guardian']);
            (new ContactSyncService($this->db))->sync($school,(int)$actor['user_id'],'parent',$id,$user,$data);
            $this->personEvent($actor,$token,$item,'parent',$id,['student_id'=>$data['student_id']??null]);
            return ['row'=>$item['row'],'code'=>$code,'record_id'=>$number];
        }
        if($resource==='drivers'){
            $q=$this->db->prepare("INSERT INTO drivers(user_id,school_id,first_name,last_name,email,phone,license_number,license_class,license_expiry_date,blood_type,emergency_contact_name,emergency_contact_phone,employment_date,employment_status,years_experience,drivers_code,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,'active',?,?,NOW())");
            $q->execute([$user,$school,$data['first_name'],$data['last_name'],$data['email'],$data['phone']?:null,$data['license_number'],$data['license_class']?:'C',$data['license_expiry_date'],$data['blood_type']?:null,$data['emergency_contact_name'],$data['emergency_contact_phone'],$data['employment_date']?:date('Y-m-d'),$data['years_experience']?:0,$code]);
            $id=(int)$this->db->lastInsertId();(new ContactSyncService($this->db))->sync($school,(int)$actor['user_id'],'driver',$id,$user,$data);$this->personEvent($actor,$token,$item,'driver',$id);return ['row'=>$item['row'],'code'=>$code,'record_id'=>(string)$id];
        }
        $number='STF'.date('Y').strtoupper(bin2hex(random_bytes(5)));$q=$this->db->prepare("INSERT INTO staff(employee_id,user_id,school_id,first_name,last_name,email,phone,department,position,hire_date,address,staff_code,status,created_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?, 'active',NOW())");
        $q->execute([$number,$user,$school,$data['first_name'],$data['last_name'],$data['email']?:null,$data['phone']?:null,$data['department']?:null,$data['position']?:null,$data['hire_date']?:date('Y-m-d'),$data['address']?:null,$code]);$id=(int)$this->db->lastInsertId();(new ContactSyncService($this->db))->sync($school,(int)$actor['user_id'],'staff',$id,$user,$data);$this->personEvent($actor,$token,$item,'staff',$id);return ['row'=>$item['row'],'code'=>$code,'record_id'=>$number];
    }
    private function personEvent(array $actor,string $token,array $item,string $type,int $id,array $links=[]): void {(new DomainEventService($this->db))->append((int)$actor['school_id'],(int)$actor['user_id'],$type,(string)$id,$type.'.created',array_merge([$type.'_id'=>$id,'source'=>'people_import'],$links),"people-import:{$token}:row:{$item['row']}:{$type}.created");}
    private function linkStudentParent(int $student,int $parent,string $relationship): bool {$q=$this->db->prepare('SELECT relation FROM student_parents WHERE student_id=? AND parent_id=? FOR UPDATE');$q->execute([$student,$parent]);$existing=$q->fetchColumn();if($existing!==false){if($existing!==$relationship)throw new DomainException('Conflicting family relationships were supplied for the same student and parent');return false;}$this->db->prepare('INSERT INTO student_parents(student_id,parent_id,relation) VALUES(?,?,?)')->execute([$student,$parent,$relationship]);return true;}
    private function workbookSummaries(array $sections,array $errors): array {$summaries=[];foreach($sections as$resource=>$rows)$summaries[]=['resource'=>$resource,'rows'=>count($rows),'preview'=>$this->safePreview($rows),'errors'=>array_values(array_filter($errors,fn($error)=>$error['resource']===$resource))];return$summaries;}
    private function codeId(string $table,string $column,string $value,int $school): ?int {$allowed=['classes'=>'class_code','teachers'=>'teacher_code','parents'=>'parent_code','students'=>'student_code'];if(($allowed[$table]??null)!==$column)return null;$q=$this->db->prepare("SELECT id FROM `{$table}` WHERE `{$column}`=? AND school_id=? ORDER BY id LIMIT 2");$q->execute([$value,$school]);$ids=$q->fetchAll(PDO::FETCH_COLUMN);if(count($ids)>1)throw new DomainException("{$column} is ambiguous in this school; repair duplicate stable codes before importing");return $ids?(int)$ids[0]:null;}
    private function safePreview(array $rows): array {return array_map(function($item){$values=$item['values'];unset($values['password'],$values['class_id'],$values['teacher_id'],$values['parent_id'],$values['student_id']);return ['row'=>$item['row'],'values'=>$values];},$rows);}
    private function rowError(int $row,string $message): array {return ['row'=>$row,'message'=>$message];}
    private function date(string $value): bool {$date=DateTimeImmutable::createFromFormat('!Y-m-d',$value);return $date&&$date->format('Y-m-d')===$value;}
    private function length(string $value): int {if(function_exists('mb_strlen'))return mb_strlen($value,'UTF-8');preg_match_all('/./us',$value,$matches);return count($matches[0]);}
    private function code(): string {return substr(bin2hex(random_bytes(7)),0,13);}
    private function uuid(): string {$hex=bin2hex(random_bytes(16));return substr($hex,0,8).'-'.substr($hex,8,4).'-4'.substr($hex,13,3).'-'.dechex((hexdec($hex[16])&3)|8).substr($hex,17,3).'-'.substr($hex,20);}
    private function audit(array $actor,string $resource,string $token,int $count): void {$q=$this->db->prepare("INSERT INTO audit_logs(school_id,user_id,action,entity_type,new_values,ip_address,user_agent) VALUES(?,?,'people_import.committed','people_import',?,?,?)");$q->execute([$actor['school_id'],$actor['user_id'],json_encode(['token'=>$token,'resource'=>$resource,'count'=>$count],JSON_THROW_ON_ERROR),$_SERVER['REMOTE_ADDR']??'unknown',$_SERVER['HTTP_USER_AGENT']??'unknown']);}
    private function fail(string $message,int $status): array {http_response_code($status);return ['success'=>false,'message'=>$message,'data'=>null];}
    private function uncertain(): array {http_response_code(503);return ['success'=>false,'message'=>'The import outcome could not be confirmed. Retry the same import token to reconcile it; do not start a replacement import.','data'=>['outcome'=>'OUTCOME_UNKNOWN']];}
}
