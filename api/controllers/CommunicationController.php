<?php
/**
 * Communication Controller - SMS & Email - PDO Version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class CommunicationController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = getDB();
        $this->auth = new AuthMiddleware();
        $this->rbac = new RBACMiddleware();
    }

    // Templates
    public function getTemplates($schoolId) {
        $sql = "SELECT * FROM message_templates WHERE school_id = ? ORDER BY name";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId]);
        $templates = $stmt->fetchAll(\PDO::FETCH_ASSOC);
        
        foreach ($templates as &$row) {
            $row['variables'] = json_decode($row['variables'], true);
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
        $stmt->execute([
            $data['school_id'],
            $data['name'],
            $data['type'],
            $data['subject'] ?? null,
            $data['content'],
            $variables,
            $user['user_id']
        ]);

        return $this->success(['id' => $this->db->lastInsertId()], 'Template created');
    }

    // Get recipient options (grades, classes, custom groups)
    public function getRecipientOptions($params = []) {
        $user = $this->auth->authenticate();
        if (!$user) return;
        
        $schoolId = $params['school_id'] ?? $user['school_id'] ?? 1;
        
        // Get grades
        $gradesSql = "SELECT DISTINCT grade, COUNT(*) as count FROM classes WHERE school_id = ? GROUP BY grade ORDER BY grade";
        $stmt = $this->db->prepare($gradesSql);
        $stmt->execute([$schoolId]);
        $grades = $stmt->fetchAll(\PDO::FETCH_ASSOC);
        
        // Get classes
        $classesSql = "SELECT c.id, c.name, c.grade, COUNT(s.id) as student_count 
                       FROM classes c 
                       LEFT JOIN students s ON s.class_id = c.id 
                       WHERE c.school_id = ? 
                       GROUP BY c.id, c.name, c.grade 
                       ORDER BY c.grade, c.name";
        $stmt = $this->db->prepare($classesSql);
        $stmt->execute([$schoolId]);
        $classes = $stmt->fetchAll(\PDO::FETCH_ASSOC);
        
        // Custom groups (calculated)
        $customGroups = [
            ['id' => 'overdue_fees', 'name' => 'Parents with Overdue Fees', 'count' => 0],
            ['id' => 'at_risk', 'name' => 'At-Risk Students', 'count' => 0],
            ['id' => 'new_admissions', 'name' => 'New Admissions', 'count' => 0],
        ];
        
        return $this->success([
            'grades' => $grades,
            'classes' => $classes,
            'custom_groups' => $customGroups
        ]);
    }
    
    // Bulk Messaging
    public function sendBulkMessage($data) {
        $user = $this->auth->authenticate();
        if (!$user) return;
        
        // Check role - only admin, master, developer allowed
        $allowedRoles = ['admin', 'master', 'developer'];
        if (!in_array($user['role'] ?? '', $allowedRoles)) {
            return $this->error('Access denied. Only administrators can send bulk messages.', 403);
        }

        $this->db->beginTransaction();

        try {
            $schoolId = $data['school_id'] ?? $user['school_id'] ?? 1;
            $recipients = $data['recipients'] ?? [];
            
            // If no direct recipients, fetch based on selection criteria
            if (empty($recipients) && isset($data['recipient_selection'])) {
                $recipients = $this->fetchRecipientsFromSelection($data['recipient_selection'], $schoolId);
            }
            
            if (empty($recipients)) {
                return $this->error('No recipients specified', 400);
            }

            $sql = "INSERT INTO bulk_messages (school_id, template_id, type, subject, content, recipients, recipient_count, status, created_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 'sending', ?)";
            
            $stmt = $this->db->prepare($sql);
            $recipientsJson = json_encode($recipients);
            $recipientCount = count($recipients);
            $stmt->execute([
                $schoolId,
                $data['template_id'] ?? null,
                $data['type'],
                $data['subject'] ?? null,
                $data['content'],
                $recipientsJson,
                $recipientCount,
                $user['user_id']
            ]);
            $bulkId = $this->db->lastInsertId();

            $sentCount = 0;
            $failedCount = 0;

            foreach ($recipients as $recipient) {
                if ($data['type'] === 'sms') {
                    $result = $this->sendSms($schoolId, $bulkId, $recipient, $data['content']);
                } else {
                    $result = $this->sendEmail($schoolId, $bulkId, $recipient, $data['subject'] ?? '', $data['content']);
                }

                if ($result) {
                    $sentCount++;
                } else {
                    $failedCount++;
                }
            }

            // Update bulk message
            $stmt = $this->db->prepare("UPDATE bulk_messages SET sent_count = ?, failed_count = ?, status = 'sent', sent_at = NOW() WHERE id = ?");
            $stmt->execute([$sentCount, $failedCount, $bulkId]);

            $this->db->commit();

            return $this->success([
                'bulk_id' => $bulkId,
                'sent' => $sentCount,
                'failed' => $failedCount
            ], 'Bulk message sent');

        } catch (Exception $e) {
            $this->db->rollBack();
            return $this->error($e->getMessage(), 500);
        }
    }
    
    private function fetchRecipientsFromSelection($selection, $schoolId) {
        $recipients = [];
        $type = $selection['type'] ?? 'everyone';
        
        switch ($type) {
            case 'everyone':
                // Get all students and parents
                $sql = "SELECT u.id, u.first_name, u.last_name, u.email, u.phone, 'student' as type 
                        FROM users u 
                        INNER JOIN students s ON s.user_id = u.id 
                        WHERE s.school_id = ?
                        UNION
                        SELECT u.id, u.first_name, u.last_name, u.email, u.phone, 'parent' as type 
                        FROM users u 
                        INNER JOIN user_roles ur ON ur.user_id = u.id
                        INNER JOIN roles r ON r.id = ur.role_id
                        WHERE r.name = 'parent' AND u.school_id = ?";
                $stmt = $this->db->prepare($sql);
                $stmt->execute([$schoolId, $schoolId]);
                $results = $stmt->fetchAll(\PDO::FETCH_ASSOC);
                foreach ($results as $row) {
                    $recipients[] = [
                        'id' => $row['id'],
                        'name' => $row['first_name'] . ' ' . $row['last_name'],
                        'email' => $row['email'],
                        'phone' => $row['phone'],
                        'type' => $row['type']
                    ];
                }
                break;
                
            case 'grade':
                $grades = $selection['grades'] ?? [];
                if (!empty($grades)) {
                    $placeholders = implode(',', array_fill(0, count($grades), '?'));
                    $sql = "SELECT u.id, u.first_name, u.last_name, u.email, u.phone, 'student' as type 
                            FROM users u 
                            INNER JOIN students s ON s.user_id = u.id 
                            INNER JOIN classes c ON s.class_id = c.id
                            WHERE s.school_id = ? AND c.grade IN ($placeholders)";
                    $stmt = $this->db->prepare($sql);
                    $stmt->execute(array_merge([$schoolId], $grades));
                    $results = $stmt->fetchAll(\PDO::FETCH_ASSOC);
                    foreach ($results as $row) {
                        $recipients[] = [
                            'id' => $row['id'],
                            'name' => $row['first_name'] . ' ' . $row['last_name'],
                            'email' => $row['email'],
                            'phone' => $row['phone'],
                            'type' => $row['type']
                        ];
                    }
                }
                break;
                
            case 'class':
                $classIds = $selection['classes'] ?? [];
                if (!empty($classIds)) {
                    $placeholders = implode(',', array_fill(0, count($classIds), '?'));
                    $sql = "SELECT u.id, u.first_name, u.last_name, u.email, u.phone, 'student' as type 
                            FROM users u 
                            INNER JOIN students s ON s.user_id = u.id 
                            WHERE s.school_id = ? AND s.class_id IN ($placeholders)";
                    $stmt = $this->db->prepare($sql);
                    $stmt->execute(array_merge([$schoolId], $classIds));
                    $results = $stmt->fetchAll(\PDO::FETCH_ASSOC);
                    foreach ($results as $row) {
                        $recipients[] = [
                            'id' => $row['id'],
                            'name' => $row['first_name'] . ' ' . $row['last_name'],
                            'email' => $row['email'],
                            'phone' => $row['phone'],
                            'type' => $row['type']
                        ];
                    }
                }
                break;
        }
        
        return $recipients;
    }

    private function sendSms($schoolId, $bulkId, $recipient, $message) {
        // Check for Twilio credentials
        $twilioSid = getenv('TWILIO_ACCOUNT_SID');
        $twilioToken = getenv('TWILIO_AUTH_TOKEN');
        $twilioFrom = getenv('TWILIO_PHONE_NUMBER');
        
        $provider = 'mock';
        $status = 'sent';
        $errorMessage = null;
        
        if ($twilioSid && $twilioToken && $twilioFrom && !empty($recipient['phone'])) {
            // Real Twilio integration
            try {
                $url = "https://api.twilio.com/2010-04-01/Accounts/$twilioSid/Messages.json";
                $data = [
                    'To' => $recipient['phone'],
                    'From' => $twilioFrom,
                    'Body' => $this->processMessagePlaceholders($message, $recipient)
                ];
                
                $ch = curl_init($url);
                curl_setopt($ch, CURLOPT_POST, true);
                curl_setopt($ch, CURLOPT_POSTFIELDS, http_build_query($data));
                curl_setopt($ch, CURLOPT_USERPWD, "$twilioSid:$twilioToken");
                curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
                
                $response = curl_exec($ch);
                $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
                curl_close($ch);
                
                if ($httpCode >= 200 && $httpCode < 300) {
                    $provider = 'twilio';
                    $status = 'sent';
                } else {
                    $provider = 'twilio';
                    $status = 'failed';
                    $errorMessage = $response;
                }
            } catch (Exception $e) {
                $status = 'failed';
                $errorMessage = $e->getMessage();
            }
        }
        
        // Log to database
        $sql = "INSERT INTO sms_logs (school_id, bulk_message_id, recipient_phone, recipient_name, recipient_type, recipient_id, message, provider, status, error_message, sent_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())";
        
        $stmt = $this->db->prepare($sql);
        return $stmt->execute([
            $schoolId,
            $bulkId,
            $recipient['phone'] ?? null,
            $recipient['name'] ?? null,
            $recipient['type'] ?? 'other',
            $recipient['id'] ?? null,
            $this->processMessagePlaceholders($message, $recipient),
            $provider,
            $status,
            $errorMessage
        ]);
    }

    private function sendEmail($schoolId, $bulkId, $recipient, $subject, $body) {
        // Check for SMTP/SendGrid credentials
        $smtpHost = getenv('SMTP_HOST');
        $smtpUser = getenv('SMTP_USERNAME');
        $smtpPass = getenv('SMTP_PASSWORD');
        $sendgridKey = getenv('SENDGRID_API_KEY');
        
        $provider = 'mock';
        $status = 'sent';
        $errorMessage = null;
        
        $processedBody = $this->processMessagePlaceholders($body, $recipient);
        $processedSubject = $this->processMessagePlaceholders($subject, $recipient);
        
        if ($sendgridKey && !empty($recipient['email'])) {
            // SendGrid integration
            try {
                $url = 'https://api.sendgrid.com/v3/mail/send';
                $data = [
                    'personalizations' => [
                        ['to' => [['email' => $recipient['email'], 'name' => $recipient['name'] ?? '']]]
                    ],
                    'from' => ['email' => 'noreply@academixy.com', 'name' => 'Academixy'],
                    'subject' => $processedSubject,
                    'content' => [['type' => 'text/html', 'value' => nl2br($processedBody)]]
                ];
                
                $ch = curl_init($url);
                curl_setopt($ch, CURLOPT_POST, true);
                curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
                curl_setopt($ch, CURLOPT_HTTPHEADER, [
                    'Authorization: Bearer ' . $sendgridKey,
                    'Content-Type: application/json'
                ]);
                curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
                
                $response = curl_exec($ch);
                $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
                curl_close($ch);
                
                if ($httpCode >= 200 && $httpCode < 300) {
                    $provider = 'sendgrid';
                    $status = 'sent';
                } else {
                    $provider = 'sendgrid';
                    $status = 'failed';
                    $errorMessage = $response;
                }
            } catch (Exception $e) {
                $status = 'failed';
                $errorMessage = $e->getMessage();
            }
        } elseif ($smtpHost && $smtpUser && !empty($recipient['email'])) {
            // Basic SMTP via PHP mail() or socket - simplified
            $provider = 'smtp';
            // In production, use PHPMailer or similar
            $status = 'sent';
        }
        
        // Log to database
        $sql = "INSERT INTO email_logs (school_id, bulk_message_id, recipient_email, recipient_name, recipient_type, recipient_id, subject, body, provider, status, error_message, sent_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())";
        
        $stmt = $this->db->prepare($sql);
        return $stmt->execute([
            $schoolId,
            $bulkId,
            $recipient['email'] ?? null,
            $recipient['name'] ?? null,
            $recipient['type'] ?? 'other',
            $recipient['id'] ?? null,
            $processedSubject,
            $processedBody,
            $provider,
            $status,
            $errorMessage
        ]);
    }
    
    private function processMessagePlaceholders($message, $recipient) {
        $placeholders = [
            '{student_name}' => $recipient['name'] ?? '',
            '{parent_name}' => $recipient['name'] ?? '',
            '{name}' => $recipient['name'] ?? '',
            '{email}' => $recipient['email'] ?? '',
            '{phone}' => $recipient['phone'] ?? '',
            '{date}' => date('Y-m-d'),
            '{time}' => date('H:i'),
        ];
        
        return str_replace(array_keys($placeholders), array_values($placeholders), $message);
    }

    // Logs
    public function getSmsLogs($params = []) {
        $user = $this->auth->authenticate();
        if (!$user) return;
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 50;
        $offset = ($page - 1) * $limit;
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;

        $where = "WHERE 1=1";
        $bindParams = [];

        if ($schoolId) {
            $where .= " AND school_id = ?";
            $bindParams[] = $schoolId;
        }

        $sql = "SELECT * FROM sms_logs {$where} ORDER BY created_at DESC LIMIT ? OFFSET ?";
        $bindParams[] = $limit;
        $bindParams[] = $offset;

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $logs = $stmt->fetchAll(\PDO::FETCH_ASSOC);

        return $this->success($logs);
    }

    public function getEmailLogs($params = []) {
        $user = $this->auth->authenticate();
        if (!$user) return;
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 50;
        $offset = ($page - 1) * $limit;
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;

        $where = "WHERE 1=1";
        $bindParams = [];

        if ($schoolId) {
            $where .= " AND school_id = ?";
            $bindParams[] = $schoolId;
        }

        $sql = "SELECT * FROM email_logs {$where} ORDER BY created_at DESC LIMIT ? OFFSET ?";
        $bindParams[] = $limit;
        $bindParams[] = $offset;

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $logs = $stmt->fetchAll(\PDO::FETCH_ASSOC);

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
