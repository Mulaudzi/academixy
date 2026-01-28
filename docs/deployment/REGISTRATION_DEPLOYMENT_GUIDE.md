# Registration System Deployment Guide

## Quick Start

### 1. Database Migration

Run the migration script to set up all new tables and columns:

```bash
# Option A: Using MySQL command line
mysql -u [username] -p [database_name] < api/database/migration_registration_schema.sql

# Option B: Using phpMyAdmin
# 1. Go to phpMyAdmin
# 2. Select your database
# 3. Click "SQL" tab
# 4. Copy-paste contents of migration_registration_schema.sql
# 5. Execute
```

### 2. Verify Migration

After running migration, verify the new tables exist:

```sql
-- Check new tables
SHOW TABLES LIKE 'subscriptions';
SHOW TABLES LIKE 'registration_metadata';
SHOW TABLES LIKE 'trial_usage';
SHOW TABLES LIKE 'payment_records';
SHOW TABLES LIKE 'audit_logs';

-- Check new schools columns
DESCRIBE schools;
-- Should show: province, city, registration_number, principal_name, student_count, year_founded, website, school_group_id, is_headquarters

-- Check new school_groups columns
DESCRIBE school_groups;
-- Should show: address, city, province added
```

### 3. Test Registration Flow

**Frontend Testing**:
1. Navigate to http://localhost:5173 (or your dev URL)
2. Click "Sign Up" button in header
3. Choose "Single School" registration
4. Fill in all fields and submit
5. Verify redirect to login page

**Backend Testing** (using cURL or Postman):

```bash
# Test Individual Registration
curl -X POST http://localhost:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "subscription_tier": "prestige",
    "email": "test@school.com",
    "password": "TestPass123",
    "first_name": "John",
    "last_name": "Doe",
    "phone": "+27 21 555 0100",
    "school_name": "Test Academy",
    "province": "Western Cape",
    "city": "Cape Town",
    "address": "123 Test Road",
    "school_phone": "+27 21 555 0100",
    "principal_name": "Dr. Test",
    "student_count": "101-300"
  }'

# Test Multi-Campus Registration
curl -X POST http://localhost:8000/api/auth/register \
  -H "Content-Type: application/json" \
  -d '{
    "subscription_tier": "legacy",
    "email": "group@schools.com",
    "password": "TestPass123",
    "first_name": "Jane",
    "last_name": "Smith",
    "phone": "+27 11 555 0200",
    "organization_name": "Test Education Group",
    "number_of_schools": 3,
    "school_name": "Test Main Campus",
    "province": "Gauteng",
    "city": "Johannesburg",
    "principal_name": "Mr. Principal"
  }'
```

**Expected Response**:
```json
{
  "success": true,
  "data": {
    "user_id": 1,
    "school_id": 1,
    "school_group_id": null,
    "subscription_tier": "prestige",
    "trial_ends_at": "2026-02-18",
    "login_url": "https://academixy.com/login"
  },
  "message": "Registration successful. Trial period started.",
  "code": 201
}
```

### 4. Verify Database Records

After registering, check database:

```sql
-- View created school
SELECT id, name, subscription_tier, province, city, principal_name, is_headquarters
FROM schools 
ORDER BY id DESC LIMIT 1;

-- View created subscription
SELECT school_id, tier, status, trial_ends_at, subscription_starts_at
FROM subscriptions
ORDER BY id DESC LIMIT 1;

-- View created user
SELECT id, email, first_name, last_name, school_id, status
FROM users
WHERE email LIKE 'test@%' OR email LIKE 'group@%'
ORDER BY id DESC LIMIT 1;

-- View user access grant
SELECT user_id, school_id, role_in_school, is_primary, access_level
FROM user_school_access
ORDER BY id DESC LIMIT 1;

-- View audit log
SELECT log_code, user_id, school_id, action, description, created_at
FROM audit_logs
WHERE action = 'register'
ORDER BY id DESC LIMIT 1;
```

### 5. Troubleshooting

**Problem**: Migration fails with "Access Denied"
- **Solution**: Ensure database user has CREATE/ALTER table permissions

**Problem**: Registration endpoint returns 500 error
- **Solution**: Check PHP error logs at `/api/logs/` or enable error display
- Verify RegistrationController.php is in `/api/controllers/`
- Verify all required includes are present

**Problem**: "school_group_id doesn't exist" error
- **Solution**: Migration didn't run completely. Run migration again or manually add columns:
```sql
ALTER TABLE schools ADD COLUMN school_group_id INT;
ALTER TABLE schools ADD COLUMN is_headquarters BOOLEAN DEFAULT FALSE;
ALTER TABLE schools ADD FOREIGN KEY (school_group_id) REFERENCES school_groups(id) ON DELETE SET NULL;
```

**Problem**: Users can't log in after registration
- **Solution**: 
  - Verify status is 'active' in users table
  - Verify user has a role in user_roles table
  - Verify user has school access in user_school_access table
  - Check password_verify working: `echo password_verify('TestPass123', password_hash('TestPass123', PASSWORD_ARGON2ID));`

### 6. Email Configuration (Optional)

For production email sending:

**Update RegistrationController.php** in `sendWelcomeEmail()` method:

```php
// Replace simple mail() with proper mailer
use PHPMailer\PHPMailer\PHPMailer;

$mail = new PHPMailer(true);
$mail->isSMTP();
$mail->Host = $_ENV['MAIL_HOST'];
$mail->SMTPAuth = true;
$mail->Username = $_ENV['MAIL_USER'];
$mail->Password = $_ENV['MAIL_PASS'];
$mail->SMTPSecure = 'tls';
$mail->Port = 587;
$mail->setFrom('noreply@academixy.com');
$mail->addAddress($email);
$mail->Subject = 'Welcome to Academixy';
$mail->Body = $message;
$mail->send();
```

### 7. Trial Expiry Automation

Create a cron job to handle trial expiry:

```bash
# Add to crontab
0 0 * * * /usr/bin/php /path/to/api/controllers/TrialExpiryController.php

# Or create a scheduled task in Settings page
```

### 8. Monitor Registrations

View registration metrics:

```sql
-- Total registrations this month
SELECT 
  COUNT(*) as total_registrations,
  SUM(CASE WHEN subscription_tier = 'essential' THEN 1 ELSE 0 END) as essential_count,
  SUM(CASE WHEN subscription_tier = 'prestige' THEN 1 ELSE 0 END) as prestige_count,
  SUM(CASE WHEN subscription_tier = 'legacy' THEN 1 ELSE 0 END) as legacy_count
FROM schools
WHERE MONTH(created_at) = MONTH(NOW())
  AND YEAR(created_at) = YEAR(NOW());

-- Active trials
SELECT 
  s.id, s.name, sb.trial_ends_at,
  DATEDIFF(sb.trial_ends_at, CURDATE()) as days_remaining,
  u.email as admin_email
FROM schools s
JOIN subscriptions sb ON s.id = sb.school_id
LEFT JOIN users u ON s.id = u.school_id AND u.status = 'active'
WHERE sb.status = 'trial'
ORDER BY sb.trial_ends_at ASC;

-- Convert completed trials to paid (if payment received)
UPDATE subscriptions
SET status = 'active', trial_ends_at = NULL, subscription_starts_at = NOW()
WHERE status = 'trial' AND trial_ends_at <= CURDATE() AND payment_reference IS NOT NULL;
```

### 9. Next Steps

After verifying registration system works:

1. **User Onboarding Wizard**: Guide new admins through setting up classes
2. **Email Verification**: Add email confirmation step
3. **Payment Processing**: Integrate PayFast for paid tiers
4. **Trial Reminders**: Auto-send emails on Days 20, 25, 29 of trial
5. **Owner Admin Portal**: For managing multiple schools/groups
6. **Analytics Dashboard**: Track registration sources and conversion rates

---

**Support**: For issues, check logs at `/api/logs/error.log` and `/api/logs/audit.log`
