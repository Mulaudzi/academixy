<?php
/**
 * CampaignController - Manage SMS and Email campaigns
 */

require_once __DIR__ . '/../config/config.php';
require_once __DIR__ . '/../middleware/ModuleScope.php';

class CampaignController {
    private $db;
    private $campaigns_table = 'campaigns';
    private $recipients_table = 'campaign_recipients';
    private $contact_groups_table = 'contact_groups';
    private $contact_group_members_table = 'contact_group_members';
    private array $actor;

    public function __construct() {
        $this->actor = ModuleScope::current();
        $this->db = Database::getInstance()->getConnection();
    }

    private function schoolId(): int {
        return (int)$this->actor['school_id'];
    }

    private function validateCampaign(array $data): array {
        $type = trim((string)($data['campaign_type'] ?? ''));
        $name = trim((string)($data['name'] ?? ''));
        $subject = trim((string)($data['subject'] ?? ''));
        $message = trim((string)($data['message'] ?? ''));
        $groups = array_values(array_unique(array_map('intval', (array)($data['group_ids'] ?? []))));
        if (!in_array($type, ['sms', 'email', 'both'], true)) throw new InvalidArgumentException('Campaign type is invalid');
        if ($name === '' || strlen($name) > 255) throw new InvalidArgumentException('Campaign name must be between 1 and 255 characters');
        if ($message === '' || strlen($message) > 100000) throw new InvalidArgumentException('Campaign message must be between 1 and 100000 characters');
        if (in_array($type, ['email', 'both'], true) && ($subject === '' || strlen($subject) > 500)) throw new InvalidArgumentException('Email subject must be between 1 and 500 characters');
        if (!$groups || in_array(0, $groups, true)) throw new InvalidArgumentException('At least one valid contact group is required');
        return compact('type', 'name', 'subject', 'message', 'groups');
    }

    /**
     * Create new campaign
     * POST /api/campaigns
     */
    public function createCampaign($data) {
        try { $campaign = $this->validateCampaign($data); }
        catch (InvalidArgumentException $e) { return $this->apiError($e->getMessage(), 422); }

        try {
            $this->db->beginTransaction();

            $stmt = $this->db->prepare("
                INSERT INTO campaigns
                (school_id, campaign_type, name, subject, message, template_id, 
                 sender_name, sender_email, sender_phone, status, created_by, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, NOW())
            ");

            $stmt->execute([
                $this->schoolId(),
                $campaign['type'],
                $campaign['name'],
                $campaign['subject'] ?: null,
                $campaign['message'],
                $data['template_id'] ?? null,
                $data['sender_name'] ?? null,
                $data['sender_email'] ?? null,
                $data['sender_phone'] ?? null,
                $this->actor['user_id']
            ]);

            $campaign_id = $this->db->lastInsertId();

            // Add recipient groups if provided
            foreach ($campaign['groups'] as $group_id) {
                    $group_stmt = $this->db->prepare("
                        INSERT INTO campaign_groups (campaign_id, group_id, added_at)
                        SELECT ?, cg.id, NOW() FROM contact_groups cg
                        WHERE cg.id = ? AND cg.school_id = ?
                    ");
                    $group_stmt->execute([$campaign_id, $group_id, $this->schoolId()]);
                    if ($group_stmt->rowCount() !== 1) throw new InvalidArgumentException('Contact group is not available');
            }

            $this->db->commit();

            return $this->apiResponse([
                'id' => $campaign_id,
                'message' => 'Campaign created successfully'
            ], 201);
        } catch (Exception $e) {
            $this->db->rollBack();
            return $this->apiError($e->getMessage(), 500);
        }
    }

    /**
     * Get campaigns for school
     * GET /api/campaigns?school_id=1&status=sent
     */
    public function getCampaigns($school_id, $status = null) {
        $school_id = $this->schoolId();
        if ($status !== null && !in_array($status, ['draft','scheduled','sending','sent','failed','paused'], true)) {
            return $this->apiError('Campaign status is invalid', 422);
        }
        $query = "SELECT * FROM " . $this->campaigns_table . " WHERE school_id = ?";
        $params = [$school_id];

        if ($status) {
            $query .= " AND status = ?";
            $params[] = $status;
        }

        $query .= " ORDER BY created_at DESC";

        $stmt = $this->db->prepare($query);
        $stmt->execute($params);

        return $this->apiResponse([
            'campaigns' => $stmt->fetchAll(PDO::FETCH_ASSOC)
        ]);
    }

    /**
     * Get campaign details with recipients
     * GET /api/campaigns/{id}
     */
    public function getCampaignDetails($campaign_id) {
        $stmt = $this->db->prepare("
            SELECT c.*, 
                   COUNT(DISTINCT cr.id) as total_recipients,
                   SUM(CASE WHEN cr.status = 'sent' THEN 1 ELSE 0 END) as sent_count,
                   SUM(CASE WHEN cr.status = 'failed' THEN 1 ELSE 0 END) as failed_count
            FROM campaigns c
            LEFT JOIN campaign_recipients cr ON c.id = cr.campaign_id
            WHERE c.id = ? AND c.school_id = ?
            GROUP BY c.id
        ");

        $stmt->execute([$campaign_id, $this->schoolId()]);
        $campaign = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$campaign) {
            return $this->apiError('Campaign not found', 404);
        }

        // Get recipients
        $recipients_stmt = $this->db->prepare("
            SELECT * FROM campaign_recipients 
            WHERE campaign_id = ?
            ORDER BY created_at DESC
        ");
        $recipients_stmt->execute([$campaign_id]);

        return $this->apiResponse([
            'campaign' => $campaign,
            'recipients' => $recipients_stmt->fetchAll(PDO::FETCH_ASSOC)
        ]);
    }

    /**
     * Add recipients to campaign from groups
     * POST /api/campaigns/{id}/prepare-recipients
     */
    public function prepareRecipients($campaign_id) {
        try {
            $this->db->beginTransaction();

            // Get campaign
            $campaign_stmt = $this->db->prepare("SELECT * FROM campaigns WHERE id = ? AND school_id = ? AND status = 'draft' FOR UPDATE");
            $campaign_stmt->execute([$campaign_id, $this->schoolId()]);
            $campaign = $campaign_stmt->fetch(PDO::FETCH_ASSOC);

            if (!$campaign) {
                return $this->apiError('Campaign not found', 404);
            }

            // Get contacts from assigned groups
            $groups_stmt = $this->db->prepare("
                SELECT DISTINCT c.id, c.first_name, c.email, c.phone, c.contact_type
                FROM contacts c
                JOIN contact_group_members cgm ON c.id = cgm.contact_id
                JOIN campaign_groups cg ON cgm.group_id = cg.group_id
                WHERE cg.campaign_id = ? AND c.is_opted_out = FALSE AND c.school_id = ?
                  AND ((? = 'sms' AND c.phone IS NOT NULL AND c.phone <> '')
                    OR (? = 'email' AND c.email IS NOT NULL AND c.email <> '')
                    OR (? = 'both' AND ((c.phone IS NOT NULL AND c.phone <> '') OR (c.email IS NOT NULL AND c.email <> ''))))
            ");
            $groups_stmt->execute([$campaign_id, $this->schoolId(), $campaign['campaign_type'], $campaign['campaign_type'], $campaign['campaign_type']]);
            $contacts = $groups_stmt->fetchAll(PDO::FETCH_ASSOC);

            if (empty($contacts)) {
                return $this->apiError('No contacts found for selected groups', 400);
            }

            // Add recipients
            $insert_stmt = $this->db->prepare("
                INSERT INTO campaign_recipients
                (campaign_id, contact_id, phone_number, email_address, status, created_at)
                SELECT ?, ?, ?, ?, 'pending', NOW()
                WHERE NOT EXISTS (
                    SELECT 1 FROM campaign_recipients WHERE campaign_id = ? AND contact_id = ?
                )
            ");

            foreach ($contacts as $contact) {
                $insert_stmt->execute([
                    $campaign_id,
                    $contact['id'],
                    $contact['phone'],
                    $contact['email'],
                    $campaign_id,
                    $contact['id']
                ]);
            }

            $count_stmt = $this->db->prepare("SELECT COUNT(*) FROM campaign_recipients WHERE campaign_id = ?");
            $count_stmt->execute([$campaign_id]);
            $recipient_count = (int)$count_stmt->fetchColumn();

            // Update campaign recipient count
            $update_stmt = $this->db->prepare("
                UPDATE campaigns
                SET recipient_count = ?, updated_at = NOW()
                WHERE id = ? AND school_id = ? AND status = 'draft'
            ");
            $update_stmt->execute([$recipient_count, $campaign_id, $this->schoolId()]);

            $this->db->commit();

            return $this->apiResponse([
                'recipients_count' => $recipient_count,
                'message' => $recipient_count . ' recipients prepared'
            ]);
        } catch (Exception $e) {
            $this->db->rollBack();
            return $this->apiError($e->getMessage(), 500);
        }
    }

    /**
     * Send campaign (schedule or send immediately)
     * POST /api/campaigns/{id}/send
     */
    public function sendCampaign($campaign_id, $schedule_time = null) {
        try {
            $this->db->beginTransaction();

            $campaign_stmt = $this->db->prepare("SELECT id, status FROM campaigns WHERE id = ? AND school_id = ? FOR UPDATE");
            $campaign_stmt->execute([$campaign_id, $this->schoolId()]);
            $campaign = $campaign_stmt->fetch(PDO::FETCH_ASSOC);
            if (!$campaign) return $this->apiError('Campaign not found', 404);
            if ($campaign['status'] !== 'draft') return $this->apiError('Only draft campaigns can be queued or scheduled', 409);

            $pending_stmt = $this->db->prepare("SELECT COUNT(*) FROM campaign_recipients WHERE campaign_id = ? AND status = 'pending'");
            $pending_stmt->execute([$campaign_id]);
            if ((int)$pending_stmt->fetchColumn() === 0) return $this->apiError('No pending recipients', 400);

            if ($schedule_time) {
                if (!is_numeric($schedule_time) || (int)$schedule_time <= (time() * 1000)) return $this->apiError('Schedule time must be in the future', 422);
                // Schedule for later
                $stmt = $this->db->prepare("
                    UPDATE campaigns
                    SET status = 'scheduled', scheduled_at = FROM_UNIXTIME(?), updated_at = NOW()
                    WHERE id = ? AND school_id = ? AND status = 'draft'
                ");
                $stmt->execute([(int)$schedule_time / 1000, $campaign_id, $this->schoolId()]);

                $this->db->commit();
                return $this->apiResponse(['message' => 'Campaign scheduled successfully']);
            } else {
                // Send immediately
                // Get recipients
                $recipients_stmt = $this->db->prepare("
                    SELECT * FROM campaign_recipients
                    WHERE campaign_id = ? AND status = 'pending'
                ");
                $recipients_stmt->execute([$campaign_id]);
                $recipients = $recipients_stmt->fetchAll(PDO::FETCH_ASSOC);

                if (empty($recipients)) {
                    return $this->apiError('No pending recipients', 400);
                }

                // Update campaign status
                $status_stmt = $this->db->prepare("
                    UPDATE campaigns
                    SET status = 'sending', updated_at = NOW()
                    WHERE id = ? AND school_id = ? AND status = 'draft'
                ");
                $status_stmt->execute([$campaign_id, $this->schoolId()]);

                $this->db->commit();

                // Queue for background processing
                return $this->apiResponse([
                    'message' => 'Campaign queued for sending',
                    'recipients_count' => count($recipients),
                    'campaign_id' => $campaign_id
                ]);
            }
        } catch (Exception $e) {
            $this->db->rollBack();
            return $this->apiError($e->getMessage(), 500);
        }
    }

    /**
     * Process campaign recipient status update
     * POST /api/campaigns/recipients/update-status
     */
    public function updateRecipientStatus($campaign_id, $contact_id, $status, $metadata = []) {
        if (!in_array($status, ['pending','sent','failed','bounced','opened','clicked'], true)) return $this->apiError('Recipient status is invalid', 422);
        $stmt = $this->db->prepare("
            UPDATE campaign_recipients cr
            JOIN campaigns c ON c.id = cr.campaign_id
            SET cr.status = ?,
                cr.sent_at = CASE WHEN ? = 'sent' THEN NOW() ELSE cr.sent_at END,
                cr.opened_at = CASE WHEN ? = 'opened' THEN NOW() ELSE cr.opened_at END,
                cr.clicked_at = CASE WHEN ? = 'clicked' THEN NOW() ELSE cr.clicked_at END,
                cr.updated_at = NOW()
            WHERE cr.campaign_id = ? AND cr.contact_id = ? AND c.school_id = ?
        ");

        $stmt->execute([$status, $status, $status, $status, $campaign_id, $contact_id, $this->schoolId()]);

        return $this->apiResponse(['message' => 'Recipient status updated']);
    }

    /**
     * Get campaign analytics
     * GET /api/campaigns/{id}/analytics
     */
    public function getCampaignAnalytics($campaign_id) {
        $stmt = $this->db->prepare("
            SELECT 
                c.id,
                c.name,
                c.campaign_type,
                c.status,
                c.recipient_count,
                c.sent_count,
                c.failed_count,
                c.opened_count,
                c.clicked_count,
                ROUND((c.sent_count / NULLIF(c.recipient_count, 0) * 100), 2) as send_rate,
                ROUND((c.opened_count / NULLIF(c.sent_count, 0) * 100), 2) as open_rate,
                ROUND((c.clicked_count / NULLIF(c.sent_count, 0) * 100), 2) as click_rate,
                c.sms_credits_used,
                c.email_credits_used,
                c.cost_total,
                c.created_at,
                c.sent_at
            FROM campaigns c
            WHERE c.id = ? AND c.school_id = ?
        ");

        $stmt->execute([$campaign_id, $this->schoolId()]);
        $analytics = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$analytics) {
            return $this->apiError('Campaign not found', 404);
        }

        return $this->apiResponse(['analytics' => $analytics]);
    }

    /**
     * Delete campaign
     * DELETE /api/campaigns/{id}
     */
    public function deleteCampaign($campaign_id) {
        $stmt = $this->db->prepare("DELETE FROM campaigns WHERE id = ? AND school_id = ? AND status = 'draft'");
        $stmt->execute([$campaign_id, $this->schoolId()]);
        if ($stmt->rowCount() !== 1) return $this->apiError('Campaign draft not found', 404);

        return $this->apiResponse(['message' => 'Campaign deleted']);
    }

    // Helper methods
    private function apiResponse($data, $status = 200) {
        http_response_code($status);
        return ['success'=>true,'message'=>'Success','data'=>$data];
    }

    private function apiError($message, $status = 400) {
        if ($this->db->inTransaction()) $this->db->rollBack();
        http_response_code($status);
        return ['success'=>false,'message'=>$status>=500?'Unable to complete this request':$message,'data'=>null];
    }
}
