<?php
/**
 * Email Configuration and PHPMailer Service
 * Uses environment variables for SMTP credentials
 */

use PHPMailer\PHPMailer\PHPMailer;
use PHPMailer\PHPMailer\SMTP;
use PHPMailer\PHPMailer\Exception;

require_once __DIR__ . '/environment.php';
// Synthetic capture does not need SMTP dependencies or contact a provider.
function academixyCapturesMail(): bool {
    return in_array(getenv('APP_ENV'), ['local', 'staging'], true) && getenv('MAIL_TRANSPORT') === 'log';
}
$localCapture = academixyCapturesMail();
// Configured credentials alone never authorize outbound school email.
function academixySmtpAllowed(string|false $transport, string|false $messaging, string|false $email): bool {
    return $transport === 'smtp' && $messaging === 'true' && $email === 'true';
}
function academixyMailEnabled(): bool {
    return academixySmtpAllowed(getenv('MAIL_TRANSPORT'), getenv('MESSAGING_MODULE_ENABLED'), getenv('EMAIL_ENABLED'));
}
$smtpConfigured = academixyMailEnabled();
foreach (['SMTP_HOST','SMTP_USERNAME','SMTP_PASSWORD','SMTP_FROM_EMAIL'] as $requiredMailSetting) {
    if (trim((string)(getenv($requiredMailSetting) ?: '')) === '') $smtpConfigured = false;
}
if (!$localCapture && $smtpConfigured) {
    require_once __DIR__ . '/../vendor/autoload.php';
}

require_once __DIR__ . '/../services/TransactionalEmail.php';

class EmailService {
    private static $instance = null;
    private $mailer;
    private $config;

    private function __construct() {
        if (academixyCapturesMail()) {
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
        if (academixyCapturesMail()) return true;
        if (!academixyMailEnabled()) return false;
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
        if (academixyCapturesMail()) {
            $directory = getenv('APP_ENV') === 'staging'
                ? (string) getenv('MAIL_CAPTURE_PATH')
                : dirname(__DIR__, 2) . '/storage/local/mail';
            if (!is_dir($directory)) mkdir($directory, 0700, true);
            $path = $directory . '/' . gmdate('Ymd-His') . '-' . bin2hex(random_bytes(6)) . '.json';
            $saved = file_put_contents($path, json_encode(['captured_at' => gmdate('c'), 'transport' => 'synthetic-log', 'to' => $to, 'from' => getenv('SMTP_FROM_EMAIL'), 'subject' => $subject, 'body' => $body], JSON_PRETTY_PRINT), LOCK_EX);
            if ($saved === false) throw new \RuntimeException('Unable to capture synthetic email.');
            return ['success' => true, 'transport' => 'synthetic-log', 'delivered' => false, 'message' => 'Email captured locally in the synthetic environment; no external delivery.'];
        }
        try {
            if (!academixyMailEnabled()) return ['success'=>false,'delivered'=>false,'message'=>'Email disabled'];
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
        $amount = number_format((float)($data['total_amount'] ?? 0), 2);
        return TransactionalEmail::render('School billing', 'Invoice #' . ($data['invoice_number'] ?? 'N/A'), [
            'A new invoice is available for ' . ($data['student_name'] ?? 'your student') . '.',
            'Amount due: R ' . $amount . ' • Due date: ' . ($data['due_date'] ?? 'N/A'),
        ], 'View invoices', rtrim(APP_URL, '/') . '/dashboard/invoices', 'For questions about this invoice, contact your school.');
    }

    private function getPasswordResetTemplate(string $userName, string $resetUrl): string {
        return TransactionalEmail::render('Account security', 'Reset your Academixy password', [
            'Hello ' . $userName . ',',
            'Use the link below to choose a new password.',
        ], 'Reset password', $resetUrl, 'This link expires in one hour. If you did not ask for a reset, ignore this email.');
    }

    private function getWelcomeTemplate(array $data): string {
        return TransactionalEmail::render('Account setup', 'Welcome to Academixy', [
            'Hello ' . ($data['name'] ?? 'there') . ',',
            'Your account is ready. Sign in to see the dashboard and tools for your school role.',
        ], 'Sign in to Academixy', rtrim(APP_URL, '/') . '/login');
    }

    private function getNotificationTemplate(string $title, string $message, string $type): string {
        $category = match ($type) {
            'announcement' => 'School announcement',
            'warning' => 'School alert',
            default => 'School notification',
        };
        return TransactionalEmail::render($category, $title, [$message]);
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
