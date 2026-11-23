<?php
/**
 * Email Configuration and PHPMailer Service
 * Uses environment variables for SMTP credentials
 */

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\SMTP;
use PHPMailer\PHPMailer\Exception;

require_once __DIR__ . '/environment.php';
// Local capture does not need SMTP dependencies or contact a provider.
$localCapture = getenv('APP_ENV') === 'local' && getenv('MAIL_TRANSPORT') === 'log';
$smtpConfigured = true;
foreach (['SMTP_HOST','SMTP_USERNAME','SMTP_PASSWORD','SMTP_FROM_EMAIL'] as $requiredMailSetting) {
    if (trim((string)(getenv($requiredMailSetting) ?: '')) === '') $smtpConfigured = false;
}
if (!$localCapture && $smtpConfigured) {
    require_once __DIR__ . '/../vendor/autoload.php';
}

class EmailService {
    private static $instance = null;
    private $mailer;
    private $config;

    private function __construct() {
        if (getenv('APP_ENV') === 'local' && getenv('MAIL_TRANSPORT') === 'log') {
            return;
        }
        if (!self::isConfigured()) throw new \RuntimeException('Email provider is not configured');
        $this->config = [
            'host' => getenv('SMTP_HOST') ?: 'mail.academixy.com',
            'port' => (int)(getenv('SMTP_PORT') ?: 465),
            'username' => getenv('SMTP_USERNAME') ?: 'noreply@academixy.com',
            'password' => getenv('SMTP_PASSWORD') ?: '',
            'encryption' => getenv('SMTP_ENCRYPTION') ?: 'ssl',
            'from_email' => getenv('SMTP_FROM_EMAIL') ?: 'noreply@academixy.com',
            'from_name' => getenv('SMTP_FROM_NAME') ?: 'Academixy'
        ];

        $this->initMailer();
    }

    public static function getInstance(): EmailService {
        if (self::$instance === null) {
            self::$instance = new EmailService();
        }
        return self::$instance;
    }

    public static function isConfigured(): bool {
        if (getenv('APP_ENV') === 'local' && getenv('MAIL_TRANSPORT') === 'log') return true;
        foreach (['SMTP_HOST','SMTP_USERNAME','SMTP_PASSWORD','SMTP_FROM_EMAIL'] as $name) {
            if (trim((string)(getenv($name) ?: '')) === '') return false;
        }
        return true;
    }

    private function initMailer() {
        $this->mailer = new PHPMailer(true);
        
        // Server settings
        $this->mailer->isSMTP();
        $this->mailer->Host = $this->config['host'];
        $this->mailer->SMTPAuth = true;
        $this->mailer->Username = $this->config['username'];
        $this->mailer->Password = $this->config['password'];
        $this->mailer->SMTPSecure = $this->config['encryption'] === 'ssl' ? PHPMailer::ENCRYPTION_SMTPS : PHPMailer::ENCRYPTION_STARTTLS;
        $this->mailer->Port = $this->config['port'];
        
        // Sender info
        $this->mailer->setFrom($this->config['from_email'], $this->config['from_name']);
        $this->mailer->isHTML(true);
        $this->mailer->CharSet = 'UTF-8';
    }

    /**
     * Send a simple email
     */
    public function send(string $to, string $subject, string $body, array $options = []): array {
        if (getenv('APP_ENV') === 'local' && getenv('MAIL_TRANSPORT') === 'log') {
            $directory = dirname(__DIR__, 2) . '/storage/local/mail';
            if (!is_dir($directory)) mkdir($directory, 0700, true);
            $path = $directory . '/' . gmdate('Ymd-His') . '-' . bin2hex(random_bytes(6)) . '.json';
            $saved = file_put_contents($path, json_encode(['captured_at' => gmdate('c'), 'transport' => 'local-log', 'to' => $to, 'from' => getenv('SMTP_FROM_EMAIL'), 'subject' => $subject, 'body' => $body], JSON_PRETTY_PRINT), LOCK_EX);
            if ($saved === false) throw new \RuntimeException('Unable to capture local email.');
            return ['success' => true, 'transport' => 'local-log', 'delivered' => false, 'message' => 'Email captured locally; no external delivery.'];
        }
        try {
            $this->mailer->clearAddresses();
            $this->mailer->clearAttachments();
            $this->mailer->clearCCs();
            $this->mailer->clearBCCs();
            
            // Add recipient(s)
            if (is_array($to)) {
                foreach ($to as $email) {
                    $this->mailer->addAddress($email);
                }
            } else {
                $this->mailer->addAddress($to);
            }
            
            // Add CC if provided
            if (!empty($options['cc'])) {
                foreach ((array)$options['cc'] as $cc) {
                    $this->mailer->addCC($cc);
                }
            }
            
            // Add BCC if provided
            if (!empty($options['bcc'])) {
                foreach ((array)$options['bcc'] as $bcc) {
                    $this->mailer->addBCC($bcc);
                }
            }
            
            // Add Reply-To if provided
            if (!empty($options['reply_to'])) {
                $this->mailer->addReplyTo($options['reply_to']);
            }
            
            // Add attachments if provided
            if (!empty($options['attachments'])) {
                foreach ($options['attachments'] as $attachment) {
                    if (is_array($attachment)) {
                        $this->mailer->addAttachment($attachment['path'], $attachment['name'] ?? '');
                    } else {
                        $this->mailer->addAttachment($attachment);
                    }
                }
            }
            
            $this->mailer->Subject = $subject;
            $this->mailer->Body = $body;
            $this->mailer->AltBody = strip_tags($body);
            
            $this->mailer->send();
            
            return [
                'success' => true,
                'delivered' => true,
                'message' => 'Email sent successfully'
            ];
            
        } catch (Exception $e) {
            error_log("Email Error: " . $this->mailer->ErrorInfo);
            return [
                'success' => false,
                'delivered' => false,
                'message' => 'Failed to send email: ' . $this->mailer->ErrorInfo
            ];
        }
    }

    /**
     * Send invoice email with PDF attachment
     */
    public function sendInvoice(string $to, array $invoiceData, ?string $pdfPath = null): array {
        $subject = "Invoice #{$invoiceData['invoice_number']} from Academixy";
        
        $body = $this->getInvoiceTemplate($invoiceData);
        
        $options = [];
        if ($pdfPath && file_exists($pdfPath)) {
            $options['attachments'] = [
                ['path' => $pdfPath, 'name' => "Invoice_{$invoiceData['invoice_number']}.pdf"]
            ];
        }
        
        $result = $this->send($to, $subject, $body, $options);
        
        // Log the email
        $this->logEmail($to, $subject, 'invoice', $result['success'] ? 'sent' : 'failed');
        
        return $result;
    }

    /**
     * Send password reset email
     */
    public function sendPasswordReset(string $to, string $resetToken, string $userName): array {
        $subject = "Password Reset Request - Academixy";
        
        $resetUrl = rtrim((string)(getenv('APP_URL') ?: 'https://www.academixy.com'), '/') . "/reset-password?token=" . rawurlencode($resetToken);
        
        $body = $this->getPasswordResetTemplate($userName, $resetUrl);
        
        $result = $this->send($to, $subject, $body);
        
        $this->logEmail($to, $subject, 'password_reset', $result['success'] ? 'sent' : 'failed');
        
        return $result;
    }

    /**
     * Send the account activation link for a self-service school signup.
     */
    public function sendEmailVerification(string $to, string $verificationToken, string $userName, string $schoolName): array {
        $verificationUrl = rtrim((string)(getenv('APP_URL') ?: 'https://academixy.com'), '/')
            . '/verify-email?token=' . rawurlencode($verificationToken);
        $safeName = htmlspecialchars($userName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $safeSchool = htmlspecialchars($schoolName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $safeUrl = htmlspecialchars($verificationUrl, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $subject = 'Verify your Academixy email address';
        $body = "
            <h2>Verify your email address</h2>
            <p>Hello {$safeName},</p>
            <p>Please verify your email address to activate the administrator account for <strong>{$safeSchool}</strong>.</p>
            <p><a href=\"{$safeUrl}\" style=\"display:inline-block;padding:12px 20px;background:#163047;color:#fff;text-decoration:none;border-radius:6px\">Verify email address</a></p>
            <p>This link expires in 24 hours. Until verification is complete, the account cannot sign in.</p>
            <p>If you did not create this account, you can ignore this message.</p>
        ";
        return $this->send($to, $subject, $body);
    }

    /**
     * Send welcome email for new users
     */
    public function sendWelcome(string $to, array $userData): array {
        $subject = "Welcome to Academixy!";
        
        $body = $this->getWelcomeTemplate($userData);
        
        $result = $this->send($to, $subject, $body);
        
        $this->logEmail($to, $subject, 'welcome', $result['success'] ? 'sent' : 'failed');
        
        return $result;
    }

    /**
     * Send notification email
     */
    public function sendNotification(string $to, string $title, string $message, string $type = 'info'): array {
        $subject = "[{$type}] {$title} - Academixy";
        
        $body = $this->getNotificationTemplate($title, $message, $type);
        
        $result = $this->send($to, $subject, $body);
        
        $this->logEmail($to, $subject, 'notification', $result['success'] ? 'sent' : 'failed');
        
        return $result;
    }

    /**
     * Send bulk emails (for announcements, etc.)
     */
    public function sendBulk(array $recipients, string $subject, string $body, array $options = []): array {
        $results = [
            'total' => count($recipients),
            'sent' => 0,
            'failed' => 0,
            'errors' => []
        ];

        foreach ($recipients as $recipient) {
            $email = is_array($recipient) ? $recipient['email'] : $recipient;
            $name = is_array($recipient) ? ($recipient['name'] ?? '') : '';
            
            // Personalize body if name is available
            $personalizedBody = str_replace('{{name}}', $name, $body);
            
            $result = $this->send($email, $subject, $personalizedBody, $options);
            
            if ($result['success']) {
                $results['sent']++;
            } else {
                $results['failed']++;
                $results['errors'][] = ['email' => $email, 'error' => $result['message']];
            }
            
            // Small delay to avoid rate limiting
            usleep(100000); // 0.1 second
        }

        return $results;
    }

    /**
     * Get invoice email template
     */
    private function getInvoiceTemplate(array $data): string {
        $amount = number_format($data['total_amount'] ?? 0, 2);
        $dueDate = $data['due_date'] ?? 'N/A';
        $studentName = $data['student_name'] ?? 'Student';
        $invoiceNumber = $data['invoice_number'] ?? 'N/A';
        
        return "
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background: #1e40af; color: white; padding: 20px; text-align: center; }
                .content { padding: 20px; background: #f9fafb; }
                .amount { font-size: 24px; font-weight: bold; color: #1e40af; }
                .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
                .btn { display: inline-block; padding: 12px 24px; background: #1e40af; color: white; text-decoration: none; border-radius: 6px; }
            </style>
        </head>
        <body>
            <div class='container'>
                <div class='header'>
                    <h1>📚 Academixy</h1>
                    <p>Invoice Notification</p>
                </div>
                <div class='content'>
                    <h2>Invoice #{$invoiceNumber}</h2>
                    <p>Dear Parent/Guardian,</p>
                    <p>A new invoice has been generated for <strong>{$studentName}</strong>.</p>
                    <p class='amount'>Amount Due: R {$amount}</p>
                    <p><strong>Due Date:</strong> {$dueDate}</p>
                    <p>Please log in to your parent portal to view the full invoice details and make a payment.</p>
                    <p style='text-align: center; margin-top: 30px;'>
                        <a href='" . (getenv('APP_URL') ?: 'https://www.academixy.com') . "/dashboard/invoices' class='btn'>View Invoice</a>
                    </p>
                </div>
                <div class='footer'>
                    <p>If you have any questions, please contact the school administration.</p>
                    <p>© " . date('Y') . " Academixy. All rights reserved.</p>
                </div>
            </div>
        </body>
        </html>";
    }

    /**
     * Get password reset email template
     */
    private function getPasswordResetTemplate(string $userName, string $resetUrl): string {
        $safeUserName = htmlspecialchars($userName, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $safeResetUrl = htmlspecialchars($resetUrl, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        return "
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background: #1e40af; color: white; padding: 20px; text-align: center; }
                .content { padding: 20px; background: #f9fafb; }
                .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
                .btn { display: inline-block; padding: 12px 24px; background: #1e40af; color: white; text-decoration: none; border-radius: 6px; }
                .warning { background: #fef3c7; border: 1px solid #f59e0b; padding: 10px; border-radius: 6px; margin: 20px 0; }
            </style>
        </head>
        <body>
            <div class='container'>
                <div class='header'>
                    <h1>🔐 Password Reset</h1>
                </div>
                <div class='content'>
                    <p>Hello {$safeUserName},</p>
                    <p>We received a request to reset your password for your Academixy account.</p>
                    <p style='text-align: center; margin: 30px 0;'>
                        <a href='{$safeResetUrl}' class='btn'>Reset My Password</a>
                    </p>
                    <div class='warning'>
                        <strong>⚠️ Security Notice:</strong> This link will expire in 1 hour. If you didn't request this reset, please ignore this email.
                    </div>
                    <p>If the button doesn't work, copy and paste this URL into your browser:</p>
                    <p style='word-break: break-all; font-size: 12px; color: #666;'>{$safeResetUrl}</p>
                </div>
                <div class='footer'>
                    <p>© " . date('Y') . " Academixy. All rights reserved.</p>
                </div>
            </div>
        </body>
        </html>";
    }

    /**
     * Get welcome email template
     */
    private function getWelcomeTemplate(array $data): string {
        $name = $data['name'] ?? 'User';
        $role = ucfirst($data['role'] ?? 'user');
        $loginUrl = (getenv('APP_URL') ?: 'https://www.academixy.com') . '/login';
        
        return "
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background: #1e40af; color: white; padding: 30px; text-align: center; }
                .content { padding: 20px; background: #f9fafb; }
                .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
                .btn { display: inline-block; padding: 12px 24px; background: #1e40af; color: white; text-decoration: none; border-radius: 6px; }
                .feature { display: flex; align-items: center; margin: 15px 0; padding: 10px; background: white; border-radius: 6px; }
            </style>
        </head>
        <body>
            <div class='container'>
                <div class='header'>
                    <h1>🎉 Welcome to Academixy!</h1>
                    <p>Your account has been created</p>
                </div>
                <div class='content'>
                    <h2>Hello {$name}!</h2>
                    <p>Welcome to Academixy School Management System. Your account has been set up as a <strong>{$role}</strong>.</p>
                    <p>With your account, you can:</p>
                    <ul>
                        <li>Access your personalized dashboard</li>
                        <li>View and manage academic information</li>
                        <li>Communicate with staff and parents</li>
                        <li>Track attendance and grades</li>
                    </ul>
                    <p style='text-align: center; margin: 30px 0;'>
                        <a href='{$loginUrl}' class='btn'>Login to Your Account</a>
                    </p>
                    <p><strong>Need help?</strong> Contact your school administrator for assistance.</p>
                </div>
                <div class='footer'>
                    <p>© " . date('Y') . " Academixy. All rights reserved.</p>
                </div>
            </div>
        </body>
        </html>";
    }

    /**
     * Get notification email template
     */
    private function getNotificationTemplate(string $title, string $message, string $type): string {
        $iconMap = [
            'info' => 'ℹ️',
            'success' => '✅',
            'warning' => '⚠️',
            'error' => '❌',
            'announcement' => '📢'
        ];
        $icon = $iconMap[$type] ?? 'ℹ️';
        
        $colorMap = [
            'info' => '#3b82f6',
            'success' => '#10b981',
            'warning' => '#f59e0b',
            'error' => '#ef4444',
            'announcement' => '#8b5cf6'
        ];
        $color = $colorMap[$type] ?? '#3b82f6';
        
        return "
        <!DOCTYPE html>
        <html>
        <head>
            <style>
                body { font-family: Arial, sans-serif; line-height: 1.6; color: #333; }
                .container { max-width: 600px; margin: 0 auto; padding: 20px; }
                .header { background: {$color}; color: white; padding: 20px; text-align: center; }
                .content { padding: 20px; background: #f9fafb; }
                .footer { padding: 20px; text-align: center; font-size: 12px; color: #666; }
            </style>
        </head>
        <body>
            <div class='container'>
                <div class='header'>
                    <h1>{$icon} {$title}</h1>
                </div>
                <div class='content'>
                    {$message}
                </div>
                <div class='footer'>
                    <p>© " . date('Y') . " Academixy. All rights reserved.</p>
                </div>
            </div>
        </body>
        </html>";
    }

    /**
     * Log email to database
     */
    private function logEmail(string $to, string $subject, string $type, string $status) {
        try {
            $db = getDB();
            $stmt = $db->prepare("
                INSERT INTO email_logs (recipient, subject, email_type, status, created_at)
                VALUES (?, ?, ?, ?, NOW())
            ");
            $stmt->execute([$to, $subject, $type, $status]);
        } catch (Exception $e) {
            error_log("Failed to log email: " . $e->getMessage());
        }
    }
}

// Helper function
function getEmailService(): EmailService {
    return EmailService::getInstance();
}
