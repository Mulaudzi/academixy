<?php
/**
 * CreditController - Manage SMS and Email credits
 * Pricing: SMS = R0.25 per SMS, Email = R0.10 per email
 */

require_once __DIR__ . '/../config/config.php';
require_once __DIR__ . '/../middleware/ModuleScope.php';

class CreditController {
    private $db;
    private $sms_rate = 0.25;      // R0.25 per SMS
    private $email_rate = 0.10;    // R0.10 per email

    public function __construct() {
        ModuleScope::current();
        $this->db = Database::getInstance()->getConnection();
    }

    /**
     * Get credit balance for school
     * GET /api/credits/balance?school_id=1
     */
    public function getBalance($school_id) {
        $stmt = $this->db->prepare("
            SELECT 
                id,
                school_id,
                sms_balance,
                email_balance,
                sms_used,
                email_used,
                total_spent,
                last_purchase_date,
                last_usage_date,
                (sms_balance * ?) as sms_value,
                (email_balance * ?) as email_value,
                ((sms_balance * ?) + (email_balance * ?)) as total_balance_value
            FROM credit_balance
            WHERE school_id = ?
        ");

        $stmt->execute([$this->sms_rate, $this->email_rate, $this->sms_rate, $this->email_rate, $school_id]);
        $balance = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$balance) {
            // Initialize balance if doesn't exist
            return $this->initializeBalance($school_id);
        }

        return $this->apiResponse(['balance' => $balance]);
    }

    /**
     * Purchase credit package
     * POST /api/credits/purchase
     * Data: {school_id, sms_credits, email_credits, payment_reference, payment_method}
     */
    public function purchaseCredits($data) {
        if (!isset($data['school_id'])) {
            return $this->apiError('school_id required', 400);
        }

        $sms_credits = $data['sms_credits'] ?? 0;
        $email_credits = $data['email_credits'] ?? 0;

        if ($sms_credits <= 0 && $email_credits <= 0) {
            return $this->apiError('At least one credit type must be purchased', 400);
        }

        $cost = ($sms_credits * $this->sms_rate) + ($email_credits * $this->email_rate);

        try {
            $this->db->beginTransaction();

            // Record purchase
            $stmt = $this->db->prepare("
                INSERT INTO credit_packages
                (school_id, type, sms_credits, email_credits, amount_paid, payment_reference, payment_method, purchase_date)
                VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
            ");

            $stmt->execute([
                $data['school_id'],
                ($sms_credits > 0 && $email_credits > 0) ? 'both' : ($sms_credits > 0 ? 'sms' : 'email'),
                $sms_credits,
                $email_credits,
                $cost,
                $data['payment_reference'] ?? null,
                $data['payment_method'] ?? 'paystack'
            ]);

            $package_id = $this->db->lastInsertId();

            // Update balance
            $balance_stmt = $this->db->prepare("
                INSERT INTO credit_balance (school_id, sms_balance, email_balance, total_spent, last_purchase_date)
                VALUES (?, ?, ?, ?, NOW())
                ON DUPLICATE KEY UPDATE
                    sms_balance = sms_balance + VALUES(sms_balance),
                    email_balance = email_balance + VALUES(email_balance),
                    total_spent = total_spent + ?,
                    last_purchase_date = NOW()
            ");

            $balance_stmt->execute([
                $data['school_id'],
                $sms_credits,
                $email_credits,
                $cost,
                $cost
            ]);

            // Record transaction
            $trans_stmt = $this->db->prepare("
                INSERT INTO credit_transactions
                (school_id, transaction_type, credits_type, credits_amount, cost, reference_id, reference_type, description, created_by)
                VALUES (?, 'purchase', ?, ?, ?, ?, 'package', ?, ?)
            ");

            // Log both SMS and email if both were purchased
            if ($sms_credits > 0) {
                $trans_stmt->execute([
                    $data['school_id'],
                    'sms',
                    $sms_credits,
                    $sms_credits * $this->sms_rate,
                    $package_id,
                    "SMS credit purchase: $sms_credits credits",
                    $data['created_by'] ?? null
                ]);
            }

            if ($email_credits > 0) {
                $trans_stmt->execute([
                    $data['school_id'],
                    'email',
                    $email_credits,
                    $email_credits * $this->email_rate,
                    $package_id,
                    "Email credit purchase: $email_credits credits",
                    $data['created_by'] ?? null
                ]);
            }

            $this->db->commit();

            return $this->apiResponse([
                'package_id' => $package_id,
                'cost' => $cost,
                'sms_credits' => $sms_credits,
                'email_credits' => $email_credits,
                'message' => 'Credits purchased successfully'
            ], 201);
        } catch (Exception $e) {
            $this->db->rollBack();
            return $this->apiError($e->getMessage(), 500);
        }
    }

    /**
     * Deduct credits after campaign sent
     * POST /api/credits/deduct
     */
    public function deductCredits($school_id, $sms_count, $email_count, $reference_id, $reference_type = 'campaign') {
        try {
            $this->db->beginTransaction();

            // Check balance
            $balance_stmt = $this->db->prepare("SELECT sms_balance, email_balance FROM credit_balance WHERE school_id = ?");
            $balance_stmt->execute([$school_id]);
            $balance = $balance_stmt->fetch(PDO::FETCH_ASSOC);

            if (!$balance) {
                return $this->apiError('No credit balance found', 404);
            }

            if ($balance['sms_balance'] < $sms_count || $balance['email_balance'] < $email_count) {
                return $this->apiError('Insufficient credits', 400);
            }

            // Deduct credits
            $deduct_stmt = $this->db->prepare("
                UPDATE credit_balance
                SET sms_balance = sms_balance - ?,
                    email_balance = email_balance - ?,
                    sms_used = sms_used + ?,
                    email_used = email_used + ?,
                    last_usage_date = NOW()
                WHERE school_id = ?
            ");

            $deduct_stmt->execute([$sms_count, $email_count, $sms_count, $email_count, $school_id]);

            // Record transaction
            if ($sms_count > 0) {
                $trans_stmt = $this->db->prepare("
                    INSERT INTO credit_transactions
                    (school_id, transaction_type, credits_type, credits_amount, cost, reference_id, reference_type, description)
                    VALUES (?, 'usage', 'sms', ?, ?, ?, ?, ?)
                ");

                $trans_stmt->execute([
                    $school_id,
                    $sms_count,
                    $sms_count * $this->sms_rate,
                    $reference_id,
                    $reference_type,
                    "Used $sms_count SMS credits for $reference_type #$reference_id"
                ]);
            }

            if ($email_count > 0) {
                $trans_stmt = $this->db->prepare("
                    INSERT INTO credit_transactions
                    (school_id, transaction_type, credits_type, credits_amount, cost, reference_id, reference_type, description)
                    VALUES (?, 'usage', 'email', ?, ?, ?, ?, ?)
                ");

                $trans_stmt->execute([
                    $school_id,
                    $email_count,
                    $email_count * $this->email_rate,
                    $reference_id,
                    $reference_type,
                    "Used $email_count email credits for $reference_type #$reference_id"
                ]);
            }

            $this->db->commit();

            return $this->apiResponse([
                'sms_deducted' => $sms_count,
                'email_deducted' => $email_count,
                'message' => 'Credits deducted successfully'
            ]);
        } catch (Exception $e) {
            $this->db->rollBack();
            return $this->apiError($e->getMessage(), 500);
        }
    }

    /**
     * Get transaction history
     * GET /api/credits/transactions?school_id=1&type=purchase
     */
    public function getTransactions($school_id, $type = null, $limit = 50) {
        $query = "SELECT * FROM credit_transactions WHERE school_id = ?";
        $params = [$school_id];

        if ($type) {
            $query .= " AND transaction_type = ?";
            $params[] = $type;
        }

        $query .= " ORDER BY created_at DESC LIMIT ?";
        $params[] = $limit;

        $stmt = $this->db->prepare($query);
        $stmt->execute($params);

        return $this->apiResponse([
            'transactions' => $stmt->fetchAll(PDO::FETCH_ASSOC)
        ]);
    }

    /**
     * Get credit usage report
     * GET /api/credits/usage-report?school_id=1
     */
    public function getUsageReport($school_id, $start_date = null, $end_date = null) {
        $query = "
            SELECT 
                DATE(created_at) as date,
                credits_type,
                transaction_type,
                SUM(credits_amount) as total_credits,
                SUM(cost) as total_cost,
                COUNT(*) as transaction_count
            FROM credit_transactions
            WHERE school_id = ?
        ";

        $params = [$school_id];

        if ($start_date) {
            $query .= " AND DATE(created_at) >= ?";
            $params[] = $start_date;
        }

        if ($end_date) {
            $query .= " AND DATE(created_at) <= ?";
            $params[] = $end_date;
        }

        $query .= " GROUP BY DATE(created_at), credits_type, transaction_type
                   ORDER BY DATE(created_at) DESC";

        $stmt = $this->db->prepare($query);
        $stmt->execute($params);

        return $this->apiResponse([
            'usage_report' => $stmt->fetchAll(PDO::FETCH_ASSOC)
        ]);
    }

    /**
     * Initialize balance for new school
     */
    private function initializeBalance($school_id) {
        $stmt = $this->db->prepare("
            INSERT INTO credit_balance (school_id, sms_balance, email_balance)
            VALUES (?, 0, 0)
        ");

        $stmt->execute([$school_id]);

        return $this->apiResponse([
            'balance' => [
                'school_id' => $school_id,
                'sms_balance' => 0,
                'email_balance' => 0,
                'sms_used' => 0,
                'email_used' => 0,
                'total_spent' => 0
            ]
        ]);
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
