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

class CommunicationController {
    private $db;
    private ?bool $legacyTemplateCode = null;

    public function __construct() {
        $this->db = getDB();
    }

    // Templates
    public function getTemplates($id=null) {
        $actor=RBACMiddleware::requireSchoolPermission('templates.view');
        $code = $this->hasLegacyTemplateCode() ? ',template_code AS entity_code' : '';
        $sql = "SELECT id{$code},name,type,category,subject,content,content AS body,variables AS placeholders,IF(is_active,'active','inactive') AS status,created_at FROM message_templates WHERE school_id = ?".($id === null ? "" : " AND id = ?")." ORDER BY name";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($id === null ? [$actor['school_id']] : [$actor['school_id'],$id]);
        $templates = $stmt->fetchAll(\PDO::FETCH_ASSOC);
        
        foreach ($templates as &$row) {
            $row['placeholders'] = json_decode($row['placeholders'] ?: '[]', true);
        }

        return ApiResponse::wrap($templates, 'communications');
    }

    public function createTemplate($data) {
        $actor=RBACMiddleware::requireSchoolPermission('templates.create', true);
        $validated=$this->validateTemplate($data);if(isset($validated['error']))return $this->error($validated['error'],422);

        $legacyCode = $this->hasLegacyTemplateCode();
        $column = $legacyCode ? ', template_code' : '';
        $value = $legacyCode ? ', ?' : '';
        $sql = "INSERT INTO message_templates (school_id, name, type, category, subject, content, variables, is_active, created_by{$column})
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?{$value})";
        $variables = json_encode($validated['variables'],JSON_THROW_ON_ERROR);
        $params = [
            $actor['school_id'],
            $validated['name'],
            $validated['type'],
            $validated['category'],
            $validated['subject'],
            $validated['content'],
            $variables,
            $validated['status']==='active'?1:0,
            $actor['user_id'],
        ];
        if ($legacyCode) $params[] = $this->generateCode();
        $this->db->prepare($sql)->execute($params);

        return ApiResponse::wrap(['id' => $this->db->lastInsertId()], 'Template created');
    }

    private function hasLegacyTemplateCode(): bool
    {
        if ($this->legacyTemplateCode === null) {
            $query = $this->db->query("SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE()
                AND table_name='message_templates' AND column_name='template_code'");
            $this->legacyTemplateCode = (bool)$query->fetchColumn();
        }
        return $this->legacyTemplateCode;
    }

    public function updateTemplate($id,$data) {
        $actor=RBACMiddleware::requireSchoolPermission('templates.update', true);$validated=$this->validateTemplate($data);if(isset($validated['error']))return $this->error($validated['error'],422);
        $q=$this->db->prepare('UPDATE message_templates SET name=?,type=?,category=?,subject=?,content=?,variables=?,is_active=?,updated_at=NOW() WHERE id=? AND school_id=?');
        $q->execute([$validated['name'],$validated['type'],$validated['category'],$validated['subject'],$validated['content'],json_encode($validated['variables'],JSON_THROW_ON_ERROR),$validated['status']==='active'?1:0,$id,$actor['school_id']]);
        return $q->rowCount()?ApiResponse::success(['id'=>(int)$id],'Template updated'):$this->error('Template not found',404);
    }

    public function deleteTemplate($id) {
        $actor=RBACMiddleware::requireSchoolPermission('templates.delete', true);$q=$this->db->prepare('DELETE FROM message_templates WHERE id=? AND school_id=?');$q->execute([$id,$actor['school_id']]);
        return $q->rowCount()?ApiResponse::success(null,'Template deleted'):$this->error('Template not found',404);
    }

    public function placeholderCatalog() {RBACMiddleware::requireSchoolPermission('templates.view');return ApiResponse::success(array_map(fn($name)=>['name'=>$name,'token'=>'{'.$name.'}'],$this->placeholderNames()));}

    public function deliveryStatus() {RBACMiddleware::requireSchoolPermission('communication.view');return ApiResponse::success(ProviderDisableGuard::deliveryReadiness());}

    private function placeholderNames(): array {return MessageTemplateValidator::placeholders();}

    private function validateTemplate(array $data): array {
        return MessageTemplateValidator::validate($data);
    }

    // Get school-owned, contact-consented recipient options.
    public function getRecipientOptions($params = []) {
        $user = RBACMiddleware::requireSchoolPermission('campaigns.send');
        $schoolId = (int)$user['school_id'];
        
        $classesSql = "SELECT c.id, c.name, c.grade, COUNT(contacts.id) as student_count
                       FROM classes c 
                       LEFT JOIN students s ON s.class_id = c.id AND s.school_id = c.school_id
                       LEFT JOIN contacts ON contacts.school_id = c.school_id AND contacts.source_type = 'student'
                            AND contacts.source_id = s.id AND contacts.source_active = TRUE AND contacts.is_opted_out = FALSE
                       WHERE c.school_id = ? 
                       GROUP BY c.id, c.name, c.grade 
                       ORDER BY c.grade, c.name";
        $stmt = $this->db->prepare($classesSql);
        $stmt->execute([$schoolId]);
        $classes = $stmt->fetchAll(\PDO::FETCH_ASSOC);
        $gradeCounts = [];
        foreach ($classes as $class) {
            $grade = (string)($class['grade'] ?? '');
            if ($grade !== '') $gradeCounts[$grade] = ($gradeCounts[$grade] ?? 0) + (int)$class['student_count'];
        }
        $grades = array_map(fn($grade, $count) => ['grade' => $grade, 'count' => $count], array_keys($gradeCounts), array_values($gradeCounts));
        
        $recipients = $this->activeContactRecipients($schoolId, ['student', 'parent', 'teacher', 'staff']);
        
        return ApiResponse::wrap(['grades' => $grades,
            'classes' => $classes,
            'recipients' => $recipients,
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
            if (array_key_exists('recipients', $data)) return $this->error('Recipient contact details must be resolved by the server', 422);
            $recipientIds = $data['recipient_ids'] ?? [];
            if (!is_array($recipientIds)) return $this->error('Recipient IDs must be an array', 422);
            try {
                $recipients = $recipientIds
                    ? $this->resolveRecipientIds($recipientIds, $schoolId)
                    : $this->fetchRecipientsFromSelection($data['recipient_selection'] ?? [], $schoolId);
            } catch (InvalidArgumentException $error) {
                return $this->error($error->getMessage(), 422);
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
    
    private function fetchRecipientsFromSelection($selection, int $schoolId): array {
        if (is_string($selection)) $selection = ['type' => $selection];
        if (!is_array($selection)) throw new InvalidArgumentException('Recipient selection must be an object');
        $type = (string)($selection['type'] ?? 'everyone');
        if ($type === 'everyone') return $this->activeContactRecipients($schoolId, ['student', 'parent', 'teacher', 'staff']);
        $typeMap = ['students' => 'student', 'parents' => 'parent', 'teachers' => 'teacher', 'staff' => 'staff'];
        if (isset($typeMap[$type])) return $this->activeContactRecipients($schoolId, [$typeMap[$type]]);
        if (!in_array($type, ['grade', 'class'], true)) throw new InvalidArgumentException('Unsupported recipient selection');

        $values = $selection[$type === 'grade' ? 'grades' : 'classes'] ?? [];
        if (!is_array($values) || !$values || count($values) > 100) throw new InvalidArgumentException('Recipient selection is empty or too large');
        if ($type === 'class') {
            foreach ($values as $value) if (!is_scalar($value) || !ctype_digit((string)$value) || (int)$value < 1) throw new InvalidArgumentException('Invalid class selection');
            $values = array_values(array_unique(array_map('intval', $values)));
        } else {
            foreach ($values as $value) if (!is_scalar($value) || trim((string)$value) === '' || mb_strlen((string)$value) > 50) throw new InvalidArgumentException('Invalid grade selection');
            $values = array_values(array_unique(array_map(fn($value) => trim((string)$value), $values)));
        }
        $placeholders = implode(',', array_fill(0, count($values), '?'));
        $field = $type === 'grade' ? 'classes.grade' : 'students.class_id';
        $sql = "SELECT contacts.id,TRIM(CONCAT(contacts.first_name,' ',COALESCE(contacts.last_name,''))) AS name,contacts.email,contacts.phone,'student' AS type
                FROM contacts
                JOIN students ON contacts.source_type='student' AND contacts.source_id=students.id AND students.school_id=contacts.school_id
                LEFT JOIN classes ON classes.id=students.class_id AND classes.school_id=students.school_id
                WHERE contacts.school_id=? AND contacts.source_active=TRUE AND contacts.is_opted_out=FALSE AND {$field} IN ({$placeholders})
                ORDER BY contacts.last_name,contacts.first_name";
        $stmt = $this->db->prepare($sql);
        $stmt->execute(array_merge([$schoolId], $values));
        return $stmt->fetchAll(\PDO::FETCH_ASSOC);
    }

    private function resolveRecipientIds(array $recipientIds, int $schoolId): array {
        if (count($recipientIds) > 1000) throw new InvalidArgumentException('Recipient selection exceeds 1000 contacts');
        $ids = [];
        foreach ($recipientIds as $value) {
            if (!is_scalar($value) || !ctype_digit((string)$value) || (int)$value < 1) throw new InvalidArgumentException('Invalid recipient selection');
            $ids[] = (int)$value;
        }
        $ids = array_values(array_unique($ids));
        if (!$ids) return [];
        $placeholders = implode(',', array_fill(0, count($ids), '?'));
        $rows = $this->activeContactRecipients($schoolId, [], " AND id IN ({$placeholders})", $ids);
        $byId = [];
        foreach ($rows as $row) $byId[(int)$row['id']] = $row;
        if (count($byId) !== count($ids)) throw new InvalidArgumentException('One or more recipients are unavailable');
        return array_map(fn($id) => $byId[$id], $ids);
    }

    private function activeContactRecipients(int $schoolId, array $sourceTypes = [], string $extraSql = '', array $extraParams = []): array {
        $params = [$schoolId];
        $sourceSql = '';
        if ($sourceTypes) {
            $sourceSql = ' AND source_type IN (' . implode(',', array_fill(0, count($sourceTypes), '?')) . ')';
            $params = array_merge($params, $sourceTypes);
        }
        $sql = "SELECT id,TRIM(CONCAT(first_name,' ',COALESCE(last_name,''))) AS name,email,phone,
                       CASE WHEN source_type IN ('student','parent','teacher','staff') THEN source_type ELSE 'other' END AS type
                FROM contacts
                WHERE school_id=? AND source_active=TRUE AND is_opted_out=FALSE{$sourceSql}{$extraSql}
                ORDER BY last_name,first_name";
        $stmt = $this->db->prepare($sql);
        $stmt->execute(array_merge($params, $extraParams));
        return $stmt->fetchAll(\PDO::FETCH_ASSOC);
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
                require_once __DIR__ . '/../config/email.php';
                $result = getEmailService()->send($recipient['email'], $processedSubject, nl2br(htmlspecialchars($processedBody, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8')));
                $status = !empty($result['success']) && !empty($result['delivered']) ? 'sent' : 'failed';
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
        $user = RBACMiddleware::requireSchoolPermission('communication.view');
        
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
        $user = RBACMiddleware::requireSchoolPermission('communication.view');
        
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
