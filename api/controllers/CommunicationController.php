<?php
/**
 * Communication Controller - SMS & Email - PDO Version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/ProviderDisableGuard.php';
require_once __DIR__ . '/../services/MessageTemplateValidator.php';
require_once __DIR__ . '/../config/email.php';

class CommunicationController {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    // Templates
    public function getTemplates() {
        $actor=RBACMiddleware::requirePermission('templates.view');
        $sql = "SELECT id,template_code AS entity_code,name,type,category,subject,content,content AS body,variables AS placeholders,IF(is_active,'active','inactive') AS status,created_at FROM message_templates WHERE school_id = ? ORDER BY name";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$actor['school_id']]);
        $templates = $stmt->fetchAll(\PDO::FETCH_ASSOC);
        
        foreach ($templates as &$row) {
            $row['placeholders'] = json_decode($row['placeholders'] ?: '[]', true);
        }

        return ApiResponse::wrap($templates, 'communications');
    }

    public function createTemplate($data) {
        $actor=RBACMiddleware::requirePermission('templates.create');
        $validated=$this->validateTemplate($data);if(isset($validated['error']))return $this->error($validated['error'],422);

        $sql = "INSERT INTO message_templates (school_id, name, type, category, subject, content, variables, created_by, template_code)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $variables = json_encode($validated['variables'],JSON_THROW_ON_ERROR);
        $templateCode = $this->generateCode();
        $stmt->execute([
            $actor['school_id'],
            $validated['name'],
            $validated['type'],
            $validated['category'],
            $validated['subject'],
            $validated['content'],
            $variables,
            $actor['user_id'],
            $templateCode
        ]);

        return ApiResponse::wrap(['id' => $this->db->lastInsertId()], 'Template created');
    }

    public function updateTemplate($id,$data) {
        $actor=RBACMiddleware::requirePermission('templates.update');$validated=$this->validateTemplate($data);if(isset($validated['error']))return $this->error($validated['error'],422);
        $q=$this->db->prepare('UPDATE message_templates SET name=?,type=?,category=?,subject=?,content=?,variables=?,is_active=?,updated_at=NOW() WHERE id=? AND school_id=?');
        $q->execute([$validated['name'],$validated['type'],$validated['category'],$validated['subject'],$validated['content'],json_encode($validated['variables'],JSON_THROW_ON_ERROR),$validated['status']==='active'?1:0,$id,$actor['school_id']]);
        return $q->rowCount()?ApiResponse::success(['id'=>(int)$id],'Template updated'):$this->error('Template not found',404);
    }

    public function deleteTemplate($id) {
        $actor=RBACMiddleware::requirePermission('templates.delete');$q=$this->db->prepare('DELETE FROM message_templates WHERE id=? AND school_id=?');$q->execute([$id,$actor['school_id']]);
        return $q->rowCount()?ApiResponse::success(null,'Template deleted'):$this->error('Template not found',404);
    }

    public function placeholderCatalog() {RBACMiddleware::requirePermission('templates.view');return ApiResponse::success(array_map(fn($name)=>['name'=>$name,'token'=>'{'.$name.'}'],$this->placeholderNames()));}

    public function deliveryStatus() {RBACMiddleware::requirePermission('communication.view');return ApiResponse::success(ProviderDisableGuard::deliveryReadiness());}

    private function placeholderNames(): array {return MessageTemplateValidator::placeholders();}

    private function validateTemplate(array $data): array {
        return MessageTemplateValidator::validate($data);
    }

    // Get recipient options (grades, classes, custom groups)
    public function getRecipientOptions($params = []) {
        $user = AuthMiddleware::authenticate();
        if (!$user) return;
        
        $schoolId = (int)$user['school_id'];
        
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
        
        return ApiResponse::wrap(['grades' => $grades,
            'classes' => $classes,
            'custom_groups' => $customGroups
        ]);
    }
    
    // Bulk Messaging
    public function sendBulkMessage($data) {
        $user = RBACMiddleware::requirePermission('campaigns.send');
        $bulkId = null;
        $sentCount = 0;
        $failedCount = 0;
        $skippedCount = 0;
        try {
            $schoolId = (int)$user['school_id'];
            $type = (string)($data['type'] ?? '');
            $content = trim((string)($data['content'] ?? ''));
            $subject = trim((string)($data['subject'] ?? ''));
            if (!in_array($type, ['sms', 'email'], true)) return $this->error('Message type must be sms or email', 422);
            if ($content === '' || mb_strlen($content) > 10000) return $this->error('Message content is required and must not exceed 10000 characters', 422);
            if ($type === 'email' && ($subject === '' || mb_strlen($subject) > 255)) return $this->error('Email subject is required and must not exceed 255 characters', 422);
            if (!ProviderDisableGuard::channelReady($type)) return $this->error(ucfirst($type).' delivery provider is not configured', 503);
            $recipients = $data['recipients'] ?? [];
            
            // Handle recipients that might be a string (like "teachers")
            if (is_string($recipients)) {
                // If recipients is a string like "teachers", convert it to recipient_selection
                $data['recipient_selection'] = $recipients;
                $recipients = [];
            }
            
            // If no direct recipients, fetch based on selection criteria
            if (empty($recipients) && isset($data['recipient_selection'])) {
                $recipients = $this->fetchRecipientsFromSelection($data['recipient_selection'], $schoolId);
            }
            
            if (empty($recipients)) {
                return $this->error('No recipients specified', 400);
            }

            $this->db->beginTransaction();

            $sql = "INSERT INTO bulk_messages (school_id, template_id, type, subject, content, recipients, recipient_count, status, created_by, bulk_code)
                    VALUES (?, ?, ?, ?, ?, ?, ?, 'sending', ?, ?)";
            
            $stmt = $this->db->prepare($sql);
            $recipientsJson = json_encode($recipients);
            $recipientCount = count($recipients);
            $bulkCode = $this->generateCode();
            $stmt->execute([
                $schoolId,
                $data['template_id'] ?? null,
                $type,
                $subject ?: null,
                $content,
                $recipientsJson,
                $recipientCount,
                $user['user_id'],
                $bulkCode
            ]);
            $bulkId = $this->db->lastInsertId();
            // Persist the delivery intent before contacting an external provider.
            // Network activity must never keep the database transaction open.
            $this->db->commit();

            foreach ($recipients as $recipient) {
                // Skip recipients without required contact info
                if ($type === 'sms' && empty($recipient['phone'])) {
                    $skippedCount++;
                    continue;
                }
                if ($type === 'email' && empty($recipient['email'])) {
                    $skippedCount++;
                    continue;
                }
                
                if ($type === 'sms') {
                    $result = $this->sendSms($schoolId, $bulkId, $recipient, $content);
                } else {
                    $result = $this->sendEmail($schoolId, $bulkId, $recipient, $subject, $content);
                }

                if ($result) {
                    $sentCount++;
                } else {
                    $failedCount++;
                }
            }

            // Update bulk message
            $finalStatus = $sentCount > 0 && $failedCount === 0 ? 'sent' : 'failed';
            $stmt = $this->db->prepare("UPDATE bulk_messages SET sent_count = ?, failed_count = ?, status = ?, sent_at = NOW() WHERE id = ?");
            $stmt->execute([$sentCount, $failedCount, $finalStatus, $bulkId]);

            return ApiResponse::wrap(['bulk_id' => $bulkId,
                'sent' => $sentCount,
                'failed' => $failedCount,
                'skipped' => $skippedCount,
                'status' => $finalStatus,
            ], $finalStatus === 'sent' ? 'Bulk message sent' : 'Bulk message completed with delivery failures');

        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            if ($bulkId !== null) {
                try {
                    $stmt = $this->db->prepare("UPDATE bulk_messages SET sent_count = ?, failed_count = ?, status = 'failed', sent_at = NOW() WHERE id = ? AND school_id = ?");
                    $stmt->execute([$sentCount, $failedCount, $bulkId, $user['school_id']]);
                } catch (Throwable $recoveryError) {
                    error_log('Unable to record bulk message failure: ' . get_class($recoveryError));
                }
            }
            error_log('Bulk message delivery failed: ' . get_class($e));
            return $this->error('Unable to complete bulk message delivery', 500);
        }
    }
    
    private function fetchRecipientsFromSelection($selection, $schoolId) {
        $recipients = [];
        
        // Handle string selection like "teachers" or "students"
        if (is_string($selection)) {
            $selection = ['type' => $selection];
        }
        
        $type = $selection['type'] ?? 'everyone';
        
        switch ($type) {
            case 'teachers':
                // Get all teachers - role_id 3 is typically teacher
                // Fallback to using user_roles where they have teacher role
                $sql = "SELECT u.id, u.first_name, u.last_name, u.email, u.phone, 'teacher' as type 
                        FROM users u 
                        INNER JOIN teachers t ON t.user_id = u.id
                        WHERE u.school_id = ?";
                $stmt = $this->db->prepare($sql);
                $stmt->execute([$schoolId]);
                $results = $stmt->fetchAll(\PDO::FETCH_ASSOC);
                if (empty($results)) {
                    // Fallback: try user_roles table with role_id
                    $sql = "SELECT u.id, u.first_name, u.last_name, u.email, u.phone, 'teacher' as type 
                            FROM users u 
                            INNER JOIN user_roles ur ON ur.user_id = u.id
                            WHERE ur.role_id = 3 AND u.school_id = ?";
                    $stmt = $this->db->prepare($sql);
                    $stmt->execute([$schoolId]);
                    $results = $stmt->fetchAll(\PDO::FETCH_ASSOC);
                }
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
                
            case 'students':
                // Get all students
                $sql = "SELECT u.id, u.first_name, u.last_name, u.email, u.phone, 'student' as type 
                        FROM users u 
                        INNER JOIN students s ON s.user_id = u.id 
                        WHERE s.school_id = ?";
                $stmt = $this->db->prepare($sql);
                $stmt->execute([$schoolId]);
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
            
            case 'everyone':
                // Get all students 
                $sql = "SELECT u.id, u.first_name, u.last_name, u.email, u.phone, 'student' as type 
                        FROM users u 
                        INNER JOIN students s ON s.user_id = u.id 
                        WHERE s.school_id = ?
                        UNION
                        SELECT u.id, u.first_name, u.last_name, u.email, u.phone, 'parent' as type 
                        FROM users u 
                        INNER JOIN user_roles ur ON ur.user_id = u.id
                        WHERE ur.role_id = 2 AND u.school_id = ?";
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
        
        $provider = 'twilio';
        $status = 'failed';
        $errorMessage = 'SMS provider is not configured';
        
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
                curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 10);
                curl_setopt($ch, CURLOPT_TIMEOUT, 30);
                
                $response = curl_exec($ch);
                $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
                $transportError = $response === false ? curl_error($ch) : '';
                curl_close($ch);
                
                if ($httpCode >= 200 && $httpCode < 300) {
                    $status = 'sent';
                } else {
                    $status = 'failed';
                    $errorMessage = $transportError !== '' ? 'SMS provider transport failed' : "SMS provider rejected delivery with HTTP {$httpCode}";
                }
            } catch (Throwable $e) {
                $status = 'failed';
                $errorMessage = 'SMS provider delivery failed';
            }
        }
        
        // Log to database
        $sql = "INSERT INTO sms_logs (school_id, bulk_message_id, recipient_phone, recipient_name, recipient_type, recipient_id, message, provider, status, error_message, sent_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $schoolId,
            $bulkId,
            $recipient['phone'] ?? null,
            $recipient['name'] ?? null,
            $recipient['type'] ?? 'other',
            $recipient['id'] ?? null,
            $this->processMessagePlaceholders($message, $recipient),
            $provider,
            $status,
            $errorMessage,
        ]);
        return $status === 'sent';
    }

    private function sendEmail($schoolId, $bulkId, $recipient, $subject, $body) {
        // Check for SMTP/SendGrid credentials
        $sendgridKey = getenv('SENDGRID_API_KEY');
        
        $provider = $sendgridKey ? 'sendgrid' : 'smtp';
        $status = 'failed';
        $errorMessage = 'Email provider is not configured';
        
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
                    'from' => ['email' => getenv('SMTP_FROM_EMAIL'), 'name' => getenv('SMTP_FROM_NAME') ?: 'Academixy'],
                    'subject' => $processedSubject,
                    'content' => [['type' => 'text/html', 'value' => nl2br(htmlspecialchars($processedBody, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'))]]
                ];
                
                $ch = curl_init($url);
                curl_setopt($ch, CURLOPT_POST, true);
                curl_setopt($ch, CURLOPT_POSTFIELDS, json_encode($data));
                curl_setopt($ch, CURLOPT_HTTPHEADER, [
                    'Authorization: Bearer ' . $sendgridKey,
                    'Content-Type: application/json'
                ]);
                curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
                curl_setopt($ch, CURLOPT_CONNECTTIMEOUT, 10);
                curl_setopt($ch, CURLOPT_TIMEOUT, 30);
                
                $response = curl_exec($ch);
                $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
                $transportError = $response === false ? curl_error($ch) : '';
                curl_close($ch);
                
                if ($httpCode >= 200 && $httpCode < 300) {
                    $provider = 'sendgrid';
                    $status = 'sent';
                } else {
                    $provider = 'sendgrid';
                    $status = 'failed';
                    $errorMessage = $transportError !== '' ? 'Email provider transport failed' : "Email provider rejected delivery with HTTP {$httpCode}";
                }
            } catch (Throwable $e) {
                $status = 'failed';
                $errorMessage = 'Email provider delivery failed';
            }
        } elseif (ProviderDisableGuard::channelReady('email') && !empty($recipient['email'])) {
            try {
                $result = getEmailService()->send($recipient['email'], $processedSubject, nl2br(htmlspecialchars($processedBody, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8')));
                $status = !empty($result['success']) ? 'sent' : 'failed';
                $errorMessage = $status === 'sent' ? null : 'SMTP delivery failed';
            } catch (Throwable $e) {
                $status = 'failed';
                $errorMessage = 'SMTP delivery failed';
            }
        }
        
        // Log to database
        $sql = "INSERT INTO email_logs (school_id, bulk_message_id, recipient_email, recipient_name, recipient_type, recipient_id, subject, body, provider, status, error_message, sent_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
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
        return $status === 'sent';
    }
    
    private function placeholderValues($recipient) {
        return [
            '{student_name}' => $recipient['name'] ?? '',
            '{parent_name}' => $recipient['name'] ?? '',
            '{name}' => $recipient['name'] ?? '',
            '{email}' => $recipient['email'] ?? '',
            '{phone}' => $recipient['phone'] ?? '',
            '{date}' => date('Y-m-d'),
            '{time}' => date('H:i'),
        ];
    }

    private function processMessagePlaceholders($message, $recipient) {
        $placeholders = $this->placeholderValues($recipient);
        return str_replace(array_keys($placeholders), array_values($placeholders), $message);
    }

    // Logs
    public function getSmsLogs($params = []) {
        $user = RBACMiddleware::requirePermission('communication.view');
        
        $page = max(1, isset($params['page']) ? (int)$params['page'] : 1);
        $limit = max(1, isset($params['limit']) ? min((int)$params['limit'], 100) : 50);
        $offset = ($page - 1) * $limit;
        $schoolId = (int)$user['school_id'];

        $where = "WHERE 1=1";
        $bindParams = [];

        $where .= " AND school_id = ?";
        $bindParams[] = $schoolId;

        $sql = "SELECT id, recipient_phone, recipient_name, message, provider, status, error_message, sent_at, delivered_at, created_at FROM sms_logs {$where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?";
        $bindParams[] = $limit;
        $bindParams[] = $offset;

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $logs = $stmt->fetchAll(\PDO::FETCH_ASSOC);

        return ApiResponse::wrap($logs, 'communications');
    }

    public function getEmailLogs($params = []) {
        $user = RBACMiddleware::requirePermission('communication.view');
        
        $page = max(1, isset($params['page']) ? (int)$params['page'] : 1);
        $limit = max(1, isset($params['limit']) ? min((int)$params['limit'], 100) : 50);
        $offset = ($page - 1) * $limit;
        $schoolId = (int)$user['school_id'];

        $where = "WHERE 1=1";
        $bindParams = [];

        $where .= " AND school_id = ?";
        $bindParams[] = $schoolId;

        $sql = "SELECT id, recipient_email, recipient_name, subject, body, provider, status, error_message, sent_at, opened_at, clicked_at, created_at FROM email_logs {$where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?";
        $bindParams[] = $limit;
        $bindParams[] = $offset;

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $logs = $stmt->fetchAll(\PDO::FETCH_ASSOC);

        return ApiResponse::wrap($logs, 'communications');
    }

    private function success($data, $message = 'Success') {
        http_response_code(200);
        return ['success' => true, 'message' => $message, 'data' => $data];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'message' => $message, 'data' => null];
    }

    private function generateCode() {
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
    }
}
