<?php
/**
 * Communication Controller - SMS & Email
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class CommunicationController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
        $this->rbac = new RBACMiddleware();
    }

    // Templates
    public function getTemplates($schoolId) {
        $sql = "SELECT * FROM message_templates WHERE school_id = ? ORDER BY name";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $schoolId);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $templates = [];
        while ($row = $result->fetch_assoc()) {
            $row['variables'] = json_decode($row['variables'], true);
            $templates[] = $row;
        }

        return $this->success($templates);
    }

    public function createTemplate($data) {
        $this->rbac->requirePermission('templates.create');
        $user = $this->auth->authenticate();

        $sql = "INSERT INTO message_templates (school_id, name, type, subject, content, variables, created_by)
                VALUES (?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $variables = json_encode($data['variables'] ?? []);
        $stmt->bind_param("isssssi",
            $data['school_id'],
            $data['name'],
            $data['type'],
            $data['subject'] ?? null,
            $data['content'],
            $variables,
            $user['user_id']
        );

        if ($stmt->execute()) {
            return $this->success(['id' => $this->db->insert_id], 'Template created');
        }

        return $this->error('Failed to create template', 500);
    }

    // Bulk Messaging
    public function sendBulkMessage($data) {
        $this->rbac->requirePermission('messaging.send');
        $user = $this->auth->authenticate();

        $this->db->begin_transaction();

        try {
            $sql = "INSERT INTO bulk_messages (school_id, template_id, type, subject, content, recipients, recipient_count, status, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 'sending', ?)";
            
            $stmt = $this->db->prepare($sql);
            $recipients = json_encode($data['recipients'] ?? []);
            $recipientCount = count($data['recipients'] ?? []);
            $stmt->bind_param("iissssis",
                $data['school_id'],
                $data['template_id'] ?? null,
                $data['type'],
                $data['subject'] ?? null,
                $data['content'],
                $recipients,
                $recipientCount,
                $user['user_id']
            );
            $stmt->execute();
            $bulkId = $this->db->insert_id;

            $sentCount = 0;
            $failedCount = 0;

            foreach ($data['recipients'] as $recipient) {
                if ($data['type'] === 'sms') {
                    $result = $this->sendSms($data['school_id'], $bulkId, $recipient, $data['content']);
                } else {
                    $result = $this->sendEmail($data['school_id'], $bulkId, $recipient, $data['subject'], $data['content']);
                }

                if ($result) {
                    $sentCount++;
                } else {
                    $failedCount++;
                }
            }

            // Update bulk message
            $stmt = $this->db->prepare("UPDATE bulk_messages SET sent_count = ?, failed_count = ?, status = 'sent', sent_at = NOW() WHERE id = ?");
            $stmt->bind_param("iii", $sentCount, $failedCount, $bulkId);
            $stmt->execute();

            $this->db->commit();

            return $this->success([
                'bulk_id' => $bulkId,
                'sent' => $sentCount,
                'failed' => $failedCount
            ], 'Bulk message sent');

        } catch (Exception $e) {
            $this->db->rollback();
            return $this->error($e->getMessage(), 500);
        }
    }

    private function sendSms($schoolId, $bulkId, $recipient, $message) {
        // Mock SMS sending - in production, integrate with Twilio/Clickatell/etc
        $sql = "INSERT INTO sms_logs (school_id, bulk_message_id, recipient_phone, recipient_name, recipient_type, recipient_id, message, provider, status, sent_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'mock', 'sent', NOW())";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("iisssss",
            $schoolId,
            $bulkId,
            $recipient['phone'],
            $recipient['name'] ?? null,
            $recipient['type'] ?? 'other',
            $recipient['id'] ?? null,
            $message
        );

        return $stmt->execute();
    }

    private function sendEmail($schoolId, $bulkId, $recipient, $subject, $body) {
        // Mock email sending - in production, integrate with SendGrid/Resend/etc
        $sql = "INSERT INTO email_logs (school_id, bulk_message_id, recipient_email, recipient_name, recipient_type, recipient_id, subject, body, provider, status, sent_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'mock', 'sent', NOW())";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("iissssss",
            $schoolId,
            $bulkId,
            $recipient['email'],
            $recipient['name'] ?? null,
            $recipient['type'] ?? 'other',
            $recipient['id'] ?? null,
            $subject,
            $body
        );

        return $stmt->execute();
    }

    // Logs
    public function getSmsLogs($params = []) {
        $this->rbac->requirePermission('logs.view');
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 50;
        $offset = ($page - 1) * $limit;
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;

        $where = "WHERE 1=1";
        $bindParams = [];
        $types = "";

        if ($schoolId) {
            $where .= " AND school_id = ?";
            $bindParams[] = $schoolId;
            $types .= "i";
        }

        $sql = "SELECT * FROM sms_logs {$where} ORDER BY created_at DESC LIMIT ? OFFSET ?";
        $bindParams[] = $limit;
        $bindParams[] = $offset;
        $types .= "ii";

        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$bindParams);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $logs = [];
        while ($row = $result->fetch_assoc()) {
            $logs[] = $row;
        }

        return $this->success($logs);
    }

    public function getEmailLogs($params = []) {
        $this->rbac->requirePermission('logs.view');
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 50;
        $offset = ($page - 1) * $limit;
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;

        $where = "WHERE 1=1";
        $bindParams = [];
        $types = "";

        if ($schoolId) {
            $where .= " AND school_id = ?";
            $bindParams[] = $schoolId;
            $types .= "i";
        }

        $sql = "SELECT * FROM email_logs {$where} ORDER BY created_at DESC LIMIT ? OFFSET ?";
        $bindParams[] = $limit;
        $bindParams[] = $offset;
        $types .= "ii";

        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$bindParams);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $logs = [];
        while ($row = $result->fetch_assoc()) {
            $logs[] = $row;
        }

        return $this->success($logs);
    }

    private function success($data, $message = 'Success') {
        http_response_code(200);
        return ['success' => true, 'message' => $message, 'data' => $data];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'message' => $message, 'data' => null];
    }
}
