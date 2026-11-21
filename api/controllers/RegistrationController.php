<?php
/**
 * Registration Controller - Enhanced for Multi-Tier Self-Service Registration
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/config.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';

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
            $required = [
                'email', 'password', 'first_name', 'last_name', 'phone',
                'subscription_tier', 'school_name', 'province',
                'principal_name', 'student_count',
            ];
            foreach ($required as $field) {
                if (empty($data[$field])) {
                    return $this->error("$field is required", 400);
                }
            }

            $tier = $data['subscription_tier'];
            if (!in_array($tier, ['essential', 'prestige', 'legacy'])) {
                return $this->error('Invalid subscription tier', 400);
            }

            // Email validation
            if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
                return $this->error('Invalid email format', 400);
            }

            // Password strength validation (minimum 10 chars)
            if (strlen($data['password']) < 10) {
                return $this->error('Password must be at least 10 characters', 400);
            }

            // Check if email exists
            $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
            $stmt->execute([$data['email']]);
            if ($stmt->fetch()) {
                return $this->error('Email already registered', 409);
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
                    school_group_id, name, code, registration_number,
                    province, city, address, phone, email, principal_name,
                    student_count, year_founded, website, subscription_tier,
                    is_headquarters, status, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW())
            ");
            $stmt->execute([
                $schoolGroupId,
                $data['school_name'],
                $schoolCode,
                !empty($data['school_registration']) ? $data['school_registration'] : null,
                $data['province'],
                $data['city'] ?? '',
                $data['address'] ?? '',
                $data['school_phone'] ?? $data['phone'],
                $data['school_email'] ?? $data['email'],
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
            $hashedPassword = password_hash($data['password'], PASSWORD_ARGON2ID);

            $stmt = $this->db->prepare("
                INSERT INTO users (
                    email, password, first_name, last_name, 
                    phone, school_id, status, registration_completed_at, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, 'active', NOW(), NOW())
            ");
            $stmt->execute([
                $data['email'],
                $hashedPassword,
                $data['first_name'],
                $data['last_name'],
                $data['phone'],
                $schoolId
            ]);
            $userId = $this->db->lastInsertId();

            error_log("Created user ID: $userId");

            // ========================================
            // 9. ASSIGN ADMIN ROLE & ACCESS
            // ========================================
            // Get admin role ID
            $stmt = $this->db->prepare("SELECT id FROM roles WHERE role_name = 'admin'");
            $stmt->execute();
            $roleResult = $stmt->fetch();
            $adminRoleId = $roleResult['id'] ?? 1;

            // Assign role
            $stmt = $this->db->prepare("
                INSERT INTO user_roles (user_id, role_id)
                VALUES (?, ?)
            ");
            $stmt->execute([$userId, $adminRoleId]);

            // Grant school access
            $stmt = $this->db->prepare("
                INSERT INTO user_school_access (
                    user_id, school_id, role_in_school, is_primary, access_level
                ) VALUES (?, ?, 'admin', TRUE, 'full')
            ");
            $stmt->execute([$userId, $schoolId]);

            error_log("Assigned admin role and school access to user $userId");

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
            // Commit transaction
            $this->db->commit();

            // Email is deliberately after commit: provider availability must not
            // decide whether a valid registration transaction is persisted.
            $this->sendWelcomeEmail($data['email'], $data['first_name'], $data['school_name'], $tier, $trialEndsAt);

            // ========================================
            // 13. RETURN SUCCESS RESPONSE
            // ========================================
            return ApiResponse::wrap([
                'user_id' => $userId,
                'school_id' => $schoolId,
                'school_group_id' => $schoolGroupId,
                'subscription_tier' => $tier,
                'trial_ends_at' => $trialEndsAt,
                'login_url' => 'https://academixy.com/login',
                'message' => "Welcome to Academixy! Your $tier plan is now active with a 30-day free trial."
            ], 'Registration successful. Trial period started.', 201);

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
     * Validate registration data format
     */
    private function validateRegistrationData($data, $tier) {
        $errors = [];

        // Common validations
        if (empty($data['email'])) $errors['email'] = 'Email is required';
        if (empty($data['password'])) $errors['password'] = 'Password is required';
        if (empty($data['first_name'])) $errors['first_name'] = 'First name is required';
        if (empty($data['last_name'])) $errors['last_name'] = 'Last name is required';
        if (empty($data['school_name'])) $errors['school_name'] = 'School name is required';

        // Tier-specific validations
        if ($tier === 'legacy') {
            if (empty($data['organization_name'])) $errors['organization_name'] = 'Organization name is required';
            if (empty($data['number_of_schools']) || intval($data['number_of_schools']) < 2) {
                $errors['number_of_schools'] = 'At least 2 schools expected for legacy tier';
            }
        }

        return $errors;
    }

    /**
     * Generate unique 13-character log code
     */
    private function generateLogCode() {
        $chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
        $code = substr(str_shuffle($chars), 0, 13);
        return $code;
    }

    /**
     * Send welcome email to new registrant
     */
    private function sendWelcomeEmail($email, $name, $schoolName, $tier, $trialEndsAt) {
        $subject = "Welcome to Academixy - Your Trial Has Started!";
        $message = "
            <h2>Welcome to Academixy, $name!</h2>
            <p>Your $tier plan is now active for <strong>$schoolName</strong>.</p>
            <p><strong>Trial Period:</strong> 30 days (ends " . date('F j, Y', strtotime($trialEndsAt)) . ")</p>
            <p><strong>Getting Started:</strong></p>
            <ul>
                <li>Log in at: https://academixy.com/login</li>
                <li>Set up your school classes and users</li>
                <li>Explore all features included in your plan</li>
                <li>No credit card required during trial</li>
            </ul>
            <p>If you need help, contact us at support@academixy.com</p>
        ";

        require_once __DIR__ . '/../config/email.php';
        EmailService::getInstance()->send($email, $subject, $message);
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
