<?php
/**
 * Notification Service
 * Handles email, SMS, and in-app notifications
 */

require_once __DIR__ . '/../config/email.php';
require_once __DIR__ . '/../config/db.php';

class NotificationService {
    private static $instance = null;
    private $db;
    private $emailService;

    private function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->emailService = EmailService::getInstance();
    }

    public static function getInstance(): NotificationService {
        if (self::$instance === null) {
            self::$instance = new NotificationService();
        }
        return self::$instance;
    }

    /**
     * Send invoice notification to parent
     */
    public function notifyInvoiceCreated(int $invoiceId): array {
        $stmt = $this->db->prepare("
            SELECT i.*, s.first_name as student_first, s.last_name as student_last,
                   p.email as parent_email, p.first_name as parent_first, p.phone as parent_phone
            FROM invoices i
            JOIN students s ON i.student_id = s.id
            JOIN student_parents sp ON s.id = sp.student_id AND sp.financial_responsible = 1
            JOIN parents p ON sp.parent_id = p.id
            WHERE i.id = ?
        ");
        $stmt->bind_param("i", $invoiceId);
        $stmt->execute();
        $invoice = $stmt->get_result()->fetch_assoc();

        if (!$invoice) {
            return ['success' => false, 'message' => 'Invoice not found'];
        }

        $invoiceData = [
            'invoice_number' => $invoice['invoice_number'],
            'total_amount' => $invoice['total_amount'],
            'due_date' => $invoice['due_date'],
            'student_name' => $invoice['student_first'] . ' ' . $invoice['student_last']
        ];

        // Send email if parent has email
        if (!empty($invoice['parent_email'])) {
            $result = $this->emailService->sendInvoice($invoice['parent_email'], $invoiceData);
            
            // Create in-app notification
            $this->createInAppNotification(
                $invoice['parent_id'] ?? 0,
                'invoice',
                "New Invoice #{$invoice['invoice_number']}",
                "A new invoice of R " . number_format($invoice['total_amount'], 2) . " has been generated."
            );

            return $result;
        }

        return ['success' => false, 'message' => 'No parent email found'];
    }

    /**
     * Send payment confirmation
     */
    public function notifyPaymentReceived(int $paymentId): array {
        $stmt = $this->db->prepare("
            SELECT pm.*, i.invoice_number, s.first_name as student_first, s.last_name as student_last,
                   p.email as parent_email, p.first_name as parent_first
            FROM payments pm
            JOIN invoices i ON pm.invoice_id = i.id
            JOIN students s ON i.student_id = s.id
            JOIN student_parents sp ON s.id = sp.student_id AND sp.financial_responsible = 1
            JOIN parents p ON sp.parent_id = p.id
            WHERE pm.id = ?
        ");
        $stmt->bind_param("i", $paymentId);
        $stmt->execute();
        $payment = $stmt->get_result()->fetch_assoc();

        if (!$payment || empty($payment['parent_email'])) {
            return ['success' => false, 'message' => 'Payment or parent email not found'];
        }

        $subject = "Payment Confirmation - Invoice #{$payment['invoice_number']}";
        $message = "
            <p>Dear {$payment['parent_first']},</p>
            <p>We have received your payment of <strong>R " . number_format($payment['amount'], 2) . "</strong> 
            for invoice #{$payment['invoice_number']}.</p>
            <p><strong>Student:</strong> {$payment['student_first']} {$payment['student_last']}</p>
            <p><strong>Payment Date:</strong> {$payment['payment_date']}</p>
            <p><strong>Payment Method:</strong> {$payment['payment_method']}</p>
            <p>Thank you for your payment.</p>
        ";

        return $this->emailService->sendNotification(
            $payment['parent_email'],
            'Payment Received',
            $message,
            'success'
        );
    }

    /**
     * Send password reset notification
     */
    public function sendPasswordReset(int $userId): array {
        $stmt = $this->db->prepare("SELECT email, first_name FROM users WHERE id = ?");
        $stmt->bind_param("i", $userId);
        $stmt->execute();
        $user = $stmt->get_result()->fetch_assoc();

        if (!$user || empty($user['email'])) {
            return ['success' => false, 'message' => 'User not found'];
        }

        // Generate reset token
        $token = bin2hex(random_bytes(32));
        $expiry = date('Y-m-d H:i:s', strtotime('+1 hour'));

        $stmt = $this->db->prepare("
            INSERT INTO password_resets (user_id, token, expires_at, created_at)
            VALUES (?, ?, ?, NOW())
        ");
        $stmt->bind_param("iss", $userId, $token, $expiry);
        $stmt->execute();

        return $this->emailService->sendPasswordReset($user['email'], $token, $user['first_name']);
    }

    /**
     * Send welcome email to new user
     */
    public function sendWelcomeEmail(int $userId): array {
        $stmt = $this->db->prepare("
            SELECT u.email, u.first_name, u.last_name, r.role_name
            FROM users u
            LEFT JOIN user_roles ur ON u.id = ur.user_id
            LEFT JOIN roles r ON ur.role_id = r.id
            WHERE u.id = ?
        ");
        $stmt->bind_param("i", $userId);
        $stmt->execute();
        $user = $stmt->get_result()->fetch_assoc();

        if (!$user || empty($user['email'])) {
            return ['success' => false, 'message' => 'User not found'];
        }

        return $this->emailService->sendWelcome($user['email'], [
            'name' => $user['first_name'] . ' ' . $user['last_name'],
            'role' => $user['role_name'] ?? 'user'
        ]);
    }

    /**
     * Create in-app notification
     */
    public function createInAppNotification(int $userId, string $type, string $title, string $message): bool {
        try {
            $stmt = $this->db->prepare("
                INSERT INTO notifications (user_id, type, title, message, is_read, created_at)
                VALUES (?, ?, ?, ?, 0, NOW())
            ");
            $stmt->bind_param("isss", $userId, $type, $title, $message);
            return $stmt->execute();
        } catch (Exception $e) {
            error_log("Failed to create notification: " . $e->getMessage());
            return false;
        }
    }

    /**
     * Send bulk announcement
     */
    public function sendBulkAnnouncement(int $schoolId, string $subject, string $message, array $targetRoles = []): array {
        $where = "WHERE u.school_id = ? AND u.status = 'active'";
        $params = [$schoolId];
        $types = "i";

        if (!empty($targetRoles)) {
            $placeholders = str_repeat('?,', count($targetRoles) - 1) . '?';
            $where .= " AND r.role_name IN ({$placeholders})";
            $params = array_merge($params, $targetRoles);
            $types .= str_repeat('s', count($targetRoles));
        }

        $stmt = $this->db->prepare("
            SELECT DISTINCT u.email, u.first_name
            FROM users u
            LEFT JOIN user_roles ur ON u.id = ur.user_id
            LEFT JOIN roles r ON ur.role_id = r.id
            {$where}
        ");
        $stmt->bind_param($types, ...$params);
        $stmt->execute();
        $result = $stmt->get_result();

        $recipients = [];
        while ($row = $result->fetch_assoc()) {
            if (!empty($row['email'])) {
                $recipients[] = ['email' => $row['email'], 'name' => $row['first_name']];
            }
        }

        if (empty($recipients)) {
            return ['success' => false, 'message' => 'No recipients found'];
        }

        return $this->emailService->sendBulk($recipients, $subject, $message);
    }
}

function getNotificationService(): NotificationService {
    return NotificationService::getInstance();
}
