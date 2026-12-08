<?php
require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../middleware/RBACMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../services/DomainEventService.php';

class OpportunityController {
    private PDO $db;
    private const CATEGORIES=['internal','competition','application','job','workshop','scholarship','volunteer','other'];
    private const ROLES=['student','parent','teacher','staff','driver','admin','master','owner'];
    public function __construct(){ $this->db=getDB(); }

    public function index(array $params=[]): array {
        $actor=RBACMiddleware::requireSchoolPermission('opportunities.view');
        $manager=in_array($actor['role'],['admin','master','developer','owner'],true);
        $where='school_id=?';$values=[(int)$actor['school_id']];
        if(!$manager){$where.=" AND status='published' AND JSON_CONTAINS(audience_roles, JSON_QUOTE(?)) AND (opens_at IS NULL OR opens_at<=NOW()) AND (closes_at IS NULL OR closes_at>=NOW())";$values[]=$actor['role'];}
        elseif(isset($params['status'])&&in_array($params['status'],['draft','published','archived'],true)){$where.=' AND status=?';$values[]=$params['status'];}
        $stmt=$this->db->prepare("SELECT * FROM opportunities WHERE $where ORDER BY status='published' DESC, COALESCE(closes_at,'9999-12-31') ASC, id DESC LIMIT 200");
        $stmt->execute($values);$rows=$stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach($rows as &$row)$this->present($row);
        return ApiResponse::wrap($rows,'opportunities');
    }

    public function store(array $data): array {
        $actor=RBACMiddleware::requireSchoolPermission('opportunities.create', true);$clean=$this->validate($data);
        $code=$this->code();$this->db->beginTransaction();
        try{
            $stmt=$this->db->prepare('INSERT INTO opportunities(opportunity_code,school_id,title,category,description,eligibility,audience_roles,opens_at,closes_at,application_url,status,created_by,published_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,IF(?=\'published\',NOW(),NULL))');
            $stmt->execute([$code,$actor['school_id'],$clean['title'],$clean['category'],$clean['description'],$clean['eligibility'],json_encode($clean['audience_roles'],JSON_THROW_ON_ERROR),$clean['opens_at'],$clean['closes_at'],$clean['application_url'],$clean['status'],$actor['user_id'],$clean['status']]);
            $id=(string)$this->db->lastInsertId();
            (new DomainEventService($this->db))->append((int)$actor['school_id'],(int)$actor['user_id'],'opportunity',$id,'opportunity.created',['opportunity_id'=>$id,'status'=>$clean['status'],'audience_roles'=>$clean['audience_roles']],"opportunity:$id:created");
            if($clean['status']==='published')$this->notifyAudience((int)$actor['school_id'],$id,$clean['title'],$clean['audience_roles']);
            $this->db->commit();return ApiResponse::wrap($this->find($id,(int)$actor['school_id']),'Opportunity created',201);
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    public function update($id,array $data): array {
        $actor=RBACMiddleware::requireSchoolPermission('opportunities.update', true);$existing=$this->find((string)$id,(int)$actor['school_id']);
        if(!$existing)return $this->error('Opportunity not found',404);
        $clean=$this->validate(array_merge($existing,$data));$this->assertTransition((string)$existing['status'],$clean['status']);$this->db->beginTransaction();
        try{
            $publish=$existing['status']!=='published'&&$clean['status']==='published';
            $stmt=$this->db->prepare('UPDATE opportunities SET title=?,category=?,description=?,eligibility=?,audience_roles=?,opens_at=?,closes_at=?,application_url=?,status=?,published_at=CASE WHEN ? THEN NOW() ELSE published_at END WHERE id=? AND school_id=?');
            $stmt->execute([$clean['title'],$clean['category'],$clean['description'],$clean['eligibility'],json_encode($clean['audience_roles'],JSON_THROW_ON_ERROR),$clean['opens_at'],$clean['closes_at'],$clean['application_url'],$clean['status'],$publish?1:0,$existing['id'],$actor['school_id']]);
            $event=$publish?'opportunity.published':'opportunity.updated';$version=(new DateTimeImmutable())->format('YmdHis.u');
            (new DomainEventService($this->db))->append((int)$actor['school_id'],(int)$actor['user_id'],'opportunity',(string)$existing['id'],$event,['opportunity_id'=>(string)$existing['id'],'status'=>$clean['status'],'audience_roles'=>$clean['audience_roles']],"opportunity:{$existing['id']}:$event:$version");
            if($publish)$this->notifyAudience((int)$actor['school_id'],(string)$existing['id'],$clean['title'],$clean['audience_roles']);
            $this->db->commit();return ApiResponse::wrap($this->find((string)$existing['id'],(int)$actor['school_id']),'Opportunity updated');
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    public function destroy($id): array {
        $actor=RBACMiddleware::requireSchoolPermission('opportunities.delete', true);$existing=$this->find((string)$id,(int)$actor['school_id']);
        if(!$existing)return $this->error('Opportunity not found',404);
        if($existing['status']==='archived')return ApiResponse::wrap(null,'Opportunity already archived');
        $this->db->beginTransaction();
        try{$stmt=$this->db->prepare("UPDATE opportunities SET status='archived' WHERE id=? AND school_id=?");$stmt->execute([$existing['id'],$actor['school_id']]);
            (new DomainEventService($this->db))->append((int)$actor['school_id'],(int)$actor['user_id'],'opportunity',(string)$existing['id'],'opportunity.archived',['opportunity_id'=>(string)$existing['id']],"opportunity:{$existing['id']}:archived");
            $this->db->commit();return ApiResponse::wrap(null,'Opportunity archived');
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    private function validate(array $data): array {
        $title=trim((string)($data['title']??''));$description=trim((string)($data['description']??''));
        if($title===''||mb_strlen($title)>180)return $this->invalid('Title is required and must be at most 180 characters');
        if($description===''||mb_strlen($description)>10000)return $this->invalid('Description is required and must be at most 10000 characters');
        $category=(string)($data['category']??'other');if(!in_array($category,self::CATEGORIES,true))return $this->invalid('Invalid opportunity category');
        $status=(string)($data['status']??'draft');if(!in_array($status,['draft','published','archived'],true))return $this->invalid('Invalid opportunity status');
        $roles=$data['audience_roles']??[];if(is_string($roles))$roles=array_filter(array_map('trim',explode(',',$roles)));
        if(!is_array($roles)||!$roles)return $this->invalid('Select at least one audience role');
        $roles=array_values(array_unique($roles));foreach($roles as $role)if(!in_array($role,self::ROLES,true))return $this->invalid('Invalid audience role');
        $opens=$this->date($data['opens_at']??null);$closes=$this->date($data['closes_at']??null,true);if($opens&&$closes&&$closes<$opens)return $this->invalid('Closing date must follow opening date');
        $eligibility=trim((string)($data['eligibility']??''));if(mb_strlen($eligibility)>5000)return $this->invalid('Eligibility must be at most 5000 characters');
        $url=trim((string)($data['application_url']??''));$scheme=parse_url($url,PHP_URL_SCHEME);if($url!==''&&(mb_strlen($url)>2048||!filter_var($url,FILTER_VALIDATE_URL)||!in_array(strtolower((string)$scheme),['http','https'],true)))return $this->invalid('Application URL must be a valid http or https URL');
        return ['title'=>$title,'description'=>$description,'category'=>$category,'status'=>$status,'audience_roles'=>$roles,'eligibility'=>$eligibility?:null,'opens_at'=>$opens,'closes_at'=>$closes,'application_url'=>$url?:null];
    }
    private function date($value,bool $endOfDay=false): ?string {if($value===null||$value==='')return null;$value=substr((string)$value,0,10);$date=DateTimeImmutable::createFromFormat('!Y-m-d',$value);if(!$date||$date->format('Y-m-d')!==$value)return $this->invalid('Dates must use YYYY-MM-DD');return $date->format('Y-m-d').' '.($endOfDay?'23:59:59':'00:00:00');}
    private function assertTransition(string $from,string $to): void {
        $allowed=['draft'=>['draft','published','archived'],'published'=>['published','archived'],'archived'=>['archived']];
        if(!in_array($to,$allowed[$from]??[],true))$this->invalid('Published opportunities cannot return to draft, and archived opportunities cannot be reopened');
    }
    private function find(string $id,int $schoolId): ?array {$key=ctype_digit($id)?'id':'opportunity_code';$stmt=$this->db->prepare("SELECT * FROM opportunities WHERE $key=? AND school_id=?");$stmt->execute([$id,$schoolId]);$row=$stmt->fetch(PDO::FETCH_ASSOC);if(!$row)return null;$this->present($row);return $row;}
    private function present(array &$row): void {$now=(new DateTimeImmutable())->format('Y-m-d H:i:s');$row['is_open']=$row['status']==='published'&&(empty($row['opens_at'])||$row['opens_at']<=$now)&&(empty($row['closes_at'])||$row['closes_at']>=$now);$row['audience_roles']=json_decode($row['audience_roles'],true,512,JSON_THROW_ON_ERROR);foreach(['opens_at','closes_at'] as $field)if(!empty($row[$field]))$row[$field]=substr($row[$field],0,10);}
    private function code(): string {return substr(bin2hex(random_bytes(7)),0,13);}
    private function notifyAudience(int $schoolId,string $opportunityId,string $title,array $roles): void {
        $placeholders=implode(',',array_fill(0,count($roles),'?'));$query=$this->db->prepare("SELECT DISTINCT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE u.school_id=? AND u.status='active' AND r.role_name IN ($placeholders)");$query->execute([$schoolId,...$roles]);$insert=$this->db->prepare("INSERT INTO notifications(school_id,user_id,type,title,message,data) VALUES(?,?,'opportunity',?,?,?)");
        foreach($query->fetchAll(PDO::FETCH_COLUMN) as $userId)$insert->execute([$schoolId,$userId,'New opportunity: '.$title,'A new opportunity matching your role has been published.',json_encode(['opportunity_id'=>$opportunityId],JSON_THROW_ON_ERROR)]);
    }
    private function invalid(string $message): never {http_response_code(422);throw new InvalidArgumentException($message);}
    private function error(string $message,int $status): array {http_response_code($status);return ['success'=>false,'message'=>$message,'data'=>null];}
}
