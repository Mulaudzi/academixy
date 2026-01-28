<?php
/**
 * Payment Controller
 * Handles payments, receipts, and ledger integration - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class PaymentController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('payments.view');
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $status = isset($params['status']) ? trim($params['status']) : '';
        $startDate = isset($params['start_date']) ? $params['start_date'] : null;
        $endDate = isset($params['end_date']) ? $params['end_date'] : null;
        
        // CRITICAL: Always enforce school_id for user's school
        $userSchoolId = $payload['school_id'];
        $userRole = $payload['role'];
        $userId = $payload['user_id'];

        $where = "WHERE p.school_id = ?";
        $bindParams = [$userSchoolId];

        if ($status) {
            $where .= " AND p.status = ?";
            $bindParams[] = $status;
        }

        if ($startDate) {
            $where .= " AND p.payment_date >= ?";
            $bindParams[] = $startDate;
        }

        if ($endDate) {
            $where .= " AND p.payment_date <= ?";
            $bindParams[] = $endDate;
        }
        
        // Role-based filtering
        if ($userRole === ROLE_PARENT) {
            $where .= " AND p.student_id IN (SELECT student_id FROM student_parents WHERE parent_id IN (SELECT id FROM parents WHERE user_id = ?))";
            $bindParams[] = $userId;
        }

        // Count
        $countSql = "SELECT COUNT(*) as total FROM payments p {$where}";
        $countStmt = $this->db->prepare($countSql);
        $countStmt->execute($bindParams);
        $total = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];

        // Get payments
        $sql = "SELECT p.*, 
                CONCAT(st.first_name, ' ', st.last_name) as student_name,
                i.invoice_number,
                u.first_name as processed_by_name
                FROM payments p
                LEFT JOIN students st ON p.student_id = st.id
                LEFT JOIN invoices i ON p.invoice_id = i.id
                LEFT JOIN users u ON p.processed_by = u.id
                {$where}
                ORDER BY p.payment_date DESC, p.created_at DESC
                LIMIT {$limit} OFFSET {$offset}";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $payments = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Summary stats
        $statsSql = "SELECT 
                    SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END) as total_received,
                    SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END) as total_pending,
                    COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_count,
                    COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_count
                    FROM payments p {$where}";
        
        $statsStmt = $this->db->prepare($statsSql);
        $statsStmt->execute($bindParams);
        $stats = $statsStmt->fetch(PDO::FETCH_ASSOC);

        return ApiResponse::wrap(['payments' => $payments,
            'stats' => $stats,
            'pagination' => [
                'total' => $total,
                'page' => $page,
                'limit' => $limit,
                'pages' => ceil($total / $limit)
            ]
        ], 'Payments retrieved successfully');
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('payments.view');
        
        $sql = "SELECT p.*, 
                CONCAT(st.first_name, ' ', st.last_name) as student_name,
                st.student_id as student_code,
                i.invoice_number, i.total_amount as invoice_total,
                CONCAT(pr.first_name, ' ', pr.last_name) as parent_name,
                u.first_name as processed_by_name
                FROM payments p
                LEFT JOIN students st ON p.student_id = st.id
                LEFT JOIN invoices i ON p.invoice_id = i.id
                LEFT JOIN parents pr ON p.parent_id = pr.id
                LEFT JOIN users u ON p.processed_by = u.id
                WHERE p.id = ? AND p.school_id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id, $payload['school_id']]);
        $payment = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$payment) {
            return $this->error('Payment not found', 404);
        }

        return ApiResponse::wrap($payment, 'payments');
    }

    public function store($data) {
        RBACMiddleware::requirePermission('payments.create');
        
        $required = ['student_id', 'amount', 'payment_date', 'school_id'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        if ($data['amount'] <= 0) {
            return $this->error('Amount must be greater than zero', 400);
        }

        $user = AuthMiddleware::authenticate();
        $paymentNumber = 'PAY' . date('Ymd') . str_pad(rand(1, 9999), 4, '0', STR_PAD_LEFT);
        $paymentCode = $this->generateCode();

        $this->db->beginTransaction();

        try {
            $sql = "INSERT INTO payments (payment_number, school_id, invoice_id, student_id, parent_id,
                    amount, payment_date, payment_method, reference, gateway_reference, bank_name,
                    payment_code, status, notes, processed_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
            
            $stmt = $this->db->prepare($sql);
            $stmt->execute([
                $paymentNumber,
                $data['school_id'],
                $data['invoice_id'] ?? null,
                $data['student_id'],
                $data['parent_id'] ?? null,
                $data['amount'],
                $data['payment_date'],
                $data['payment_method'] ?? 'cash',
                $data['reference'] ?? null,
                $data['gateway_reference'] ?? null,
                $data['bank_name'] ?? null,
                $paymentCode,
                $data['status'] ?? 'completed',
                $data['notes'] ?? null,
                $user['user_id']
            ]);

            $paymentId = $this->db->lastInsertId();

            // Update invoice if linked
            if (!empty($data['invoice_id'])) {
                $this->updateInvoicePayment($data['invoice_id'], $data['amount']);
            }

            // Add to accounting ledger
            $this->addToLedger(
                $data['school_id'],
                'income',
                'Fee Payment',
                "Payment #{$paymentNumber} received",
                $data['amount'],
                'payment',
                $paymentId,
                $user['user_id']
            );

            $this->db->commit();
            $this->logAudit('payment.created', 'payment', $paymentId);

            return $this->show($paymentId);

        } catch (Exception $e) {
            $this->db->rollBack();
            return $this->error($e->getMessage(), 500);
        }
    }

    public function update($id, $data) {
        RBACMiddleware::requirePermission('payments.update');
        
        $stmt = $this->db->prepare("SELECT * FROM payments WHERE id = ?");
        $stmt->execute([$id]);
        $payment = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$payment) {
            return $this->error('Payment not found', 404);
        }

        $fields = [];
        $values = [];

        $allowedFields = ['status', 'reference', 'notes', 'payment_method'];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $values[] = $id;

        $sql = "UPDATE payments SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);

        if ($stmt->execute($values)) {
            $this->logAudit('payment.updated', 'payment', $id);
            return $this->show($id);
        }

        return $this->error('Failed to update payment', 500);
    }

    public function refund($id, $data) {
        RBACMiddleware::requirePermission('payments.refund');
        
        $stmt = $this->db->prepare("SELECT * FROM payments WHERE id = ?");
        $stmt->execute([$id]);
        $payment = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$payment) {
            return $this->error('Payment not found', 404);
        }

        if ($payment['status'] !== 'completed') {
            return $this->error('Only completed payments can be refunded', 400);
        }

        $user = AuthMiddleware::authenticate();

        $this->db->beginTransaction();

        try {
            // Update payment status
            $reason = $data['reason'] ?? 'No reason provided';
            $stmt = $this->db->prepare("UPDATE payments SET status = 'refunded', notes = CONCAT(IFNULL(notes, ''), '\nRefunded: ', ?), updated_at = NOW() WHERE id = ?");
            $stmt->execute([$reason, $id]);

            // Reverse invoice if linked
            if ($payment['invoice_id']) {
                $stmt = $this->db->prepare("UPDATE invoices SET amount_paid = amount_paid - ?, balance = balance + ?, status = CASE WHEN balance + ? >= total_amount THEN 'issued' ELSE 'partial' END WHERE id = ?");
                $stmt->execute([$payment['amount'], $payment['amount'], $payment['amount'], $payment['invoice_id']]);
            }

            // Add refund to ledger
            $this->addToLedger(
                $payment['school_id'],
                'expense',
                'Refund',
                "Refund for payment #{$payment['payment_number']}",
                $payment['amount'],
                'payment',
                $id,
                $user['user_id']
            );

            $this->db->commit();
            $this->logAudit('payment.refunded', 'payment', $id);

            return $this->success(null, 'Payment refunded successfully');

        } catch (Exception $e) {
            $this->db->rollBack();
            return $this->error($e->getMessage(), 500);
        }
    }

    private function updateInvoicePayment($invoiceId, $amount) {
        $stmt = $this->db->prepare("SELECT total_amount, amount_paid FROM invoices WHERE id = ?");
        $stmt->execute([$invoiceId]);
        $invoice = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($invoice) {
            $newAmountPaid = $invoice['amount_paid'] + $amount;
            $newBalance = $invoice['total_amount'] - $newAmountPaid;
            $status = $newBalance <= 0 ? 'paid' : 'partial';

            $stmt = $this->db->prepare("UPDATE invoices SET amount_paid = ?, balance = ?, status = ?, paid_at = CASE WHEN ? <= 0 THEN NOW() ELSE paid_at END WHERE id = ?");
            $stmt->execute([$newAmountPaid, $newBalance, $status, $newBalance, $invoiceId]);
        }
    }

    private function addToLedger($schoolId, $type, $category, $description, $amount, $refType, $refId, $userId) {
        // Get current balance
        $stmt = $this->db->prepare("SELECT balance_after FROM accounting_ledger WHERE school_id = ? ORDER BY id DESC LIMIT 1");
        $stmt->execute([$schoolId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        $currentBalance = $result ? $result['balance_after'] : 0;

        $newBalance = $type === 'income' ? $currentBalance + $amount : $currentBalance - $amount;
        $paymentId = $refType === 'payment' ? $refId : null;

        $stmt = $this->db->prepare("INSERT INTO accounting_ledger (school_id, transaction_date, transaction_type, category, description, amount, reference_type, reference_id, payment_id, balance_after, created_by) VALUES (?, CURDATE(), ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        $stmt->execute([$schoolId, $type, $category, $description, $amount, $refType, $refId, $paymentId, $newBalance, $userId]);
    }

    private function logAudit($action, $entityType, $entityId) {
        // Generate unique identifier (13 characters: alphanumeric)
        $logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
        
        $user = AuthMiddleware::authenticate();
        $userId = $user ? $user['user_id'] : null;
        
        $stmt = $this->db->prepare(
            "INSERT INTO audit_logs (log_code, user_id, action, entity_type, entity_id, ip_address) VALUES (?, ?, ?, ?, ?, ?)"
        );
        $ip = $_SERVER['REMOTE_ADDR'] ?? null;
        $stmt->execute([$logCode, $userId, $action, $entityType, $entityId, $ip]);
    }

    private function generateCode() {
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
    }

    private function success($data, $message = 'Success', $code = 200) {
        http_response_code($code);
        return ['success' => true, 'message' => $message, 'data' => $data];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'message' => $message, 'data' => null];
    }
}
