<?php
/**
 * Registration Controller - Enhanced for Multi-Tier Self-Service Registration
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/config.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/RegistrationValidator.php';
require_once __DIR__ . '/../services/CentralIdentityService.php';
require_once __DIR__ . '/../services/DbeSchoolDirectory.php';
require_once __DIR__ . '/../services/OwnerSetupPlan.php';

class RegistrationController {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    /**
     * Register new school or school group with comprehensive data capture
     * Handles: Essential, Prestige (individual), and Legacy (multi-campus) tiers
     */
    public function register($data) {
        try {
            // ========================================
            // 1. VALIDATION
            // ========================================
            $centralIdentity = CentralIdentityService::pendingSignup($this->db);
            if (!$centralIdentity && getenv('APP_ENV') !== 'local') {
                return ApiResponse::error('Start registration with IEOSUIA Auth.', 403, [
                    'start_url' => '/api/auth/ieosuia/start?screen_hint=signup',
                ]);
            }
            if($centralIdentity){
                $data['email']=(string)$centralIdentity['email'];
                $parts=preg_split('/\s+/',trim((string)$centralIdentity['display_name']),2)?:[];
                if(trim((string)($data['first_name']??''))==='')$data['first_name']=(string)($parts[0]??'');
                if(trim((string)($data['last_name']??''))==='')$data['last_name']=(string)($parts[1]??'');
                unset($data['password']);
            }
            $data = RegistrationValidator::normalize($data);
            $directory = new DbeSchoolDirectory($this->db);
            $dbe = $documents = [];
            if (($data['subscription_tier'] ?? '')!=='legacy') {
                [$dbe,$documents] = $directory->registration($data);
            } elseif (isset($data['emis_number']) || isset($data['is_manual_override']) || $_FILES!==[]) {
                throw new DomainException('Use individual school registration to register an EMIS number.',422);
            }
            $errors = RegistrationValidator::validate($data, $centralIdentity!==null,
                ($dbe['validation_status']??null)==='masterlist_matched');
            if ($errors) return ApiResponse::error('Registration details are invalid', 422, ['fields' => $errors]);

            $tier = $data['subscription_tier'];
            $setupAreas = OwnerSetupPlan::selected($data['setup_areas'] ?? null);
            $registrationNumber = trim((string)($data['school_registration'] ?? '')," \t\n\r");

            // Check if email exists
            $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
            $stmt->execute([$data['email']]);
            if ($stmt->fetch()) {
                return $this->error('Email already registered', 409);
            }
            if ($registrationNumber !== '') {
                $stmt=$this->db->prepare('SELECT id FROM schools WHERE registration_number=?');$stmt->execute([$registrationNumber]);
                if($stmt->fetch())return ApiResponse::error('Registration details are invalid',409,['fields'=>['school_registration'=>'School registration number is already registered']]);
            }
            if($centralIdentity){
                $stmt=$this->db->prepare('SELECT id FROM users WHERE identity_issuer=? AND identity_subject=?');
                $stmt->execute([(string)$centralIdentity['issuer'],(string)$centralIdentity['subject_uuid']]);
                if($stmt->fetch())return $this->error('Central identity is already linked to an Academixy account',409);
            }

            // Start transaction
            $this->db->beginTransaction();

            // ========================================
            // 2. CREATE SCHOOL GROUP (for Legacy tier)
            // ========================================
            $schoolGroupId = null;

            if ($tier === 'legacy') {
                $groupCode = substr(bin2hex(random_bytes(7)),0,13);
                
                $stmt = $this->db->prepare("
                    INSERT INTO school_groups (
                        name, code, description, subscription_tier, 
                        province, city, address, status, created_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, 'active', NOW())
                ");
                $stmt->execute([
                    $data['organization_name'] ?? $data['school_name'],
                    $groupCode,
                    $data['description'] ?? 'Multi-campus organization',
                    'legacy',
                    $data['group_province'] ?? $data['province'],
                    $data['group_city'] ?? '',
                    $data['group_address'] ?? '',
                ]);
                $schoolGroupId = $this->db->lastInsertId();

                error_log("Created school group ID: $schoolGroupId");
            }

            // ========================================
            // 3. CREATE PRIMARY SCHOOL
            // ========================================
            $schoolCode = substr(bin2hex(random_bytes(7)),0,13);

            $stmt = $this->db->prepare("
                INSERT INTO schools (
                    school_group_id, name, school_type, code, registration_number,
                    province, city, address, postal_code, phone, email, principal_name,
                    student_count, year_founded, website, subscription_tier,
                    is_headquarters, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW())
            ");
            $stmt->execute([
                $schoolGroupId,
                $data['school_name'],
                $data['school_type'],
                $schoolCode,
                $registrationNumber !== '' ? $registrationNumber : null,
                $data['province'],
                $data['city'] ?? '',
                $data['address'] ?? '',
                $dbe['postal_code'] ?? null,
                $data['school_phone'] ?? $data['phone'],
                !empty($data['school_email']) ? $data['school_email'] : $data['email'],
                $data['principal_name'],
                $data['student_count'],
                !empty($data['year_founded']) ? (int)$data['year_founded'] : (int)date('Y'),
                !empty($data['website']) ? $data['website'] : null,
                $tier,
                (int)(bool)$schoolGroupId,  // is_headquarters if it's in a group
            ]);
            $schoolId = $this->db->lastInsertId();

            error_log("Created school ID: $schoolId for tier: $tier");

            // ========================================
            // 4. LINK SCHOOL TO GROUP (for Legacy)
            // ========================================
            if ($schoolGroupId) {
                $stmt = $this->db->prepare("
                    INSERT INTO school_group_members (school_group_id, school_id, is_headquarters)
                    VALUES (?, ?, TRUE)
                ");
                $stmt->execute([$schoolGroupId, $schoolId]);

                error_log("Linked school $schoolId to group $schoolGroupId");
            }

            // ========================================
            // 5. CREATE SUBSCRIPTION RECORD
            // ========================================
            $trialDays = 30;
            $trialEndsAt = date('Y-m-d', strtotime("+$trialDays days"));

            $stmt = $this->db->prepare("
                INSERT INTO subscriptions (
                    school_id, tier, status, trial_ends_at, 
                    subscription_starts_at, billing_email, created_at
                ) VALUES (?, ?, 'trial', ?, NOW(), ?, NOW())
            ");
            $stmt->execute([
                $schoolId,
                $tier,
                $trialEndsAt,
                $data['billing_email'] ?? $data['email']
            ]);

            error_log("Created subscription for school $schoolId, trial ends: $trialEndsAt");

            // ========================================
            // 6. CREATE REGISTRATION METADATA
            // ========================================
            $stmt = $this->db->prepare("
                INSERT INTO registration_metadata (
                    school_id, registration_source, completed_setup, created_at
                ) VALUES (?, 'web_registration', FALSE, NOW())
            ");
            $stmt->execute([$schoolId]);

            // ========================================
            // 7. CREATE TRIAL USAGE TRACKING
            // ========================================
            $stmt = $this->db->prepare("
                INSERT INTO trial_usage (school_id, created_at)
                VALUES (?, NOW())
            ");
            $stmt->execute([$schoolId]);

            // ========================================
            // 8. CREATE USER ACCOUNT
            // ========================================
            $hashedPassword = password_hash($centralIdentity ? bin2hex(random_bytes(48)) : $data['password'], PASSWORD_ARGON2ID);
            $accountStatus=$centralIdentity?'active':'pending';
            $verifiedAt=$centralIdentity?date('Y-m-d H:i:s'):null;

            $stmt = $this->db->prepare("
                INSERT INTO users (
                    email, password, first_name, last_name, 
                    phone, school_id, status, email_verified_at, identity_issuer, identity_subject,
                    registration_completed_at, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), NOW())
            ");
            $stmt->execute([
                $data['email'],
                $hashedPassword,
                $data['first_name'],
                $data['last_name'],
                $data['phone'],
                $schoolId,
                $accountStatus,
                $verifiedAt,
                $centralIdentity['issuer']??null,
                $centralIdentity['subject_uuid']??null,
            ]);
            $userId = $this->db->lastInsertId();

            $stmt = $this->db->prepare("INSERT INTO school_governance_setup
                (school_id,selected_areas,completed_areas,completed_by,completed_at)
                VALUES (?,?,?,NULL,NULL)");
            $stmt->execute([
                $schoolId,
                json_encode($setupAreas,JSON_THROW_ON_ERROR),
                json_encode([],JSON_THROW_ON_ERROR),
            ]);

            error_log("Created user ID: $userId");

            // ========================================
            // 9. ASSIGN SCHOOL ADMIN ROLE & ACCESS
            // ========================================
            // Get the school administrator role ID
            $stmt = $this->db->prepare("SELECT id FROM roles WHERE role_name = 'admin'");
            $stmt->execute();
            $roleResult = $stmt->fetch();
            if (!$roleResult) throw new RuntimeException('School administrator role is missing');

            // Assign role
            $stmt = $this->db->prepare("
                INSERT INTO user_roles (user_id, role_id)
                VALUES (?, ?)
            ");
            $stmt->execute([$userId, $roleResult['id']]);

            // Grant school access
            $stmt = $this->db->prepare("
                INSERT INTO user_school_access (
                    user_id, school_id, role_in_school, is_primary, access_level
                ) VALUES (?, ?, 'admin', TRUE, 'full')
            ");
            $stmt->execute([$userId, $schoolId]);

            if ($dbe) $directory->persist((int)$schoolId,(int)$userId,$dbe,$documents);
            error_log("Assigned administrator role and school access to user $userId");

            // ========================================
            // 10. FOR LEGACY: ADD GROUP ADMIN ROLE
            // ========================================
            if ($schoolGroupId) {
                $stmt = $this->db->prepare("
                    INSERT INTO school_group_users (
                        user_id, school_group_id, group_role,
                        can_manage_schools, can_manage_users
                    ) VALUES (?, ?, 'group_admin', TRUE, TRUE)
                ");
                $stmt->execute([$userId, $schoolGroupId]);

                error_log("Added user $userId as group_admin for group $schoolGroupId");
            }

            // ========================================
            // 11. CREATE AUDIT LOG
            // ========================================
            $logCode = $this->generateLogCode();
            $stmt = $this->db->prepare("
                INSERT INTO audit_logs (log_code, user_id, school_id, action, entity_type, description)
                VALUES (?, ?, ?, 'register', 'user', ?)
            ");
            $stmt->execute([
                $logCode,
                $userId,
                $schoolId,
                "User registered with $tier tier" . ($schoolGroupId ? " (Group ID: $schoolGroupId)" : "")
            ]);

            $this->db->prepare('UPDATE schools SET school_code=? WHERE id=?')->execute([substr(bin2hex(random_bytes(7)),0,13),$schoolId]);
            $this->db->prepare('UPDATE users SET user_code=? WHERE id=?')->execute([substr(bin2hex(random_bytes(7)),0,13),$userId]);
            // Generate the signed link before committing so an unexpected token
            // generation failure cannot leave a persisted but unacknowledged signup.
            $verificationToken = $centralIdentity ? null : AuthMiddleware::generateEmailVerificationToken($userId, $data['email']);
            if($centralIdentity)CentralIdentityService::consumeSignup($this->db,(int)$centralIdentity['id']);
            // Commit transaction
            $this->db->commit();
            if($centralIdentity)CentralIdentityService::clearSignupCookie();

            // Email is deliberately after commit: provider availability must not
            // decide whether a valid registration transaction is persisted.
            $verificationEmail = $centralIdentity
                ? ['status'=>'verified_by_central_identity']
                : $this->sendVerificationEmail($data['email'],$verificationToken,$data['first_name'],$data['school_name']);

            // ========================================
            // 13. RETURN SUCCESS RESPONSE
            // ========================================
            return ApiResponse::wrap([
                'user_id' => $userId,
                'school_id' => $schoolId,
                'school_group_id' => $schoolGroupId,
                'subscription_tier' => $tier,
                'school_type' => $data['school_type'],
                'dbe_validation_status' => $dbe['validation_status'] ?? null,
                'trial_ends_at' => $trialEndsAt,
                'verification_email' => $verificationEmail['status'],
                'login_url' => rtrim(APP_URL, '/') . '/login',
                'message' => $centralIdentity?'Continue with IEOSUIA Auth to enter your new school workspace.':'Check your inbox and verify your email address before signing in.'
            ], $centralIdentity?'Registration successful. Your verified IEOSUIA identity is linked.':'Registration successful. Email verification is required.', 201);

        } catch (DomainException $error) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            return ApiResponse::error($error->getMessage(),$error->getCode(),['fields'=>['emis_number'=>$error->getMessage()]]);
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) {
                $this->db->rollBack();
            }
            error_log("Registration error: " . $e->getMessage());
            $message = getenv('APP_ENV') === 'production'
                ? 'Registration failed. Please try again or contact support.'
                : 'Registration failed: ' . $e->getMessage();
            return $this->error($message, 500);
        }
    }

    /**
     * Generate unique 13-character log code
     */
    private function generateLogCode() {
        $chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        $code = substr(str_shuffle($chars), 0, 13);
        return $code;
    }

    /** Send the activation email after the registration transaction commits. */
    private function sendVerificationEmail($email, $token, $name, $schoolName): array {
        try {
            require_once __DIR__ . '/../config/email.php';
            if (!EmailService::isConfigured()) {
                return ['success' => false, 'status' => 'not_sent', 'reason' => 'provider_not_configured'];
            }
            $result = self::deliverVerificationEmail($email, $token, $name, $schoolName);
            $success = (bool)($result['success'] ?? false);
            $status = $success && !($result['delivered'] ?? true) ? 'captured' : ($success ? 'sent' : 'not_sent');
            return ['success' => $success, 'status' => $status, 'reason' => $success ? null : 'delivery_failed'];
        } catch (Throwable $error) {
            error_log('Verification email was not sent after registration commit: '.$error->getMessage());
            return ['success' => false, 'status' => 'not_sent', 'reason' => 'delivery_unavailable'];
        }
    }

    public static function deliverVerificationEmail($email, $token, $name, $schoolName): array {
        require_once __DIR__ . '/../config/email.php';
        $url = rtrim(APP_URL, '/') . '/verify-email?token=' . rawurlencode((string)$token);
        $message = TransactionalEmail::render('Account setup', 'Verify your email address', [
            'Hello ' . (string)$name . ',',
            'Verify this address to activate your administrator account for ' . (string)$schoolName . '.',
        ], 'Verify email address', $url, 'This link expires in 24 hours. If you did not create this account, ignore this email.');
        return EmailService::getInstance()->send($email, 'Verify your Academixy email address', $message);
    }

    /**
     * Helper response methods
     */
    private function error($message, $code) {
        return ApiResponse::error($message, $code);
    }

    private function success($data, $message) {
        return ApiResponse::wrap($data, $message, 200, true);
    }
}
