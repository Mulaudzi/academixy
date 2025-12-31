<?php
/**
 * Payment Controller
 * Handles payments, receipts, and ledger integration
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class PaymentController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
        $this->rbac = new RBACMiddleware();
    }

    public function index($params = []) {
        $this->rbac->requirePermission('payments.view');
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;
        $status = isset($params['status']) ? trim($params['status']) : '';
        $startDate = isset($params['start_date']) ? $params['start_date'] : null;
        $endDate = isset($params['end_date']) ? $params['end_date'] : null;

        $where = "WHERE 1=1";
        $bindParams = [];
        $types = "";

        if ($schoolId) {
            $where .= " AND p.school_id = ?";
            $bindParams[] = $schoolId;
            $types .= "i";
        }

        if ($status) {
            $where .= " AND p.status = ?";
            $bindParams[] = $status;
            $types .= "s";
        }

        if ($startDate) {
            $where .= " AND p.payment_date >= ?";
            $bindParams[] = $startDate;
            $types .= "s";
        }

        if ($endDate) {
            $where .= " AND p.payment_date <= ?";
            $bindParams[] = $endDate;
            $types .= "s";
        }

        // Count
        $countSql = "SELECT COUNT(*) as total FROM payments p {$where}";
        $countStmt = $this->db->prepare($countSql);
        if (!empty($bindParams)) {
            $countStmt->bind_param($types, ...$bindParams);
        }
        $countStmt->execute();
        $total = $countStmt->get_result()->fetch_assoc()['total'];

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
                LIMIT ? OFFSET ?";
        
        $bindParams[] = $limit;
        $bindParams[] = $offset;
        $types .= "ii";

        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$bindParams);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $payments = [];
        while ($row = $result->fetch_assoc()) {
            $payments[] = $row;
        }

        // Summary stats
        $statsSql = "SELECT 
                    SUM(CASE WHEN status = 'completed' THEN amount ELSE 0 END) as total_received,
                    SUM(CASE WHEN status = 'pending' THEN amount ELSE 0 END) as total_pending,
                    COUNT(CASE WHEN status = 'completed' THEN 1 END) as completed_count,
                    COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_count
                    FROM payments p {$where}";
        
        $statsParams = array_slice($bindParams, 0, -2); // Remove limit/offset
        $statsTypes = substr($types, 0, -2);
        
        $statsStmt = $this->db->prepare($statsSql);
        if (!empty($statsParams)) {
            $statsStmt->bind_param($statsTypes, ...$statsParams);
        }
        $statsStmt->execute();
        $stats = $statsStmt->get_result()->fetch_assoc();

        return $this->success([
            'payments' => $payments,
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
        $this->rbac->requirePermission('payments.view');
        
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
                WHERE p.id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $payment = $stmt->get_result()->fetch_assoc();

        if (!$payment) {
            return $this->error('Payment not found', 404);
        }

        return $this->success($payment, 'Payment retrieved successfully');
    }

    public function store($data) {
        $this->rbac->requirePermission('payments.create');
        
        $required = ['student_id', 'amount', 'payment_date', 'school_id'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        if ($data['amount'] <= 0) {
            return $this->error('Amount must be greater than zero', 400);
        }

        $user = $this->auth->authenticate();
        $paymentNumber = 'PAY' . date('Ymd') . str_pad(rand(1, 9999), 4, '0', STR_PAD_LEFT);

        $this->db->begin_transaction();

        try {
            $sql = "INSERT INTO payments (payment_number, school_id, invoice_id, student_id, parent_id,
                    amount, payment_date, payment_method, reference, gateway_reference, bank_name,
                    status, notes, processed_by)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
            
            $stmt = $this->db->prepare($sql);
            $stmt->bind_param("siiiidsssssssi",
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
                $data['status'] ?? 'completed',
                $data['notes'] ?? null,
                $user['user_id']
            );

            if (!$stmt->execute()) {
                throw new Exception('Failed to create payment');
            }

            $paymentId = $this->db->insert_id;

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
            $this->db->rollback();
            return $this->error($e->getMessage(), 500);
        }
    }

    public function update($id, $data) {
        $this->rbac->requirePermission('payments.update');
        
        $stmt = $this->db->prepare("SELECT * FROM payments WHERE id = ?");
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $payment = $stmt->get_result()->fetch_assoc();

        if (!$payment) {
            return $this->error('Payment not found', 404);
        }

        $fields = [];
        $values = [];
        $types = "";

        $allowedFields = ['status', 'reference', 'notes', 'payment_method'];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
                $types .= "s";
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $values[] = $id;
        $types .= "i";

        $sql = "UPDATE payments SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$values);

        if ($stmt->execute()) {
            $this->logAudit('payment.updated', 'payment', $id);
            return $this->show($id);
        }

        return $this->error('Failed to update payment', 500);
    }

    public function refund($id, $data) {
        $this->rbac->requirePermission('payments.refund');
        
        $stmt = $this->db->prepare("SELECT * FROM payments WHERE id = ?");
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $payment = $stmt->get_result()->fetch_assoc();

        if (!$payment) {
            return $this->error('Payment not found', 404);
        }

        if ($payment['status'] !== 'completed') {
            return $this->error('Only completed payments can be refunded', 400);
        }

        $user = $this->auth->authenticate();

        $this->db->begin_transaction();

        try {
            // Update payment status
            $stmt = $this->db->prepare("UPDATE payments SET status = 'refunded', notes = CONCAT(IFNULL(notes, ''), '\nRefunded: ', ?), updated_at = NOW() WHERE id = ?");
            $reason = $data['reason'] ?? 'No reason provided';
            $stmt->bind_param("si", $reason, $id);
            $stmt->execute();

            // Reverse invoice if linked
            if ($payment['invoice_id']) {
                $stmt = $this->db->prepare("UPDATE invoices SET amount_paid = amount_paid - ?, balance = balance + ?, status = CASE WHEN balance + ? >= total_amount THEN 'issued' ELSE 'partial' END WHERE id = ?");
                $stmt->bind_param("dddi", $payment['amount'], $payment['amount'], $payment['amount'], $payment['invoice_id']);
                $stmt->execute();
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
            $this->db->rollback();
            return $this->error($e->getMessage(), 500);
        }
    }

    private function updateInvoicePayment($invoiceId, $amount) {
        $stmt = $this->db->prepare("SELECT total_amount, amount_paid FROM invoices WHERE id = ?");
        $stmt->bind_param("i", $invoiceId);
        $stmt->execute();
        $invoice = $stmt->get_result()->fetch_assoc();

        if ($invoice) {
            $newAmountPaid = $invoice['amount_paid'] + $amount;
            $newBalance = $invoice['total_amount'] - $newAmountPaid;
            $status = $newBalance <= 0 ? 'paid' : 'partial';

            $stmt = $this->db->prepare("UPDATE invoices SET amount_paid = ?, balance = ?, status = ?, paid_at = CASE WHEN ? <= 0 THEN NOW() ELSE paid_at END WHERE id = ?");
            $stmt->bind_param("ddsdi", $newAmountPaid, $newBalance, $status, $newBalance, $invoiceId);
            $stmt->execute();
        }
    }

    private function addToLedger($schoolId, $type, $category, $description, $amount, $refType, $refId, $userId) {
        // Get current balance
        $stmt = $this->db->prepare("SELECT balance_after FROM accounting_ledger WHERE school_id = ? ORDER BY id DESC LIMIT 1");
        $stmt->bind_param("i", $schoolId);
        $stmt->execute();
        $result = $stmt->get_result()->fetch_assoc();
        $currentBalance = $result ? $result['balance_after'] : 0;

        $newBalance = $type === 'income' ? $currentBalance + $amount : $currentBalance - $amount;

        $stmt = $this->db->prepare("INSERT INTO accounting_ledger (school_id, transaction_date, transaction_type, category, description, amount, reference_type, reference_id, payment_id, balance_after, created_by) VALUES (?, CURDATE(), ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        $paymentId = $refType === 'payment' ? $refId : null;
        $stmt->bind_param("isssdsiidi", $schoolId, $type, $category, $description, $amount, $refType, $refId, $paymentId, $newBalance, $userId);
        $stmt->execute();
    }

    private function logAudit($action, $entityType, $entityId) {
        $user = $this->auth->authenticate();
        $userId = $user ? $user['user_id'] : null;
        
        $stmt = $this->db->prepare(
            "INSERT INTO audit_logs (user_id, action, entity_type, entity_id, ip_address) VALUES (?, ?, ?, ?, ?)"
        );
        $ip = $_SERVER['REMOTE_ADDR'] ?? null;
        $stmt->bind_param("issis", $userId, $action, $entityType, $entityId, $ip);
        $stmt->execute();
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
