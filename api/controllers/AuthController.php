<?php
/**
 * Authentication Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/config.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';

require_once __DIR__.'/../services/PasswordPolicy.php';
require_once __DIR__ . '/RegistrationController.php';
class AuthController {
    private $db;

    private function normalizeEmail($value): string {
        return strtolower(trim((string)$value));
    }

    public function __construct() {
        $this->db = getDB();
    }

    public function login($data) {
        $email = $this->normalizeEmail($data['email'] ?? '');
        $password = $data['password'] ?? '';

        // Debug log for troubleshooting
        error_log("Login attempt for email: " . $email);

        if (empty($email) || empty($password)) {
            return $this->error('Email and password are required', 400);
        }

        // Find user - try multiple approaches for robustness
        try {
            $stmt = $this->db->prepare("
                SELECT u.*, r.role_name as role, s.name as school_name, s.school_type, s.logo AS school_logo, s.settings AS school_settings
                FROM users u
                LEFT JOIN user_roles ur ON u.id = ur.user_id
                LEFT JOIN roles r ON ur.role_id = r.id
                LEFT JOIN schools s ON u.school_id = s.id
                WHERE u.email = ?
                LIMIT 1
            ");
            $stmt->execute([$email]);
            $user = $stmt->fetch();
            
            error_log("User lookup result: " . ($user ? "found user ID " . $user['id'] : "not found"));
        } catch (Exception $e) {
            error_log("Database error during login: " . $e->getMessage());
            return $this->error('Database error during login', 500);
        }

        if (!$user) {
            error_log("Login failed: User not found for email: " . $email);
            return $this->error('Invalid credentials', 401);
        }

        // Password verification with detailed logging
        $passwordValid = password_verify($password, $user['password']);
        error_log("Password verify result: " . ($passwordValid ? "VALID" : "INVALID"));
        error_log("Stored hash algorithm: " . (strpos($user['password'], '$argon2id$') === 0 ? 'ARGON2ID' : (strpos($user['password'], '$2y$') === 0 ? 'BCRYPT' : 'UNKNOWN')));
        
        if (!$passwordValid) {
            // Log failed attempt
            $this->logAudit($user['id'], 'login_failed', 'Invalid password');
            error_log("Login failed: Invalid password for user: " . $email);
            return $this->error('Invalid credentials', 401);
        }

        if ($user['status'] === 'pending') {
            $this->logAudit($user['id'], 'login_blocked', 'Email verification required');
            return $this->error('Verify your email address before signing in', 403);
        }
        if ($user['status'] !== 'active') {
            return $this->error('Invalid credentials', 401);
        }

        if ($user['school_id'] && !AuthMiddleware::schoolAuthority((int)$user['id'],(int)$user['school_id'],false,true)) {
            return $this->error('School access denied. Use IEOSUIA sign-in to open another school.',403);
        }
        // Generate tokens
        $token = AuthMiddleware::generateToken(
            $user['id'],
            $user['email'],
            $user['role'],
            $user['school_id']
        );
        $refreshToken = AuthMiddleware::generateRefreshToken($user['id'],$user['school_id']);

        // Update last login
        $stmt = $this->db->prepare("UPDATE users SET last_login = NOW() WHERE id = ?");
        $stmt->execute([$user['id']]);

        // Log successful login
        $this->logAudit($user['id'], 'login_success', 'User logged in');

        $schoolSettings=json_decode($user['school_settings']?:'{}',true);$branding=$schoolSettings['branding']??[];$branding['logo']=$user['school_logo']??null;$capabilities=$schoolSettings['capabilities']??[];
        $response = [
            'token' => $token,
            'refresh_token' => $refreshToken,
            'user' => [
                'id' => $user['id'],
                'email' => $user['email'],
                'first_name' => $user['first_name'],
                'last_name' => $user['last_name'],
                'role' => $user['role'],
                'school_id' => $user['school_id'],
                'school_name' => $user['school_name'],
                'school_type' => $user['school_type'],
                'branding' => $branding,
                'capabilities' => $capabilities,
                'avatar' => $user['avatar']
            ]
        ];
        
        error_log("Login successful for user ID: " . $user['id']);
        
        return ApiResponse::wrap($response, 'Login successful');
    }

    public function register($data) {
        $data['email'] = $this->normalizeEmail($data['email'] ?? '');
        $required = ['email', 'password', 'first_name', 'last_name'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("$field is required", 400);
            }
        }

        // Validate email
        if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
            return $this->error('Invalid email format', 400);
        }

        // Check if email exists
        $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
        $stmt->execute([$data['email']]);
        if ($stmt->fetch()) {
            return $this->error('Email already registered', 409);
        }

        // Hash password
        $hashedPassword = password_hash($data['password'], PASSWORD_ARGON2ID);

        // Create user
        $stmt = $this->db->prepare("
            INSERT INTO users (email, password, first_name, last_name, phone, school_id, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, 'pending', NOW())
        ");
        $stmt->execute([
            $data['email'],
            $hashedPassword,
            $data['first_name'],
            $data['last_name'],
            $data['phone'] ?? null,
            $data['school_id'] ?? null
        ]);

        $userId = $this->db->lastInsertId();

        // Assign default role (student or parent based on context)
        $defaultRole = $data['role'] ?? ROLE_STUDENT;
        $this->assignRole($userId, $defaultRole);

        return ApiResponse::wrap(['user_id' => $userId], 'Registration successful. Awaiting approval.', 201);
    }

    public function verifyEmail($data) {
        $payload = AuthMiddleware::verifyEmailVerificationToken($data['token'] ?? '');
        if (!$payload) return $this->error('Verification link is invalid or has expired', 400);

        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare('SELECT id,email,status,email_verified_at FROM users WHERE id=? FOR UPDATE');
            $stmt->execute([(int)$payload['user_id']]);
            $user = $stmt->fetch(PDO::FETCH_ASSOC);
            if (!$user || !hash_equals(strtolower((string)$user['email']), strtolower((string)$payload['email']))) {
                $this->db->rollBack();
                return $this->error('Verification link is invalid or has expired', 400);
            }
            if ($user['status'] === 'inactive') {
                $this->db->rollBack();
                return $this->error('This account is inactive', 403);
            }
            if ($user['status'] === 'active' && $user['email_verified_at']) {
                $this->db->commit();
                return ApiResponse::success(null, 'Email address is already verified');
            }
            $stmt = $this->db->prepare("UPDATE users SET status='active',email_verified_at=NOW(),session_version=session_version+1 WHERE id=?");
            $stmt->execute([$user['id']]);
            $this->db->commit();
            $this->logAudit($user['id'], 'email_verified', 'Email address verified');
            return ApiResponse::success(null, 'Email verified. You can now sign in.');
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            error_log('Email verification failed: ' . $error->getMessage());
            return $this->error('Email verification could not be completed', 500);
        }
    }

    public function resendEmailVerification($data) {
        $email = $this->normalizeEmail($data['email'] ?? '');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) return $this->error('Valid email is required', 422);
        $stmt = $this->db->prepare("SELECT u.id,u.email,u.first_name,s.name AS school_name
            FROM users u
            JOIN user_roles ur ON ur.user_id=u.id
            JOIN roles r ON r.id=ur.role_id AND r.role_name='admin'
            JOIN registration_metadata rm ON rm.school_id=u.school_id AND rm.registration_source='web_registration'
            LEFT JOIN schools s ON s.id=u.school_id
            WHERE u.email=? AND u.status='pending' AND u.email_verified_at IS NULL
              AND u.registration_completed_at IS NOT NULL
            LIMIT 1");
        $stmt->execute([$email]);
        $user = $stmt->fetch(PDO::FETCH_ASSOC);
        if ($user) {
            try {
                require_once __DIR__ . '/../config/email.php';
                if (EmailService::isConfigured()) {
                    $token = AuthMiddleware::generateEmailVerificationToken($user['id'], $user['email']);
                    RegistrationController::deliverVerificationEmail($user['email'], $token, $user['first_name'] ?: 'there', $user['school_name'] ?: 'your school');
                }
            } catch (Throwable $error) {
                error_log('Verification email resend failed: ' . $error->getMessage());
            }
        }
        return ApiResponse::success(null, 'If the account is awaiting verification, a new email has been sent.');
    }

    public function refreshToken($data) {
        $token=$data['refresh_token']??'';$payload=AuthMiddleware::verifyToken($token);
        if(!$payload||($payload['type']??'')!=='refresh')return $this->error('Invalid refresh token',401);
        $this->db->beginTransaction();try{
            $q=$this->db->prepare('SELECT id FROM refresh_tokens WHERE token=? AND user_id=? AND expires_at>NOW() FOR UPDATE');$q->execute([hash('sha256',$token),$payload['user_id']]);if(!$q->fetch())return $this->error('Refresh token was revoked or already rotated',401);
            $q=$this->db->prepare("SELECT u.*,r.role_name AS role FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id WHERE u.id=? AND u.status='active' LIMIT 1");$q->execute([$payload['user_id']]);$user=$q->fetch();
            if(!$user||(int)$user['session_version']!==(int)($payload['session_version']??0))return $this->error('Session was invalidated',401);
            $school=$payload['school_id']??$user['school_id'];
            if (AuthMiddleware::schoolGeneration((int)$user['id'],(int)$school)!==(int)($payload['school_generation']??0))
                return $this->error('School access changed. Sign in again.',401);
            $authority=AuthMiddleware::schoolAuthority((int)$user['id'],(int)$school);
            if(!$authority)return $this->error('School access denied',403);
            $this->db->prepare('DELETE FROM refresh_tokens WHERE token=?')->execute([hash('sha256',$token)]);
            $access=AuthMiddleware::generateToken($user['id'],$user['email'],$authority['role'],$school);$refresh=AuthMiddleware::generateRefreshToken($user['id'],$school);$this->db->commit();return ApiResponse::success(['token'=>$access,'refresh_token'=>$refresh]);
        }finally{if($this->db->inTransaction())$this->db->rollBack();}
    }

    public function logout($data=[]) {
        $user=AuthMiddleware::authenticate();$headers=getallheaders();$token=preg_replace('/^Bearer\s+/i','',$headers['Authorization']??$headers['authorization']??'');$payload=AuthMiddleware::verifyToken($token);
        $this->db->prepare('INSERT IGNORE INTO revoked_access_tokens(token_hash,expires_at) VALUES(?,FROM_UNIXTIME(?))')->execute([hash('sha256',$token),$payload['exp']]);
        if(!empty($data['refresh_token']))$this->db->prepare('DELETE FROM refresh_tokens WHERE user_id=? AND token=?')->execute([$user['user_id'],hash('sha256',$data['refresh_token'])]);
        else $this->db->prepare('DELETE FROM refresh_tokens WHERE user_id=?')->execute([$user['user_id']]);
        $this->logAudit($user['user_id'],'logout','User logged out');return $this->success(null,'Logged out successfully');
    }

    public function me() {
        require_once __DIR__.'/../services/ProviderDisableGuard.php';
        $payload = AuthMiddleware::authenticate();

        $stmt = $this->db->prepare("
            SELECT u.id, u.email, u.first_name, u.last_name, u.phone, u.avatar,
                   u.school_id, s.name as school_name, s.school_type, s.logo AS school_logo, s.settings AS school_settings, r.role_name as role
            FROM users u
            LEFT JOIN user_roles ur ON u.id = ur.user_id
            LEFT JOIN roles r ON ur.role_id = r.id
            LEFT JOIN schools s ON u.school_id = s.id
            WHERE u.id = ?
        ");
        $stmt->execute([$payload['user_id']]);
        $user = $stmt->fetch();

        if (!$user) {
            return $this->error('User not found', 404);
        }

$user['school_id']=$payload['school_id'];
        $q=$this->db->prepare('SELECT name,school_type,logo,settings FROM schools WHERE id=?');$q->execute([$payload['school_id']]);$school=$q->fetch(PDO::FETCH_ASSOC);$user['school_name']=$school['name']??null;$user['school_type']=$school['school_type']??null;$settings=json_decode($school['settings']??'{}',true);$user['branding']=$settings['branding']??[];$user['branding']['logo']=$school['logo']??null;$user['capabilities']=$settings['capabilities']??[];unset($user['school_settings'],$user['school_logo']);
        $user['role']=$payload['role'];
        $user['school_access_level']=$payload['school_access_level'];
        $user['owner_school_workspace_active']=isset($payload['owner_school_workspace']);
        $user['school_governance_owner']=!isset($payload['school_role_test']) && !isset($payload['impersonated_by'])
            && !isset($payload['impersonation']) && ($payload['role']!=='owner' || !AuthMiddleware::ownerWorkspaceRequired())
            && AuthMiddleware::governanceActor($payload)['role']==='owner';
        $user['platform_owner_workspace']=$payload['role']==='owner' && AuthMiddleware::ownerWorkspaceRequired();
        if ($payload['role']==='owner' && !isset($payload['school_role_test'])) {
            $user['open_admin_schools'] = array_values(array_filter(
                $this->schoolsForActor($payload), static fn(array $school): bool => $school['can_open_as_admin']));
        }
        // A campus may offer the switch only for its own verified test-school owner.
        // Entering a preview still requires the original owner bearer.
        $sameSource = !$user['owner_school_workspace_active']
            || (int)$payload['owner_school_workspace']['source_school'] === (int)$payload['school_id'];
        $user['school_test_roles'] = $sameSource ? SchoolRoleTest::roles($payload) : [];
        $user['school_test_role_active'] = isset($payload['school_role_test']);
        $user['school_test_workspace_enabled'] = $user['school_test_roles'] !== [] && SchoolRoleTest::workspaceEnabled();
        $user['school_test_workspace_active'] = SchoolRoleTest::workspaceMode($payload);
        if ($user['school_test_roles'] !== []) {
            if ($user['school_test_role_active']) {
                $original = AuthMiddleware::schoolAuthority(
                    (int)$payload['school_role_test']['owner'], (int)$payload['school_id']
                );
                $user['school_test_source_role'] = $original['role'] ?? null;
            } else {
                $user['school_test_source_role'] = $payload['role'];
            }
        }
        $user['finance_pilot']=!$user['school_test_role_active'] && ProviderDisableGuard::pilotFinanceAvailable($payload);
        require_once __DIR__.'/../services/WorkspaceNavigation.php';
        header('Cache-Control: no-store');
        try {
            $user['navigation'] = WorkspaceNavigation::forSession($this->db, $payload, $user);
        } catch (Throwable $error) {
            error_log('Workspace navigation unavailable ('.get_class($error).')');
            $user['navigation'] = null;
        }
        return ApiResponse::success($user, 'User profile retrieved');
    }

    public function startSchoolTestRole(array $data): array
    {
        $actor = AuthMiddleware::authenticate();
        $headers = getallheaders();
        $bearer = preg_replace('/^Bearer\s+/i', '', $headers['Authorization'] ?? $headers['authorization'] ?? '');
        $role = $data['role'] ?? null;
        if (isset($actor['owner_school_workspace']) || (isset($data['school_id']) && (int)$data['school_id'] !== (int)$actor['school_id'])) {
            return ApiResponse::error('Return to the original test school first.',403);
        }
        $token = is_string($role) ? SchoolRoleTest::start($actor, $role, $bearer) : null;
        if (!$token) return ApiResponse::error('This school test role is unavailable.', 403);
        header('Cache-Control: no-store');
        $this->logAudit($actor['user_id'], 'school_test_role', 'Entered school test role '.$role);
        return ApiResponse::success(['token'=>$token]);
    }

    public function schools(): array
    {
        return ApiResponse::success($this->schoolsForActor(AuthMiddleware::authenticate()));
    }

    private function schoolsForActor(array $user): array
    {
        $q=$this->db->prepare("SELECT s.id,s.name,s.school_type FROM schools s WHERE s.status='active' AND (s.id IN (SELECT school_id FROM users WHERE id=?) OR s.id IN (SELECT school_id FROM user_school_access WHERE user_id=? AND (access_expires_at IS NULL OR access_expires_at>NOW()))) ORDER BY s.name,s.id");
        $q->execute([$user['user_id'],$user['user_id']]);
        $schools=[];
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $school) {
            $id=(int)$school['id'];
            if ((isset($user['school_role_test']) || isset($user['owner_school_workspace'])) && $id!==(int)$user['school_id']) continue;
            $authority = AuthMiddleware::schoolAuthority((int)$user['user_id'],$id,false,true);
            if (!$authority) continue;
            $school['id']=$id;
            $school['can_open_as_admin'] = $user['role']==='owner' && AuthMiddleware::canOpenOwnerSchool($authority);
            $schools[]=$school;
        }
        return $schools;
    }
    public function defaultSchool(bool $save = false): array
    {
        $actor = AuthMiddleware::authenticate();
        $userId = (int)$actor['user_id'];
        if (!$save) {
            $default = AuthMiddleware::defaultSchool($userId);
            return ApiResponse::success(['school_id'=>$default && AuthMiddleware::schoolAuthority($userId, $default) ? $default : null]);
        }
        $school = (int)$actor['school_id'];
        if (!AuthMiddleware::schoolAuthority($userId, $school)) return ApiResponse::error('School access denied', 403);
        $this->db->prepare('INSERT INTO user_default_schools (user_id, school_id) VALUES (?,?) ON DUPLICATE KEY UPDATE school_id=VALUES(school_id)')
            ->execute([$userId, $school]);
        return ApiResponse::success(['school_id'=>$school]);
    }

    public function openOwnerSchool(array $data): array
    {
        $actor = AuthMiddleware::authenticate();
        if ($actor['role']!=='owner' || isset($actor['school_role_test']) || isset($actor['owner_school_workspace'])
            || isset($actor['impersonated_by']) || isset($actor['impersonation'])) {
            return ApiResponse::error('Use your platform Owner session to open a school',403);
        }
        if (isset($data['expected_owner']) && (int)$data['expected_owner'] !== (int)$actor['user_id']) {
            return ApiResponse::error('Your account changed. Sign in again.',403);
        }
        $school = filter_var($data['school_id'] ?? null, FILTER_VALIDATE_INT, ['options'=>['min_range'=>1]]);
        if (!$school) return ApiResponse::error('Choose a valid school',422);
        if (!AuthMiddleware::canOpenOwnerSchool(AuthMiddleware::schoolAuthority((int)$actor['user_id'],$school,false,true))) {
            return ApiResponse::error('Administrator access is required for this school',403);
        }
        $headers = getallheaders();
        $source = preg_replace('/^Bearer\s+/i', '', $headers['Authorization'] ?? $headers['authorization'] ?? '');
        $expires = min((int)$actor['exp'], time()+1800);
        $this->db->prepare("INSERT INTO audit_logs (school_id,user_id,action_type,action,entity_type,entity_id)
            VALUES (?,?,'owner_school_opened','owner_school_opened','school',?)")
            ->execute([$school,$actor['user_id'],$school]);
        $token = AuthMiddleware::generateToken($actor['user_id'],$actor['email'],'admin',$school,$actor['central_login'] ?? null,null,[
            'source_school'=>(int)$actor['school_id'],'source_hash'=>hash('sha256',$source),'expiry'=>$expires,
        ]);
        header('Cache-Control: no-store');
        return ApiResponse::success(['token'=>$token,'school_id'=>$school]);
    }

    public function closeOwnerSchool(): array
    {
        $actor = AuthMiddleware::authenticate();
        if (!isset($actor['owner_school_workspace'])) return ApiResponse::error('No Owner school session is active',403);
        $headers = getallheaders();
        $token = preg_replace('/^Bearer\s+/i', '', $headers['Authorization'] ?? $headers['authorization'] ?? '');
        $this->db->prepare('INSERT IGNORE INTO revoked_access_tokens(token_hash,expires_at) VALUES (?,FROM_UNIXTIME(?))')
            ->execute([hash('sha256',$token),$actor['exp']]);
        return ApiResponse::success(null,'Returned to platform');
    }

    public function switchSchool($data) {
        $user=AuthMiddleware::authenticate();
        if ($user['role']==='owner' && AuthMiddleware::ownerWorkspaceRequired()) {
            return ApiResponse::error('Use Open a school from the platform workspace',403);
        }
        if (isset($user['school_role_test']) || isset($user['owner_school_workspace']) || isset($user['impersonated_by']) || isset($user['impersonation'])) {
            return $this->error('Switch schools from your own session',403);
        }
        $id=filter_var($data['school_id']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if (!$id) return $this->error('Choose a valid school',422);
        $authority=AuthMiddleware::schoolAuthority((int)$user['user_id'],$id);
        if(!$authority)return $this->error('School access denied',403);
        $central = $user['central_login'] ?? null;
        return ApiResponse::success(['token'=>AuthMiddleware::generateToken($user['user_id'],$user['email'],$authority['role'],$id,$central),'refresh_token'=>AuthMiddleware::generateRefreshToken($user['user_id'],$id),'school_id'=>$id]);
    }
    public function profileEntity($params) {
        $user=AuthMiddleware::authenticate();$type=$params['type']??'';$tables=['student'=>'students','teacher'=>'teachers','parent'=>'parents','staff'=>'staff','driver'=>'drivers'];
        if(!isset($tables[$type]))return $this->error('Invalid profile type',422);
        $q=$this->db->prepare("SELECT id FROM `{$tables[$type]}` WHERE user_id=? AND school_id=?");$q->execute([$user['user_id'],$user['school_id']]);$id=$q->fetchColumn();return $id?ApiResponse::success(['id'=>(int)$id,'path'=>'/dashboard/'.$tables[$type].'/'.$id]):$this->error('No linked '.$type.' profile exists',404);
    }
    public function changePassword($data) {
        $payload = AuthMiddleware::authenticate();

        $currentPassword = $data['current_password'] ?? '';
        $newPassword = $data['new_password'] ?? '';

        if (empty($currentPassword) || empty($newPassword)) {
            return $this->error('Current and new passwords are required', 400);
        }

        if (!PasswordPolicy::valid($this->db,(int)$payload['school_id'],$newPassword)) {
            return $this->error('New password does not meet the school minimum length', 400);
        }

        // Verify current password
        $stmt = $this->db->prepare("SELECT password FROM users WHERE id = ?");
        $stmt->execute([$payload['user_id']]);
        $user = $stmt->fetch();

        if (!password_verify($currentPassword, $user['password'])) {
            return $this->error('Current password is incorrect', 401);
        }

        // Update password
        $hashedPassword = password_hash($newPassword, PASSWORD_ARGON2ID);
        $stmt = $this->db->prepare("UPDATE users SET password = ?, session_version=session_version+1, updated_at = NOW() WHERE id = ?");
        $stmt->execute([$hashedPassword, $payload['user_id']]);

        $this->logAudit($payload['user_id'], 'password_change', 'Password changed');

        return $this->success(null, 'Password changed successfully');
    }

    public function impersonate($data) {
        $payload = AuthMiddleware::authenticate();

        // Only developers can impersonate
        if ($payload['role'] !== ROLE_DEVELOPER) {
            return $this->error('Only developers can impersonate users', 403);
        }

        $targetUserId = $data['user_id'] ?? '';
        if (empty($targetUserId)) {
            return $this->error('Target user ID is required', 400);
        }

        // Get target user
        $stmt = $this->db->prepare("
            SELECT u.*, r.role_name as role
            FROM users u
            LEFT JOIN user_roles ur ON u.id = ur.user_id
            LEFT JOIN roles r ON ur.role_id = r.id
            WHERE u.id = ? AND u.school_id = ?
            LIMIT 1
        ");
        $stmt->execute([$targetUserId,$payload['school_id']]);
        $targetUser = $stmt->fetch();

        if (!$targetUser) {
            return $this->error('Target user not found', 404);
        }

        // Generate token for target user
        $token = AuthMiddleware::generateToken(
            $targetUser['id'],
            $targetUser['email'],
            $targetUser['role'],
            $targetUser['school_id']
        );

        $this->logAudit($payload['user_id'], 'impersonate', "Impersonated user {$targetUser['email']}");

        return ApiResponse::wrap(['token' => $token,
            'user' => [
                'id' => $targetUser['id'],
                'email' => $targetUser['email'],
                'first_name' => $targetUser['first_name'],
                'last_name' => $targetUser['last_name'],
                'role' => $targetUser['role'],
                'school_id' => $targetUser['school_id']
            ]
        ], 'Impersonation successful');
    }

    /**
     * Request password reset
     */
    public function forgotPassword($data) {
        $email = $this->normalizeEmail($data['email'] ?? '');

        if (empty($email) || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return $this->error('Valid email is required', 400);
        }

        // Find user
        $stmt = $this->db->prepare("SELECT id, first_name, email FROM users WHERE email = ? AND status = 'active'");
        $stmt->execute([$email]);
        $user = $stmt->fetch();

        // Always return success to prevent email enumeration
        if (!$user) {
            return $this->success(null, 'If an account exists with that email, a reset link has been sent.');
        }

        $resetId = null;
        $delivery = 'not_sent';
        try {
            require_once __DIR__ . '/../config/email.php';
            if (!EmailService::isConfigured()) {
                throw new RuntimeException('Email provider is not configured');
            }

            $token = bin2hex(random_bytes(32));
            $expiry = date('Y-m-d H:i:s', strtotime('+1 hour'));
            $this->db->beginTransaction();
            $stmt = $this->db->prepare("UPDATE password_resets SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL");
            $stmt->execute([$user['id']]);
            $stmt = $this->db->prepare("
                INSERT INTO password_resets (user_id, token, expires_at, created_at)
                VALUES (?, ?, ?, NOW())
            ");
            $stmt->execute([$user['id'], $token, $expiry]);
            $resetId = (int)$this->db->lastInsertId();
            $this->db->commit();

            $result = EmailService::getInstance()->sendPasswordReset($user['email'], $token, $user['first_name']);
            $sent = (bool)($result['success'] ?? false);
            $delivery = $sent && !($result['delivered'] ?? true) ? 'captured' : ($sent ? 'sent' : 'not_sent');
            if (!$sent) {
                $this->retirePasswordResetToken($resetId);
            }
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            if ($resetId !== null) {
                $this->retirePasswordResetToken($resetId);
            }
            error_log('Password reset delivery was unavailable: ' . get_class($error));
        }

        $this->logAudit($user['id'], 'password_reset_request', "Password reset requested; delivery={$delivery}");

        return $this->success(null, 'If an account exists with that email, a reset link has been sent.');
    }

    private function retirePasswordResetToken(int $resetId): void {
        try {
            $stmt = $this->db->prepare('UPDATE password_resets SET used_at = NOW() WHERE id = ? AND used_at IS NULL');
            $stmt->execute([$resetId]);
        } catch (Throwable $error) {
            error_log('Unable to retire an undelivered password reset token: ' . get_class($error));
        }
    }

    /**
     * Verify reset token
     */
    public function verifyResetToken($data) {
        $token = $data['token'] ?? '';

        if (empty($token)) {
            return $this->error('Token is required', 400);
        }

        $stmt = $this->db->prepare("
            SELECT pr.*, u.email, u.first_name
            FROM password_resets pr
            JOIN users u ON pr.user_id = u.id
            WHERE pr.token = ? AND pr.used_at IS NULL AND pr.expires_at > NOW()
        ");
        $stmt->execute([$token]);
        $reset = $stmt->fetch();

        if (!$reset) {
            return $this->error('Invalid or expired reset token', 400);
        }

        return ApiResponse::wrap(['valid' => true,
            'email' => $reset['email']
        ], 'Token is valid');
    }

    /**
     * Reset password with token
     */
    public function resetPassword($data) {
        $token = $data['token'] ?? '';
        $newPassword = $data['password'] ?? '';

        if (empty($token) || empty($newPassword)) {
            return $this->error('Token and new password are required', 400);
        }

        if (strlen($newPassword) < PasswordPolicy::MINIMUM) {
            return $this->error('Password must be at least 8 characters', 400);
        }

        // Find valid reset token
        $stmt = $this->db->prepare("
            SELECT pr.*, u.email, u.school_id
            FROM password_resets pr
            JOIN users u ON pr.user_id = u.id
            WHERE pr.token = ? AND pr.used_at IS NULL AND pr.expires_at > NOW()
        ");
        $stmt->execute([$token]);
        $reset = $stmt->fetch();

        if (!$reset) {
            return $this->error('Invalid or expired reset token', 400);
        }

        if(!PasswordPolicy::valid($this->db,(int)$reset['school_id'],$newPassword))return $this->error('Password does not meet the school minimum length',422);
        // Update password
        $hashedPassword = password_hash($newPassword, PASSWORD_ARGON2ID);
        $stmt = $this->db->prepare("UPDATE users SET password = ?, session_version=session_version+1, updated_at = NOW() WHERE id = ?");
        $stmt->execute([$hashedPassword, $reset['user_id']]);

        // Mark token as used
        $stmt = $this->db->prepare("UPDATE password_resets SET used_at = NOW() WHERE id = ?");
        $stmt->execute([$reset['id']]);

        $this->logAudit($reset['user_id'], 'password_reset_complete', 'Password reset via email token');

        return $this->success(null, 'Password has been reset successfully. You can now log in.');
    }

    private function assignRole($userId, $roleName) {
        $stmt = $this->db->prepare("SELECT id FROM roles WHERE role_name = ?");
        $stmt->execute([$roleName]);
        $role = $stmt->fetch();

        if ($role) {
            $stmt = $this->db->prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)");
            $stmt->execute([$userId, $role['id']]);
        }
    }

    private function logAudit($userId, $action, $details) {
        try {
            // Generate unique identifier (13 characters: alphanumeric)
            $logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
            
            // Check if audit_logs table exists
            $checkTable = $this->db->query("SHOW TABLES LIKE 'audit_logs'");
            if ($checkTable && $checkTable->rowCount() > 0) {
                $stmt = $this->db->prepare("
                    INSERT INTO audit_logs (log_code, user_id, action_type, old_values, ip_address, user_agent, status, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, 'success', NOW())
                ");
                $stmt->execute([
                    $logCode,
                    $userId,
                    $action,
                    json_encode(['details' => $details]),
                    $_SERVER['REMOTE_ADDR'] ?? 'unknown',
                    $_SERVER['HTTP_USER_AGENT'] ?? 'unknown'
                ]);
            }
        } catch (Exception $e) {
            // Log audit logging failures silently to not break the main flow
            error_log("Audit logging failed: " . $e->getMessage());
        }
    }

    private function success($data, $message = 'Success', $code = 200) {
        http_response_code($code);
        return [
            'success' => true,
            'data' => $data,
            'message' => $message
        ];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return [
            'success' => false,
            'data' => null,
            'message' => $message
        ];
    }
}
