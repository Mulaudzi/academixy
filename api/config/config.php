<?php
/**
 * Application Configuration
 */

// JWT Configuration
define('JWT_SECRET', getenv('JWT_SECRET') ?: 'academixy_secret_key_change_in_production_2024');
define('JWT_EXPIRY', 86400); // 24 hours
define('JWT_REFRESH_EXPIRY', 604800); // 7 days

// Application Settings
define('APP_NAME', 'Academixy');
define('APP_URL', getenv('APP_URL') ?: 'https://academixy.com');
define('API_VERSION', 'v1');
define('APP_DOMAIN', 'academixy.com');

// Email Configuration
define('MAIL_FROM', 'noreply@academixy.com');
define('MAIL_FROM_NAME', 'Academixy');
define('SMTP_HOST', getenv('SMTP_HOST') ?: 'smtp.academixy.com');
define('SMTP_PORT', getenv('SMTP_PORT') ?: 587);
define('SMTP_USER', getenv('SMTP_USER') ?: '');
define('SMTP_PASS', getenv('SMTP_PASS') ?: '');

// SMS Configuration  
define('SMS_PROVIDER', getenv('SMS_PROVIDER') ?: 'clickatell'); // twilio, clickatell, africas_talking
define('SMS_API_KEY', getenv('SMS_API_KEY') ?: '');
define('SMS_FROM', getenv('SMS_FROM') ?: 'Academixy');

// File Upload Settings
define('UPLOAD_DIR', __DIR__ . '/../uploads/');
define('MAX_FILE_SIZE', 10 * 1024 * 1024); // 10MB
define('ALLOWED_FILE_TYPES', ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'jpg', 'jpeg', 'png', 'gif']);

// Pagination
define('DEFAULT_PAGE_SIZE', 20);
define('MAX_PAGE_SIZE', 100);

// Roles
define('ROLE_STUDENT', 'student');
define('ROLE_PARENT', 'parent');
define('ROLE_TEACHER', 'teacher');
define('ROLE_ADMIN', 'admin');
define('ROLE_MASTER', 'master');
define('ROLE_DEVELOPER', 'developer');

// Subscription Tiers
define('TIER_ESSENTIAL', 'essential');
define('TIER_PRESTIGE', 'prestige');
define('TIER_LEGACY', 'legacy');

// CORS Settings
define('ALLOWED_ORIGINS', [
    'http://localhost:5173',
    'http://localhost:3000',
    'https://academixy.com',
    'https://www.academixy.com',
    'https://app.academixy.com'
]);

// Error Reporting (disable in production)
error_reporting(E_ALL);
ini_set('display_errors', getenv('APP_ENV') === 'development' ? 1 : 0);

// Timezone
date_default_timezone_set('Africa/Johannesburg');
