<?php
declare(strict_types=1);

require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../middleware/RBACMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';

final class RoleManagementController
{
    private PDO $db;
    public function __construct(){ $this->db=getDB(); }

    public function permissions(): array
    {
        $this->actor('users.view');
        $catalog=RBACMiddleware::permissionCatalog();
        foreach ($catalog as &$entry) {
            $entry['default_roles']=array_values(array_filter(['student','parent','teacher','staff','driver','admin','master','owner'],
                fn($role)=>RBACMiddleware::hasPermission($role,$entry['key'])));
        }
        return ApiResponse::success($catalog,'Permission catalog retrieved');
    }

    public function index(): array
    {
        $actor=$this->actor('users.view');
        $stmt=$this->db->prepare("SELECT r.id,r.role_code,r.name,r.description,r.person_type,r.status,r.created_at,r.updated_at,
            COUNT(DISTINCT a.id) assignment_count,
            GROUP_CONCAT(DISTINCT p.permission_key ORDER BY p.permission_key SEPARATOR ',') permissions
            FROM school_custom_roles r
            LEFT JOIN school_custom_role_permissions p ON p.role_id=r.id
            LEFT JOIN user_school_custom_roles a ON a.role_id=r.id
            WHERE r.school_id=? GROUP BY r.id ORDER BY r.status,r.name");
        $stmt->execute([$actor['school_id']]);
        $rows=$stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach($rows as&$row){$row['permissions']=empty($row['permissions'])?[]:explode(',',(string)$row['permissions']);$row['assignment_count']=(int)$row['assignment_count'];}unset($row);
        return ApiResponse::success($rows,'School roles retrieved');
    }

    public function store(array $data): array
    {
        $actor=$this->actor('users.edit');
        $clean=$this->validate($data);
        if(isset($clean['error']))return $clean['error'];
        $this->db->beginTransaction();
        try{
            $code=$this->code();
            $stmt=$this->db->prepare('INSERT INTO school_custom_roles(role_code,school_id,name,description,person_type,created_by) VALUES(?,?,?,?,?,?)');
            $stmt->execute([$code,$actor['school_id'],$clean['name'],$clean['description'],$clean['person_type'],$actor['user_id']]);
            $id=(int)$this->db->lastInsertId();
            $this->replacePermissions($id,$clean['permissions']);
            $this->db->commit();
            return ApiResponse::success(['role_code'=>$code],'School role created',201);
        }catch(PDOException $error){if($this->db->inTransaction())$this->db->rollBack();return ApiResponse::error($error->getCode()==='23000'?'A role with this name already exists':'Role could not be created',$error->getCode()==='23000'?409:500);}
    }

    public function update(string $code,array $data): array
    {
        $actor=$this->actor('users.edit');
        $clean=$this->validate($data);
        if(isset($clean['error']))return $clean['error'];
        $this->db->beginTransaction();
        try{
            $stmt=$this->db->prepare("SELECT id,person_type FROM school_custom_roles WHERE role_code=? AND school_id=? AND status='active' FOR UPDATE");
            $stmt->execute([$code,$actor['school_id']]);
            $role=$stmt->fetch(PDO::FETCH_ASSOC);
            if (!$role) {
                $this->db->rollBack();
                return ApiResponse::error('Role not found',404);
            }
            $id=(int)$role['id'];
            if ($role['person_type'] !== $clean['person_type']) {
                $assignments=$this->db->prepare('SELECT 1 FROM user_school_custom_roles WHERE role_id=? AND school_id=? LIMIT 1');
                $assignments->execute([$id,$actor['school_id']]);
                if ($assignments->fetchColumn()) {
                    $this->db->rollBack();
                    return ApiResponse::error('Remove the existing assignments before changing the person type.',409);
                }
            }
            $this->db->prepare('UPDATE school_custom_roles SET name=?,description=?,person_type=? WHERE id=?')->execute([$clean['name'],$clean['description'],$clean['person_type'],$id]);
            $this->replacePermissions($id,$clean['permissions']);
            $this->invalidateRoleSessions($id);
            $this->db->commit();
            return ApiResponse::success(['role_code'=>$code],'School role updated');
        }catch(PDOException $error){if($this->db->inTransaction())$this->db->rollBack();return ApiResponse::error($error->getCode()==='23000'?'A role with this name already exists':'Role could not be updated',$error->getCode()==='23000'?409:500);}
    }

    public function archive(string $code): array
    {
        $actor=RBACMiddleware::requireSchoolPermission('users.edit',true);
        $this->db->beginTransaction();
        try {
            require_once __DIR__.'/../services/SchoolGovernance.php';
            (new SchoolGovernance($this->db))->schoolLock((int)$actor['school_id']);
            if (!SchoolOperations::forActor($actor)?->roleArchiveAvailable()) {
                $this->db->rollBack();
                return ApiResponse::error('Ask the school owner to review this role.',403);
            }
            $stmt=$this->db->prepare("SELECT * FROM school_custom_roles WHERE role_code=? AND school_id=? AND status='active' FOR UPDATE");
            $stmt->execute([$code,$actor['school_id']]);
            $role=$stmt->fetch(PDO::FETCH_ASSOC);
            if (!$role) {
                $this->db->rollBack();
                return ApiResponse::error('Role not found',404);
            }
            $id=(int)$role['id'];
            require_once __DIR__.'/../services/DeletionApprovalService.php';
            $decision = DeletionApprovalService::authorizeRoleArchive($actor, $code);
            if ($decision !== null) {
                $this->db->commit();
                return $decision;
            }
            if (!$this->archiveApproved($actor,$id,$role)) {
                require_once __DIR__.'/../services/DeletionApprovalService.php';
                DeletionApprovalService::deferClaim();
                $this->db->commit();
                return ApiResponse::error('Approval requested. Check Settings → Approvals and retry after approval.',409);
            }
            $this->invalidateRoleSessions($id);
            $this->db->prepare("UPDATE school_custom_roles SET status='archived' WHERE id=? AND school_id=?")->execute([$id,$actor['school_id']]);
            $response = ApiResponse::success(null,'School role archived');
            DeletionApprovalService::finalizeExecuted($response);
            $this->db->commit();
            return $response;
        } catch (DomainException $error) {
            $this->db->rollBack();
            return ApiResponse::error($error->getMessage(),$error->getCode());
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $error;
        }
    }

    public function assign(string $userCode,array $data): array
    {
        $actor=$this->actor('users.edit');
        if(($data['scope_type']??'school')!=='school')return ApiResponse::error('Class, subject and relationship scopes are not enabled until their record filters are installed',422);
        $roleCode=is_string($data['role_code']??null) ? trim($data['role_code']) : '';
        if (!preg_match('/\A[A-Za-z0-9]{13}\z/', $roleCode)) return ApiResponse::error('Select a valid custom role',422);
        $this->db->beginTransaction();
        try{
            $user=$this->db->prepare('SELECT u.id,r.role_name FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE u.user_code=? AND u.school_id=? LIMIT 1 FOR UPDATE');
            $user->execute([$userCode,$actor['school_id']]);$target=$user->fetch(PDO::FETCH_ASSOC);
            $role=$this->db->prepare("SELECT id,person_type FROM school_custom_roles WHERE role_code=? AND school_id=? AND status='active' FOR UPDATE");$role->execute([$roleCode,$actor['school_id']]);$custom=$role->fetch(PDO::FETCH_ASSOC);
            if(!$target||!$custom){$this->db->rollBack();return ApiResponse::error('User or role not found',404);}
            if($custom['person_type']!==$target['role_name']&&!($custom['person_type']==='admin'&&in_array($target['role_name'],['admin','master','owner'],true))){$this->db->rollBack();return ApiResponse::error('Role person type does not match the user',422);}
            $stmt=$this->db->prepare("INSERT IGNORE INTO user_school_custom_roles(user_id,school_id,role_id,scope_type,scope_id,created_by) VALUES(?,?,?,'school',0,?)");
            $stmt->execute([$target['id'],$actor['school_id'],$custom['id'],$actor['user_id']]);
            $assigned=$stmt->rowCount()===1;
            if($assigned)$this->db->prepare('UPDATE users SET session_version=session_version+1 WHERE id=?')->execute([$target['id']]);
            $this->db->commit();return ApiResponse::success(null,$assigned?'Role assigned':'Role was already assigned');
        }catch(Throwable){if($this->db->inTransaction())$this->db->rollBack();return ApiResponse::error('Role could not be assigned',500);}
    }

    public function unassign(string $userCode,string $roleCode): array
    {
        $actor=$this->actor('users.edit');
        $stmt=$this->db->prepare("DELETE a FROM user_school_custom_roles a JOIN users u ON u.id=a.user_id JOIN school_custom_roles r ON r.id=a.role_id WHERE u.user_code=? AND r.role_code=? AND a.school_id=?");
        $stmt->execute([$userCode,$roleCode,$actor['school_id']]);
        if(!$stmt->rowCount())return ApiResponse::error('Role assignment not found',404);
        $this->db->prepare('UPDATE users SET session_version=session_version+1 WHERE user_code=?')->execute([$userCode]);
        return ApiResponse::success(null,'Role assignment removed');
    }

    private function archiveApproved(array $actor, int $roleId, array $role): bool
    {
        $governance=$this->db->query("SELECT 1 FROM information_schema.TABLES
            WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='school_governance_rules' LIMIT 1");
        if (!$governance->fetchColumn()) return true;

        $file=__DIR__.'/../services/SchoolGovernance.php';
        if (!is_file($file)) throw new DomainException('Role approval is temporarily unavailable.',503);
        require_once $file;
        return (new SchoolGovernance($this->db))->authorize($actor,'roles.archive',$roleId,$role);
    }

    private function validate(array $data): array
    {
        $name=is_string($data['name']??null) ? trim($data['name']) : '';
        $description=is_string($data['description']??null) ? trim($data['description']) : '';
        $type=is_string($data['person_type']??null) ? $data['person_type'] : '';
        $permissions=$data['permissions']??[];
        if(mb_strlen($name)<2||mb_strlen($name)>100)return ['error'=>ApiResponse::error('Role name must be 2 to 100 characters',422)];
        if(mb_strlen($description)>500)return ['error'=>ApiResponse::error('Role description is too long',422)];
        if(!in_array($type,['student','parent','teacher','staff','driver','admin'],true))return ['error'=>ApiResponse::error('Select a valid person type',422)];
        if(!is_array($permissions)||count($permissions)>200)return ['error'=>ApiResponse::error('Select valid permissions',422)];
        $available=array_column(RBACMiddleware::permissionCatalog(),'key');$permissions=array_values(array_unique(array_filter($permissions,'is_string')));
        foreach($permissions as$key)if(!in_array($key,$available,true))return ['error'=>ApiResponse::error('Unknown permission: '.$key,422)];
        return ['name'=>$name,'description'=>$description?:null,'person_type'=>$type,'permissions'=>$permissions];
    }

    private function replacePermissions(int $roleId,array $permissions): void
    {
        $this->db->prepare('DELETE FROM school_custom_role_permissions WHERE role_id=?')->execute([$roleId]);
        $stmt=$this->db->prepare('INSERT INTO school_custom_role_permissions(role_id,permission_key) VALUES(?,?)');
        foreach($permissions as$key)$stmt->execute([$roleId,$key]);
    }
    private function actor(string $permission): array
    {
        $actor=RBACMiddleware::requireSchoolPermission($permission,$permission!=='users.view');
        if(!in_array($actor['role']??'',['admin','master','owner'],true) ||
            ($permission!=='users.view' && !SchoolOperations::forActor($actor)?->owner)){
            http_response_code(403);header('Content-Type: application/json');echo json_encode(['success'=>false,'message'=>'Only school administrators can manage roles','data'=>null]);exit;
        }
        return $actor;
    }
    private function invalidateRoleSessions(int $roleId): void { $this->db->prepare('UPDATE users u JOIN user_school_custom_roles a ON a.user_id=u.id SET u.session_version=u.session_version+1 WHERE a.role_id=?')->execute([$roleId]); }
    private function code(): string { return substr(bin2hex(random_bytes(7)),0,13); }
}
