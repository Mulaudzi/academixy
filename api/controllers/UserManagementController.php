<?php

/**
 * User Management Controller
 * Manages user CRUD operations and multi-school user access
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/MultiSchoolUserService.php';
require_once __DIR__ . '/../services/PasswordPolicy.php';
require_once __DIR__ . '/../services/DomainEventService.php';
require_once __DIR__ . '/../services/SchoolGovernance.php';

class UserManagementController {
    private $db;
    private $apiResponse;
    private $identifierService;
    private $multiSchoolService;

    public function __construct() {
        $this->db = getDB();
        $this->apiResponse = new ApiResponse();
        $this->identifierService = new IdentifierService();
        $this->multiSchoolService = new MultiSchoolUserService();
    }

    /**
     * List all users
     */
    public function index($params = []) {
        RBACMiddleware::requirePermission('users.view');
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_MASTER]);

        $page = max(1, intval($params['page'] ?? 1));
        $limit = min(MAX_PAGE_SIZE, max(1, intval($params['limit'] ?? DEFAULT_PAGE_SIZE)));
        $offset = ($page - 1) * $limit;
        $search = $params['search'] ?? '';
        $role = $params['role'] ?? '';
        $status = $params['status'] ?? '';

        $where = ['u.school_id = ?'];
        $bindings = [AuthMiddleware::authenticate()['school_id']];

        if (!empty($search)) {
            $where[] = "(u.first_name LIKE ? OR u.last_name LIKE ? OR u.email LIKE ? OR u.user_code LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindings = array_merge($bindings, [$searchTerm, $searchTerm, $searchTerm, $searchTerm]);
        }

        if (!empty($role)) {
            $where[] = "ur.role_id = ?";
            $bindings[] = $role;
        }

        if (!empty($status)) {
            $where[] = "u.status = ?";
            $bindings[] = $status;
        }

        $whereClause = !empty($where) ? "WHERE " . implode(' AND ', $where) : "";

        // Count total
        $countStmt = $this->db->prepare("
            SELECT COUNT(DISTINCT u.id) as total 
            FROM users u
            LEFT JOIN user_roles ur ON u.id = ur.user_id
            {$whereClause}
        ");
        $countStmt->execute($bindings);
        $total = $countStmt->fetch()['total'];

        // Get users
        $stmt = $this->db->prepare("
            SELECT DISTINCT u.*, 
                   GROUP_CONCAT(r.role_name) as roles,
                   COUNT(DISTINCT usa.school_id) as accessible_schools
            FROM users u
            LEFT JOIN user_roles ur ON u.id = ur.user_id
            LEFT JOIN roles r ON ur.role_id = r.id
            LEFT JOIN user_school_access usa ON u.id = usa.user_id
            {$whereClause}
            GROUP BY u.id
            ORDER BY u.first_name, u.last_name, u.id
            LIMIT {$limit} OFFSET {$offset}
        ");
        $stmt->execute($bindings);
        $users = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $users = $this->apiResponse->wrapData(array_map([self::class,'publicUser'],$users), 'users');

        return $this->apiResponse->paginated($users, $total, $page, $limit);
    }

    /**
     * Get single user by code
     */
    public function show($userCode) {
        RBACMiddleware::requirePermission('users.view');

        $userId = $this->identifierService->getUserIdByCode($userCode);
        if (!$userId) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        $stmt = $this->db->prepare("
            SELECT u.*,
                   GROUP_CONCAT(DISTINCT r.role_name) as roles,
                   GROUP_CONCAT(DISTINCT s.school_code) as school_codes,
                   GROUP_CONCAT(DISTINCT s.name) as school_names
            FROM users u
            LEFT JOIN user_roles ur ON u.id = ur.user_id
            LEFT JOIN roles r ON ur.role_id = r.id
            LEFT JOIN user_school_access usa ON u.id = usa.user_id
            LEFT JOIN schools s ON usa.school_id = s.id
            WHERE u.id = ?
            GROUP BY u.id
        ");
        $stmt->execute([$userId]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$user) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        $user = $this->apiResponse->wrapData(self::publicUser($user), 'users');
        return $this->apiResponse->success($user);
    }

    /**
     * Create new user
     */
    public function store($params) {
        $actor=RBACMiddleware::requirePermission('users.create');
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER]);
        $schoolId=(int)$actor['school_id'];
        $fields=[];
        foreach(['roles','role_in_school','access_level','is_primary']as$key)if(array_key_exists($key,$params))return ApiResponse::error('Use the dedicated school and role assignment actions',422);
        foreach(['first_name','last_name','email','password']as$key)if(!isset($params[$key])||!is_string($params[$key])||trim($params[$key])==='')$fields[$key]=ucfirst(str_replace('_',' ',$key)).' is required';
        $first=trim((string)($params['first_name']??''));$last=trim((string)($params['last_name']??''));$email=strtolower(trim((string)($params['email']??'')));$phone=trim((string)($params['phone']??''));$password=(string)($params['password']??'');
        if($first!==''&&mb_strlen($first)>100)$fields['first_name']='First name must be at most 100 characters';
        if($last!==''&&mb_strlen($last)>100)$fields['last_name']='Last name must be at most 100 characters';
        if($email!==''&&(!filter_var($email,FILTER_VALIDATE_EMAIL)||mb_strlen($email)>255))$fields['email']='Enter a valid email address';
        if($phone!==''&&(!preg_match('/^\+?[0-9][0-9\s().-]{6,24}$/',$phone)||mb_strlen($phone)>50))$fields['phone']='Enter a valid phone number';
        if($password!==''&&(!PasswordPolicy::valid($this->db,$schoolId,$password)||strlen($password)>128))$fields['password']='Password must meet the school length policy and be at most 128 characters';
        $role=$params['role']??'';
        if(!is_string($role)||!in_array($role,['student','parent','teacher','staff','driver','admin'],true))$fields['role']='Select a supported role';
        if($role==='admin'&&!in_array($actor['role'],['owner',ROLE_MASTER,ROLE_DEVELOPER],true))$fields['role']='School owners and authorized leadership can create administrator accounts';
        if($fields)return ApiResponse::error('Correct the highlighted fields',422,['fields'=>$fields]);
        try {
            $this->db->beginTransaction();
            $check = $this->db->prepare("SELECT id FROM users WHERE email = ? FOR UPDATE");
            $check->execute([$email]);
            if ($check->fetch()) {
                $this->db->rollBack();
                return ApiResponse::error('Correct the highlighted fields',409,['fields'=>['email'=>'Email already exists']]);
            }

            // Create user
            $stmt = $this->db->prepare("
                INSERT INTO users (
                    first_name, last_name, email, password, 
                    phone, school_id, user_code, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', NOW())
            ");

            $stmt->execute([
                $first,
                $last,
                $email,
                password_hash($password, PASSWORD_ARGON2ID),
                $phone?:null,
                $schoolId,
                'u'.substr(bin2hex(random_bytes(6)),0,12),
            ]);

            $userId = (int)$this->db->lastInsertId();
            $roleStmt=$this->db->prepare('INSERT INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE role_name=?');$roleStmt->execute([$userId,$role]);
            if($roleStmt->rowCount()!==1)throw new DomainException('Configured role is unavailable');
            (new DomainEventService($this->db))->append($schoolId,(int)$actor['user_id'],'user',(string)$userId,'user.created',['user_id'=>(string)$userId,'role'=>$role],"user:{$userId}:created");

            $user = $this->getUserById($userId);
            $user = $this->apiResponse->wrapData(self::publicUser($user), 'users');
            $this->db->commit();
            return $this->apiResponse->success($user, 'User created successfully');
        } catch (Throwable $e) {
            if($this->db->inTransaction())$this->db->rollBack();
            error_log('User creation failed ['.get_class($e).']');
            return ApiResponse::error('User could not be created',500);
        }
    }

    /**
     * Update user
     */
    public function update($userCode, $params) {
        $actor=RBACMiddleware::requirePermission('users.edit');
        $school=(int)$actor['school_id'];
        $fields=['first_name','last_name','phone','status','avatar'];
        foreach(['first_name','last_name']as$key)if(array_key_exists($key,$params)&&(!is_string($params[$key])||trim($params[$key])===''))return ApiResponse::error($key.' is required',422);
        if(isset($params['status'])&&!in_array($params['status'],['active','inactive','suspended'],true))return ApiResponse::error('Invalid status',422);
        if(isset($params['expected_revision'])&&(!is_string($params['expected_revision'])||!preg_match('/^[a-f0-9]{64}$/',$params['expected_revision'])))return ApiResponse::error('Invalid expected revision',422);
        $ownsTransaction=!$this->db->inTransaction();
        try {
            if($ownsTransaction)$this->db->beginTransaction();
            $q=$this->db->prepare('SELECT * FROM users WHERE user_code=? AND school_id=? FOR UPDATE');$q->execute([$userCode,$school]);$row=$q->fetch(PDO::FETCH_ASSOC);
            if(!$row){if($ownsTransaction)$this->db->rollBack();return ApiResponse::error('User not found',404);}
            if(isset($params['expected_revision'])&&!hash_equals(self::revision($row),$params['expected_revision'])){if($ownsTransaction)$this->db->rollBack();return ApiResponse::error('User changed; reload before saving',409);}
            $updates=[];$bindings=[];
            foreach($fields as$key)if(array_key_exists($key,$params)){$updates[]="`{$key}`=?";$bindings[]=$params[$key];}
            if(!empty($params['password'])){$updates[]='password=?';$bindings[]=password_hash($params['password'],PASSWORD_BCRYPT);}
            if(!$updates){if($ownsTransaction)$this->db->rollBack();return ApiResponse::error('No fields to update',422);}
            if(!empty($params['password'])||(isset($params['status'])&&$params['status']!==$row['status']))$updates[]='session_version=session_version+1';
            $bindings[]=$row['id'];$bindings[]=$school;
            $q=$this->db->prepare('UPDATE users SET '.implode(',',$updates).',updated_at=NOW() WHERE id=? AND school_id=?');$q->execute($bindings);
            $user=$this->getUserById($row['id']);
            $response=ApiResponse::success($this->apiResponse->wrapData(self::publicUser($user),'users'),'User updated successfully');
            if($ownsTransaction)$this->db->commit();return $response;
        }catch(Throwable $e){error_log('User update failure ['.get_class($e).'] code '.$e->getCode().' at line '.$e->getLine());if($this->db->inTransaction())if($ownsTransaction)$this->db->rollBack();return ApiResponse::error('User update failed',500);}
    }

    private static function revision(array $row):string {
        $values=[];foreach(['id','school_id','first_name','last_name','email','phone','status','avatar','password','updated_at']as$key)$values[$key]=$row[$key]??null;
        return hash('sha256',json_encode($values));
    }
    private static function publicUser(array $row):array {
        $public=array_intersect_key($row,array_flip(['id','user_code','school_id','first_name','last_name','email','phone','status','avatar','created_at','updated_at','roles','school_codes','school_names','accessible_schools']));
        $public['revision']=self::revision($row);return $public;
    }

    /**
     * Delete user
     */
    public function destroy($userCode) {
        $actor=RBACMiddleware::requirePermission('users.delete');
        $q=$this->db->prepare('SELECT id FROM users WHERE user_code=? AND school_id=?');$q->execute([$userCode,$actor['school_id']]);$id=$q->fetchColumn();
        if(!$id)return ApiResponse::error('User not found',404);
        $q=$this->db->prepare("UPDATE users SET status='inactive',session_version=session_version+1,updated_at=NOW() WHERE id=? AND school_id=?");$q->execute([$id,$actor['school_id']]);
        return ApiResponse::success(null,'User archived successfully');
    }

    /**
     * Get user's accessible schools
     */
    public function getUserSchools($userCode) {
        RBACMiddleware::requirePermission('users.view');

        $userId = $this->identifierService->getUserIdByCode($userCode);
        if (!$userId) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        try {
            $schools = $this->multiSchoolService->getUserSchools($userId);
            return $this->apiResponse->success($schools);
        } catch (Exception $e) {
            return $this->apiResponse->error('Failed to get schools: ' . $e->getMessage());
        }
    }

    /**
     * Add user to school
     */
    public function addToSchool($userCode, $params) {
        $actor = RBACMiddleware::requireSchoolPermission('users.edit', true);

        $userId = $this->identifierService->getUserIdByCode($userCode);
        if (!$userId) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        if (empty($params['school_id'])) {
            return $this->apiResponse->error('school_id is required');
        }
        $schoolId = (int)$params['school_id'];
        $role = $params['role_in_school'] ?? 'staff';
        $accessLevel = $params['access_level'] ?? 'view';
        if ($schoolId !== (int)$actor['school_id'] || (int)$userId === (int)$actor['user_id']) {
            return $this->apiResponse->error('School membership assignment denied', 403);
        }
        if (!in_array($role, ['owner','master','admin','developer','teacher','staff','driver','student','parent'], true)
            || !in_array($accessLevel, ['view','edit','full'], true)) {
            return $this->apiResponse->error('Invalid school role or access level', 422);
        }
        $target=AuthMiddleware::schoolAuthority((int)$userId,$schoolId);
        if (!$this->canManageRole($actor['role'],$role) || ($target && !$this->canManageRole($actor['role'],$target['role']))) {
            return $this->apiResponse->error('School role assignment denied',403);
        }
        if (!empty($params['is_primary'])) return $this->apiResponse->error('The member chooses their default school in account settings',422);

        try {
            $result = $this->multiSchoolService->addUserToSchool(
                $userId,
                $schoolId,
                $role,
                $params['is_primary'] ?? false,
                $accessLevel
            );
            if (!$result['success']) return $this->apiResponse->error('Unable to save school membership', 409);

            $schools = $this->multiSchoolService->getUserSchools($userId);
            return $this->apiResponse->success($schools, 'User added to school');
        } catch (Exception $e) {
            return $this->apiResponse->error('Failed to add user to school: ' . $e->getMessage());
        }
    }

    /**
     * Remove user from school
     */
    public function removeFromSchool($userCode, $schoolCode) {
        $actor=RBACMiddleware::requireSchoolPermission('users.edit',true);
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_MASTER]);

        $userId = $this->identifierService->getUserIdByCode($userCode);
        $schoolId = $this->identifierService->getSchoolIdByCode($schoolCode);

        if (!$userId || !$schoolId) {
            return $this->apiResponse->error('User or school not found', 'NOT_FOUND');
        }

        $target=AuthMiddleware::schoolAuthority((int)$userId,(int)$schoolId);
        if ((int)$schoolId!==(int)$actor['school_id'] || (int)$userId===(int)$actor['user_id']
            || !$target || !$this->canManageRole($actor['role'],$target['role'])) {
            return $this->apiResponse->error('School membership removal denied',403);
        }

        try {
            $this->multiSchoolService->removeUserFromSchool($userId, $schoolId);
            $schools = $this->multiSchoolService->getUserSchools($userId);
            return $this->apiResponse->success($schools, 'User removed from school');
        } catch (Exception $e) {
            return $this->apiResponse->error('Failed to remove user from school: ' . $e->getMessage());
        }
    }

    /**
     * Assign role to user
     */
    public function assignRole($userCode, $params) {
        $actor=RBACMiddleware::requireSchoolPermission('users.edit',true);
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_MASTER]);

        $userId = $this->identifierService->getUserIdByCode($userCode);
        if (!$userId) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        if (empty($params['role_id'])) {
            return $this->apiResponse->error('role_id is required');
        }

        $ownsTransaction = !$this->db->inTransaction();
        if ($ownsTransaction) $this->db->beginTransaction();
        try {
            $lock=$this->db->prepare('SELECT school_id FROM users WHERE id=? FOR UPDATE');$lock->execute([$userId]);
            $primary=(int)$lock->fetchColumn();
            $role=$this->db->prepare('SELECT role_name FROM roles WHERE id=?');$role->execute([$params['role_id']]);
            $assigned=(string)$role->fetchColumn();
            $target=AuthMiddleware::schoolAuthority((int)$userId,(int)$actor['school_id'],true);
            if ($primary!==(int)$actor['school_id'] || (int)$userId===(int)$actor['user_id']
                || !$target || !$this->canManageRole($actor['role'],$target['role']) || !$this->canManageRole($actor['role'],$assigned)) {
                if ($ownsTransaction) $this->db->rollBack();
                return $this->apiResponse->error('School role change denied',403);
            }
            // Check if already has role
            $check = $this->db->prepare("
                SELECT id FROM user_roles 
                WHERE user_id = ? AND role_id = ?
            ");
            $check->execute([$userId, $params['role_id']]);
            if ($check->fetch()) {
                if ($ownsTransaction) $this->db->rollBack();
                return $this->apiResponse->error('User already has this role', 'DUPLICATE');
            }

            $stmt = $this->db->prepare("
                INSERT INTO user_roles (user_id, role_id)
                VALUES (?, ?)
            ");
            $stmt->execute([$userId, $params['role_id']]);
            $this->db->prepare('UPDATE users SET session_version=session_version+1 WHERE id=?')->execute([$userId]);

            $user = $this->getUserById($userId);
            $user = $this->apiResponse->wrapData(self::publicUser($user), 'users');

            if ($ownsTransaction) $this->db->commit();
            return $this->apiResponse->success($user, 'Role assigned successfully');
        } catch (Exception $e) {
            if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
            return $this->apiResponse->error('Failed to assign role: ' . $e->getMessage());
        }
    }

    /**
     * Remove role from user
     */
    public function removeRole($userCode, $roleId) {
        $actor=RBACMiddleware::requireSchoolPermission('users.edit',true);
        RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_MASTER]);

        $userId = $this->identifierService->getUserIdByCode($userCode);
        if (!$userId) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        $ownsTransaction = !$this->db->inTransaction();
        if ($ownsTransaction) $this->db->beginTransaction();
        try {
            $lock=$this->db->prepare('SELECT school_id FROM users WHERE id=? FOR UPDATE');$lock->execute([$userId]);
            $primary=(int)$lock->fetchColumn();
            $role=$this->db->prepare('SELECT role_name FROM roles WHERE id=?');$role->execute([$roleId]);
            $assigned=(string)$role->fetchColumn();
            $target=AuthMiddleware::schoolAuthority((int)$userId,(int)$actor['school_id'],true);
            if ($primary!==(int)$actor['school_id'] || (int)$userId===(int)$actor['user_id']
                || !$target || !$this->canManageRole($actor['role'],$target['role']) || !$this->canManageRole($actor['role'],$assigned)) {
                if ($ownsTransaction) $this->db->rollBack();
                return $this->apiResponse->error('School role change denied',403);
            }
            $stmt = $this->db->prepare("
                DELETE FROM user_roles 
                WHERE user_id = ? AND role_id = ?
            ");
            $stmt->execute([$userId, $roleId]);
            if ($stmt->rowCount()) $this->db->prepare('UPDATE users SET session_version=session_version+1 WHERE id=?')->execute([$userId]);

            $user = $this->getUserById($userId);
            $user = $this->apiResponse->wrapData(self::publicUser($user), 'users');

            if ($ownsTransaction) $this->db->commit();
            return $this->apiResponse->success($user, 'Role removed successfully');
        } catch (Exception $e) {
            if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
            return $this->apiResponse->error('Failed to remove role: ' . $e->getMessage());
        }
    }

    private function canManageRole(string $actor,string $target): bool
    {
        if (!isset(SchoolGovernance::LEVEL[$target]) || $target==='owner') return false;
        return $actor==='developer' || (SchoolGovernance::LEVEL[$actor]??0)>SchoolGovernance::LEVEL[$target];
    }

    /**
     * Get user by ID (helper)
     */
    private function getUserById($userId) {
        $stmt = $this->db->prepare("
            SELECT u.*,
                   GROUP_CONCAT(DISTINCT r.role_name) as roles
            FROM users u
            LEFT JOIN user_roles ur ON u.id = ur.user_id
            LEFT JOIN roles r ON ur.role_id = r.id
            WHERE u.id = ?
            GROUP BY u.id
        ");
        $stmt->execute([$userId]);
        return $stmt->fetch(PDO::FETCH_ASSOC);
    }

    private function profileActor($userId):array|false {
        $actor=AuthMiddleware::authenticate();
        if((int)$actor['user_id']===(int)$userId||in_array($actor['role'],['owner',ROLE_ADMIN,ROLE_MASTER,ROLE_DEVELOPER],true))return $actor;
        return false;
    }
    /**
     * Get user profile information
     */
    public function getUserProfile($userId) {
        try {
            $actor=$this->profileActor($userId);if(!$actor)return $this->apiResponse->error('Profile not found',404);
            $stmt = $this->db->prepare("
                SELECT 
                    id, 
                    first_name, 
                    last_name, 
                    email, 
                    phone, 
                    avatar,
                    bio,
                    title,
                    (SELECT r.role_name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=users.id LIMIT 1) AS role,
                    created_at,
                    updated_at
                FROM users 
                WHERE id = ? AND school_id=? AND status <> 'inactive'
            ");
            $stmt->execute([$userId,$actor['school_id']]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if (!$user) {
                return $this->apiResponse->error('User not found', 404);
            }
            
            // Ensure avatar path is absolute URL if it's a relative path
            if ($user['avatar'] && !filter_var($user['avatar'], FILTER_VALIDATE_URL)) {
                $user['avatar'] = $this->getAssetUrl($user['avatar']);
            }
            
            return $this->apiResponse->success($user);
            
        } catch (Throwable $e) {
            error_log('Profile read failed ['.get_class($e).']');return $this->apiResponse->error('Unable to load profile',500);
        }
    }
    
    /**
     * Update user profile information
     */
    public function updateUserProfile($userId, $data) {
        $actor=$this->profileActor($userId);if(!$actor)return $this->apiResponse->error('Profile not found',404);
        $fields=[];
        foreach(['first_name','last_name']as$key)if(array_key_exists($key,$data)&&(!is_string($data[$key])||trim($data[$key])===''||mb_strlen($data[$key])>100))$fields[$key]='Enter a valid name';
        if(array_key_exists('email',$data)&&(!is_string($data['email'])||!filter_var($data['email'],FILTER_VALIDATE_EMAIL)||mb_strlen($data['email'])>255))$fields['email']='Enter a valid email';
        if(array_key_exists('phone',$data)&&$data['phone']!==null&&$data['phone']!==''&&(!is_string($data['phone'])||!preg_match('/^\+?[0-9][0-9\s().-]{6,24}$/',$data['phone'])||mb_strlen($data['phone'])>50))$fields['phone']='Enter a valid phone number';
        foreach(['bio'=>5000,'title'=>150]as$key=>$limit)if(array_key_exists($key,$data)&&$data[$key]!==null&&(!is_string($data[$key])||mb_strlen($data[$key])>$limit))$fields[$key]='Value is too long';
        if($fields)return ApiResponse::error('Correct the highlighted fields',422,['fields'=>$fields]);
        $ownsTransaction=!$this->db->inTransaction();
        try {
            if($ownsTransaction)$this->db->beginTransaction();
            // Validate user exists
            $stmt = $this->db->prepare("SELECT id,avatar,updated_at,created_at FROM users WHERE id = ? AND school_id=? AND status <> 'inactive' FOR UPDATE");
            $stmt->execute([$userId,$actor['school_id']]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if (!$user) {
                if($ownsTransaction)$this->db->rollBack();
                return $this->apiResponse->error('User not found', 404);
            }

            // Profile information cannot overwrite a concurrently saved private photo.
            if (isset($data['avatar'])) {
                $stored=(string)($user['avatar']??'');
                $accepted=[$stored];
                if (str_starts_with($stored,'/api/')) $accepted[]=rtrim(APP_URL,'/').$stored;
                if (!is_string($data['avatar']) || !in_array($data['avatar'],$accepted,true)) {if($ownsTransaction)$this->db->rollBack();return $this->apiResponse->error('Profile photo changed; reload or use photo upload',409);}
            }
            
            // Build update fields from provided data
            $updateFields = [];
            $updateValues = [];
            $allowedFields = ['first_name', 'last_name', 'email', 'phone', 'bio', 'title'];
            
            foreach ($allowedFields as $field) {
                if (array_key_exists($field,$data)) {
                    $value=$data[$field];
                    if(is_string($value))$value=trim($value);
                    if($field==='email')$value=strtolower($value);
                    if(in_array($field,['phone','bio','title'],true)&&$value==='')$value=null;
                    // Skip email if it's already taken by another user
                    if ($field === 'email') {
                        $checkStmt = $this->db->prepare(
                            "SELECT id FROM users WHERE email = ? AND id != ? AND status <> 'inactive'"
                        );
                        $checkStmt->execute([$value,$userId]);
                        if ($checkStmt->fetch(PDO::FETCH_ASSOC)) {
                            if($ownsTransaction)$this->db->rollBack();
                            return $this->apiResponse->error('Email already in use by another user', 400);
                        }
                    }
                    
                    $updateFields[] = "$field = ?";
                    $updateValues[]=$value;
                }
            }
            
            if (empty($updateFields)) {
                if($ownsTransaction)$this->db->rollBack();
                return $this->apiResponse->error('No valid fields to update', 400);
            }
            
            // Add updated_at timestamp
            $updateFields[] = "updated_at = NOW()";
            $updateValues[] = $userId;$updateValues[]=$actor['school_id'];
            
            // Execute update
            $query = "UPDATE users SET " . implode(', ', $updateFields) . " WHERE id = ? AND school_id=? AND status <> 'inactive'";
            $stmt = $this->db->prepare($query);
            $stmt->execute($updateValues);
            
            // Fetch and return updated user data
            $getStmt = $this->db->prepare("
                SELECT 
                    id, 
                    first_name, 
                    last_name, 
                    email, 
                    phone, 
                    avatar,
                    bio,
                    title,
                    (SELECT r.role_name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=users.id LIMIT 1) AS role,
                    updated_at
                FROM users 
                WHERE id = ? AND school_id=? AND status <> 'inactive'
            ");
            $getStmt->execute([$userId,$actor['school_id']]);
            $updatedUser = $getStmt->fetch(PDO::FETCH_ASSOC);
            
            // Ensure avatar path is absolute URL
            if ($updatedUser['avatar'] && !filter_var($updatedUser['avatar'], FILTER_VALIDATE_URL)) {
                $updatedUser['avatar'] = $this->getAssetUrl($updatedUser['avatar']);
            }
            
            $changed=array_values(array_intersect($allowedFields,array_keys($data)));(new DomainEventService($this->db))->append((int)$actor['school_id'],(int)$actor['user_id'],'user',(string)$userId,'user.profile_updated',['user_id'=>(string)$userId,'changed_fields'=>$changed],"user:{$userId}:profile-updated:".hash('sha256',json_encode([$changed,array_intersect_key($data,array_flip($changed)),$user['updated_at']??$user['created_at']],JSON_THROW_ON_ERROR)));
            if($ownsTransaction)$this->db->commit();return $this->apiResponse->success($updatedUser, 'Profile updated successfully');
            
        } catch (Throwable $e) {
            if($ownsTransaction&&$this->db->inTransaction())$this->db->rollBack();error_log('Profile update failed ['.get_class($e).']');return $this->apiResponse->error('Unable to update profile',500);
        }
    }
    
    /**
     * Convert relative asset path to absolute URL
     */
    private function getAssetUrl($path) {
        if (empty($path)) {
            return null;
        }
        
        if(str_starts_with($path,'/api/'))return rtrim(APP_URL,'/').$path;
        $baseUrl = sprintf(
            "%s://%s%s",
            isset($_SERVER['HTTPS']) && $_SERVER['HTTPS'] === 'on' ? 'https' : 'http',
            $_SERVER['HTTP_HOST'],
            dirname($_SERVER['SCRIPT_NAME'])
        );
        
        return $baseUrl . '/' . ltrim($path, '/');
    }}
