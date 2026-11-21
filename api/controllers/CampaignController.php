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

    public function __construct() {
        ModuleScope::current();
        $this->db = Database::getInstance()->getConnection();
    }

    /**
     * Create new campaign
     * POST /api/campaigns
     */
    public function createCampaign($data) {
        if (!isset($data['school_id'], $data['campaign_type'], $data['name'], $data['message'])) {
            return $this->apiError('Missing required fields', 400);
        }

        try {
            $this->db->beginTransaction();

            $stmt = $this->db->prepare("
                INSERT INTO campaigns
                (school_id, campaign_type, name, subject, message, template_id, 
                 sender_name, sender_email, sender_phone, status, created_by, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'draft', ?, NOW())
            ");

            $stmt->execute([
                $data['school_id'],
                $data['campaign_type'],
                $data['name'],
                $data['subject'] ?? null,
                $data['message'],
                $data['template_id'] ?? null,
                $data['sender_name'] ?? null,
                $data['sender_email'] ?? null,
                $data['sender_phone'] ?? null,
                $data['created_by'] ?? null
            ]);

            $campaign_id = $this->db->lastInsertId();

            // Add recipient groups if provided
            if (isset($data['group_ids']) && is_array($data['group_ids'])) {
                foreach ($data['group_ids'] as $group_id) {
                    $group_stmt = $this->db->prepare("
                        INSERT INTO campaign_groups (campaign_id, group_id, added_at)
                        VALUES (?, ?, NOW())
                    ");
                    $group_stmt->execute([$campaign_id, $group_id]);
                }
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
            WHERE c.id = ?
            GROUP BY c.id
        ");

        $stmt->execute([$campaign_id]);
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
            $campaign_stmt = $this->db->prepare("SELECT * FROM campaigns WHERE id = ?");
            $campaign_stmt->execute([$campaign_id]);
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
                WHERE cg.campaign_id = ? AND c.is_opted_out = FALSE AND c.school_id = " . (int)ModuleScope::current()['school_id'] . "
            ");
            $groups_stmt->execute([$campaign_id]);
            $contacts = $groups_stmt->fetchAll(PDO::FETCH_ASSOC);

            if (empty($contacts)) {
                return $this->apiError('No contacts found for selected groups', 400);
            }

            // Add recipients
            $insert_stmt = $this->db->prepare("
                INSERT INTO campaign_recipients 
                (campaign_id, contact_id, phone_number, email_address, status, created_at)
                VALUES (?, ?, ?, ?, 'pending', NOW())
            ");

            foreach ($contacts as $contact) {
                $insert_stmt->execute([
                    $campaign_id,
                    $contact['id'],
                    $contact['phone'],
                    $contact['email']
                ]);
            }

            // Update campaign recipient count
            $update_stmt = $this->db->prepare("
                UPDATE campaigns
                SET recipient_count = ?, updated_at = NOW()
                WHERE id = ?
            ");
            $update_stmt->execute([count($contacts), $campaign_id]);

            $this->db->commit();

            return $this->apiResponse([
                'recipients_count' => count($contacts),
                'message' => count($contacts) . ' recipients prepared'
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

            if ($schedule_time) {
                // Schedule for later
                $stmt = $this->db->prepare("
                    UPDATE campaigns
                    SET status = 'scheduled', scheduled_at = FROM_UNIXTIME(?), updated_at = NOW()
                    WHERE id = ?
                ");
                $stmt->execute([$schedule_time / 1000, $campaign_id]);

                $this->db->commit();
                return $this->apiResponse(['message' => 'Campaign scheduled successfully']);
            } else {
                // Send immediately
                $campaign_stmt = $this->db->prepare("SELECT * FROM campaigns WHERE id = ?");
                $campaign_stmt->execute([$campaign_id]);
                $campaign = $campaign_stmt->fetch(PDO::FETCH_ASSOC);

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
                    WHERE id = ?
                ");
                $status_stmt->execute([$campaign_id]);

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
        $stmt = $this->db->prepare("
            UPDATE campaign_recipients
            SET status = ?, 
                sent_at = CASE WHEN ? = 'sent' THEN NOW() ELSE sent_at END,
                opened_at = CASE WHEN ? = 'opened' THEN NOW() ELSE opened_at END,
                clicked_at = CASE WHEN ? = 'clicked' THEN NOW() ELSE clicked_at END,
                updated_at = NOW()
            WHERE campaign_id = ? AND contact_id = ?
        ");

        $stmt->execute([$status, $status, $status, $status, $campaign_id, $contact_id]);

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
            WHERE c.id = ?
        ");

        $stmt->execute([$campaign_id]);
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
        $stmt = $this->db->prepare("DELETE FROM campaigns WHERE id = ?");
        $stmt->execute([$campaign_id]);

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
