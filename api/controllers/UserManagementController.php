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
require_once __DIR__ . '/../services/SchoolMembership.php';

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
        RBACMiddleware::requireSchoolPermission('users.create',true);
        return ApiResponse::error('Use Create user to invite a verified IEOSUIA account to this school.',403);
    }

    /**
     * Update user
     */
    public function update($userCode, $params) {
        $actor=RBACMiddleware::requirePermission('users.edit');
        $school=(int)$actor['school_id'];
        if (!SchoolOperations::forActor($actor)?->owner) return ApiResponse::error('Edit school contact details in the People directory.',403);
        $fields=['first_name','last_name','phone'];
        foreach(['first_name','last_name']as$key)if(array_key_exists($key,$params)&&(!is_string($params[$key])||trim($params[$key])===''))return ApiResponse::error($key.' is required',422);
        if(isset($params['status'])&&!in_array($params['status'],['active','inactive','suspended'],true))return ApiResponse::error('Invalid status',422);
        if(isset($params['expected_revision'])&&(!is_string($params['expected_revision'])||!preg_match('/^[a-f0-9]{64}$/',$params['expected_revision'])))return ApiResponse::error('Invalid expected revision',422);
        $ownsTransaction=!$this->db->inTransaction();
        try {
            if($ownsTransaction)$this->db->beginTransaction();
            $q=$this->db->prepare('SELECT * FROM users WHERE user_code=? AND school_id=? FOR UPDATE');$q->execute([$userCode,$school]);$row=$q->fetch(PDO::FETCH_ASSOC);
            if(!$row){if($ownsTransaction)$this->db->rollBack();return ApiResponse::error('User not found',404);}
            if ((int)$row['id']!==(int)$actor['user_id']) {
                if ($ownsTransaction) $this->db->rollBack();
                return ApiResponse::error('Use the school directory to edit another person’s contact details or School access to pause access.',403);
            }
            if (array_key_exists('status',$params) || array_key_exists('password',$params) || array_key_exists('email',$params)) {
                if ($ownsTransaction) $this->db->rollBack();
                return ApiResponse::error('Use School access for memberships and verified account settings for sign-in details.',403);
            }
            if(isset($params['expected_revision'])&&!hash_equals(self::revision($row),$params['expected_revision'])){if($ownsTransaction)$this->db->rollBack();return ApiResponse::error('User changed; reload before saving',409);}
            $updates=[];$bindings=[];
            foreach($fields as$key)if(array_key_exists($key,$params)){$updates[]="`{$key}`=?";$bindings[]=$params[$key];}
            if(!$updates){if($ownsTransaction)$this->db->rollBack();return ApiResponse::error('No fields to update',422);}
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
        $public=array_intersect_key($row,array_flip(['id','user_code','school_id','first_name','last_name','email','phone','status','created_at','updated_at','roles','school_codes','school_names','accessible_schools']));
        $public['revision']=self::revision($row);return $public;
    }

    /**
     * Delete user
     */
    public function destroy($userCode) {
        $actor=RBACMiddleware::requirePermission('users.delete');
        $q=$this->db->prepare('SELECT id FROM users WHERE user_code=? AND school_id=?');$q->execute([$userCode,$actor['school_id']]);$id=$q->fetchColumn();
        if(!$id)return ApiResponse::error('User not found',404);
        $target=AuthMiddleware::schoolAuthority((int)$id,(int)$actor['school_id'],true,true);
        if (!SchoolOperations::forActor($actor)?->owner || !$target || in_array($target['role'],['owner','developer'],true)
            || (int)$id===(int)$actor['user_id']) return ApiResponse::error('This account is protected.',403);
        // The deletion approval middleware has already checked this legacy request.
        // Keep the global identity and every other school intact.
        $ownsTransaction=!$this->db->inTransaction();
        try {
            if ($ownsTransaction) $this->db->beginTransaction();
            $lock=$this->db->prepare("SELECT id FROM schools WHERE id=? AND status='active' FOR UPDATE");
            $lock->execute([$actor['school_id']]);
            if (!$lock->fetchColumn()) SchoolOperations::deny();
            $members=new SchoolMembership(new SchoolOperations($this->db,$actor));
            $members->archive((int)$id);
            if ($ownsTransaction) $this->db->commit();
            return ApiResponse::success(null,'Access paused for this school.');
        } catch (DomainException $e) {
            if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
            return ApiResponse::error($e->getMessage(),$e->getCode()?:403);
        } catch (Throwable $e) {
            if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    /**
     * Get user's accessible schools
     */
    public function getUserSchools($userCode) {
        $actor = RBACMiddleware::requireSchoolPermission('users.view');

        $userId = $this->identifierService->getUserIdByCode($userCode);
        if (!$userId) {
            return $this->apiResponse->error('User not found', 'NOT_FOUND');
        }

        try {
            $schools = array_values(array_filter($this->multiSchoolService->getUserSchools($userId),
                static fn($school) => (int)$school['id'] === (int)$actor['school_id']));
            return $this->apiResponse->success($schools);
        } catch (Exception $e) {
            return $this->apiResponse->error('Failed to get schools: ' . $e->getMessage());
        }
    }

    /**
     * Add user to school
     */
    public function addToSchool($userCode, $params) {
        RBACMiddleware::requireSchoolPermission('users.edit',true);
        return ApiResponse::error('Invite this person through Create user. They must accept the school membership.',403);
    }

    /**
     * Remove user from school
     */
    public function removeFromSchool($userCode, $schoolCode) {
        RBACMiddleware::requireSchoolPermission('users.edit',true);
        return ApiResponse::error('Use School access to pause this membership. Other school memberships remain separate.',403);
    }

    // The legacy endpoints mutate user_roles, which controls the sign-in type
    // for the primary school. Additional responsibilities belong to this school.
    public function assignRole($userCode, $params) {
        RBACMiddleware::requireSchoolPermission('users.edit',true);
        return ApiResponse::error('Use Organisation and access or School roles for additional responsibilities.',403);
    }

    public function removeRole($userCode, $roleId) {
        RBACMiddleware::requireSchoolPermission('users.edit',true);
        return ApiResponse::error('A school membership cannot remove a sign-in role. Review school access instead.',403);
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
                WHERE id = ? AND (school_id=? OR id=?) AND status='active'
            ");
            $stmt->execute([$userId,$actor['school_id'],$actor['user_id']]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if (!$user) {
                return $this->apiResponse->error('User not found', 404);
            }
            
            if ((int)$actor['user_id']!==(int)$userId) $user['avatar']=null;
            else $user['role']=$actor['role'];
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
        if ((int)$userId!==(int)$actor['user_id']) return ApiResponse::error('Update the school directory record instead of another person’s sign-in profile.',403);
        if (($actor['school_access_level']??'')==='view' || isset($actor['impersonated_by']) || isset($actor['impersonation']))
            return ApiResponse::error('Use your own writable account to change this profile.',403);
        if (isset($data['email'])) {
            $current=$this->db->prepare('SELECT email FROM users WHERE id=?');
            $current->execute([$userId]);
            if (!is_string($data['email']) || strcasecmp(trim($data['email']),(string)$current->fetchColumn())!==0)
                return ApiResponse::error('Use verified account settings to change your sign-in email.',403);
            unset($data['email']);
        }
        $fields=[];
        foreach(['first_name','last_name']as$key)if(array_key_exists($key,$data)&&(!is_string($data[$key])||trim($data[$key])===''||mb_strlen($data[$key])>100))$fields[$key]='Enter a valid name';
        if(array_key_exists('phone',$data)&&$data['phone']!==null&&$data['phone']!==''&&(!is_string($data['phone'])||!preg_match('/^\+?[0-9][0-9\s().-]{6,24}$/',$data['phone'])||mb_strlen($data['phone'])>50))$fields['phone']='Enter a valid phone number';
        foreach(['bio'=>5000,'title'=>150]as$key=>$limit)if(array_key_exists($key,$data)&&$data[$key]!==null&&(!is_string($data[$key])||mb_strlen($data[$key])>$limit))$fields[$key]='Value is too long';
        if($fields)return ApiResponse::error('Correct the highlighted fields',422,['fields'=>$fields]);
        $ownsTransaction=!$this->db->inTransaction();
        try {
            if($ownsTransaction)$this->db->beginTransaction();
            // Validate user exists
            $stmt = $this->db->prepare("SELECT id,avatar,first_name,last_name,phone,bio,title FROM users WHERE id = ? AND (school_id=? OR id=?) AND status='active' FOR UPDATE");
            $stmt->execute([$userId,$actor['school_id'],$actor['user_id']]);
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
            $changed=[];
            $allowedFields = ['first_name', 'last_name', 'phone', 'bio', 'title'];
            
            foreach ($allowedFields as $field) {
                if (array_key_exists($field,$data)) {
                    $value=$data[$field];
                    if(is_string($value))$value=trim($value);
                    if(in_array($field,['phone','bio','title'],true)&&$value==='')$value=null;
                    if ($value!==$user[$field]) $changed[]=$field;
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
            $updateValues[] = $userId;$updateValues[]=$actor['school_id'];$updateValues[]=$actor['user_id'];
            
            // Execute update
            $query = "UPDATE users SET " . implode(', ', $updateFields) . " WHERE id = ? AND (school_id=? OR id=?) AND status='active'";
            $stmt = $this->db->prepare($query);
            if ($changed) $stmt->execute($updateValues);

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
                WHERE id = ? AND (school_id=? OR id=?) AND status='active'
            ");
            $getStmt->execute([$userId,$actor['school_id'],$actor['user_id']]);
            $updatedUser = $getStmt->fetch(PDO::FETCH_ASSOC);
            
            $updatedUser['role']=$actor['role'];
            // Ensure avatar path is absolute URL
            if ($updatedUser['avatar'] && !filter_var($updatedUser['avatar'], FILTER_VALIDATE_URL)) {
                $updatedUser['avatar'] = $this->getAssetUrl($updatedUser['avatar']);
            }
            
            if ($changed) {
                (new DomainEventService($this->db))->append(
                    (int)$actor['school_id'],(int)$actor['user_id'],'user',(string)$userId,'user.profile_updated',
                    ['user_id'=>(string)$userId,'changed_fields'=>$changed],"user:{$userId}:profile-updated:".bin2hex(random_bytes(16))
                );
            }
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
