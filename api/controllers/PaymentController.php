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
        $sql = "SELECT p.*, p.payment_number AS receipt_number,
                CONCAT(st.first_name, ' ', st.last_name) as student_name,
                i.invoice_number,
                u.first_name as processed_by_name
                FROM payments p
                LEFT JOIN students st ON p.student_id = st.id AND st.school_id = p.school_id
                LEFT JOIN invoices i ON p.invoice_id = i.id AND i.school_id = p.school_id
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
        $identity = ctype_digit((string)$id) ? 'p.id' : 'p.payment_code';
        
        $sql = "SELECT p.*, p.payment_number AS receipt_number,
                CONCAT(st.first_name, ' ', st.last_name) as student_name,
                st.student_id as student_code,
                i.invoice_number, i.total_amount as invoice_total,
                CONCAT(pr.first_name, ' ', pr.last_name) as parent_name,
                u.first_name as processed_by_name, s.name as school_name
                FROM payments p
                JOIN schools s ON s.id = p.school_id
                LEFT JOIN students st ON p.student_id = st.id AND st.school_id = p.school_id
                LEFT JOIN invoices i ON p.invoice_id = i.id AND i.school_id = p.school_id
                LEFT JOIN parents pr ON p.parent_id = pr.id AND pr.school_id = p.school_id
                LEFT JOIN users u ON p.processed_by = u.id
                WHERE {$identity} = ? AND p.school_id = ?" . ($payload['role'] === ROLE_PARENT
                    ? " AND EXISTS (SELECT 1 FROM student_parents sp JOIN parents par ON par.id=sp.parent_id WHERE sp.student_id=p.student_id AND par.school_id=p.school_id AND par.user_id=?)" : "");
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute($payload['role'] === ROLE_PARENT ? [$id,$payload['school_id'],$payload['user_id']] : [$id,$payload['school_id']]);
        $payment = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$payment) {
            return $this->error('Payment not found', 404);
        }

        header('Cache-Control: private, no-store');
        if (($_SERVER['HTTP_ACCEPT'] ?? '') === 'application/pdf') {
            if ($payment['status'] !== 'completed' || trim((string)$payment['receipt_number']) === '') {
                return $this->error('A receipt is available only for a completed payment with a receipt number', 409);
            }
            $this->sendReceipt($payment);
        }

        return ApiResponse::wrap($payment, 'payments');
    }

    private function sendReceipt(array $payment): never {
        require_once __DIR__ . '/../vendor/tecnickcom/tcpdf/tcpdf.php';
        $escape = static fn($value) => htmlspecialchars((string)$value, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
        $fields = [
            'Receipt number' => $payment['receipt_number'],
            'Learner' => $payment['student_name'],
            'Invoice' => $payment['invoice_number'],
            'Payment date' => $payment['payment_date'],
            'Payment method' => ucfirst(str_replace('_', ' ', $payment['payment_method'])),
            'Reference' => $payment['reference'],
            'Amount received' => 'ZAR ' . $payment['amount'],
        ];
        $html = '<h1>' . $escape($payment['school_name']) . '</h1><h2>Payment receipt</h2><table border="1" cellpadding="6">';
        foreach ($fields as $label => $value) {
            if ($value !== null && $value !== '') {
                $html .= '<tr><th>' . $label . '</th><td>' . $escape($value) . '</td></tr>';
            }
        }
        $pdf = new TCPDF();
        $pdf->SetCreator('Academixy');
        $pdf->SetTitle('Payment receipt');
        $pdf->setPrintHeader(false);
        $pdf->setPrintFooter(false);
        $pdf->AddPage();
        $pdf->SetFont('dejavusans', '', 10);
        $pdf->writeHTML($html . '</table>');
        $bytes = $pdf->Output('', 'S');

        while (ob_get_level() > 0) ob_end_clean();
        $number = preg_replace('/[^A-Za-z0-9_-]/', '_', $payment['receipt_number']);
        header('Content-Type: application/pdf');
        header('Content-Disposition: attachment; filename="receipt-' . $number . '.pdf"');
        header('Content-Length: ' . strlen($bytes));
        header('X-Content-Type-Options: nosniff');
        echo $bytes;
        exit;
    }

    public function store($data) {
        $actor = RBACMiddleware::requireSchoolPermission('payments.create', true);
        $school = (int)$actor['school_id'];
        if (isset($data['school_id']) && (int)$data['school_id'] !== $school) return $this->error('School access denied', 403);
        $studentRef = $data['student_id'] ?? '';
        $invoiceRef = $data['invoice_id'] ?? '';
        $invoiceNumber = $data['invoice_number'] ?? '';
        $validReference = static fn($value) => (is_string($value) || is_int($value))
            && preg_match('/\A[A-Za-z0-9_-]{1,64}\z/', (string)$value);
        $invoice = null;
        $parent = filter_var($data['parent_id'] ?? null, FILTER_VALIDATE_INT, ['options'=>['min_range'=>1]]);
        $raw = $data['amount'] ?? null;
        $amount = is_string($raw) || is_int($raw) || is_float($raw) ? (string)$raw : '';
        $suppliedDate = $data['payment_date'] ?? date('Y-m-d');
        $date = is_string($suppliedDate) ? $suppliedDate : '';
        $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $date);
        $method = $data['payment_method'] ?? 'cash';
        if (($studentRef !== '' && !$validReference($studentRef)) || ($invoiceRef !== '' && !$validReference($invoiceRef))
            || ($invoiceNumber !== '' && !$validReference($invoiceNumber)) || ($invoiceRef !== '' && $invoiceNumber !== '')
            || ($studentRef === '' && $invoiceRef === '' && $invoiceNumber === '') || (!empty($data['parent_id']) && !$parent)
            || !preg_match('/\A[0-9]{1,10}(?:\.[0-9]{1,2})?\z/', $amount) || (float)$amount <= 0
            || !$parsed || $parsed->format('Y-m-d') !== $date
            || !in_array($method,['cash','card','eft','debit_order','online','cheque'],true)
            || ($data['status'] ?? 'completed') !== 'completed') {
            return $this->error('Enter a valid completed payment, learner, amount and date', 422);
        }
        $this->db->beginTransaction();
        try {
            $query = $this->db->prepare("SELECT id FROM schools WHERE id=? AND status='active' FOR UPDATE");
            $query->execute([$school]);
            if (!$query->fetchColumn()) { $this->db->rollBack(); return $this->error('School inaccessible',403); }
            if ($invoiceNumber !== '' || $invoiceRef !== '') {
                $invoiceColumn = $invoiceNumber !== '' ? 'invoice_number' : (ctype_digit((string)$invoiceRef) ? 'id' : 'invoice_code');
                $query = $this->db->prepare("SELECT id,student_id,balance,status FROM invoices WHERE $invoiceColumn=? AND school_id=? FOR UPDATE");
                $query->execute([$invoiceNumber !== '' ? $invoiceNumber : $invoiceRef,$school]);
                $linked = $query->fetch(PDO::FETCH_ASSOC);
                if (!$linked || !in_array($linked['status'],['issued','partial','overdue'],true) || (float)$amount > (float)$linked['balance']) {
                    $this->db->rollBack();
                    return $this->error('Payment cannot be applied to this invoice',422);
                }
                $invoice = $linked['id'];
                if ($studentRef === '') $studentRef = $linked['student_id'];
            }
            $studentColumn = ctype_digit((string)$studentRef) ? 'id' : 'student_code';
            $query = $this->db->prepare("SELECT id FROM students WHERE $studentColumn=? AND school_id=? FOR UPDATE");
            $query->execute([$studentRef,$school]);
            $student = $query->fetchColumn();
            if (!$student) { $this->db->rollBack(); return $this->error('Learner not found',404); }
            if ($invoice && (int)$linked['student_id'] !== (int)$student) {
                $this->db->rollBack();
                return $this->error('Payment cannot be applied to this invoice',422);
            }
            if ($parent) {
                $query = $this->db->prepare('SELECT p.id FROM parents p JOIN student_parents sp ON sp.parent_id=p.id WHERE p.id=? AND p.school_id=? AND sp.student_id=?');
                $query->execute([$parent,$school,$student]);
                if (!$query->fetchColumn()) { $this->db->rollBack(); return $this->error('Parent not linked to learner',422); }
            }
            $code = 'b'.bin2hex(random_bytes(6));
            $number = 'PAY-'.date('Ymd').'-'.strtoupper($code);
            $stmt = $this->db->prepare("INSERT INTO payments(payment_number,school_id,invoice_id,student_id,parent_id,amount,payment_date,payment_method,reference,bank_name,payment_code,status,notes,processed_by)
                VALUES(?,?,?,?,?,?,?,?,?,?,?,'completed',?,?)");
            $stmt->execute([$number,$school,$invoice ?: null,$student,$parent ?: null,$amount,$date,$method,
                $data['reference'] ?? null,$data['bank_name'] ?? null,$code,$data['notes'] ?? null,$actor['user_id']]);
            $paymentId = $this->db->lastInsertId();
            if ($invoice) {
                $stmt = $this->db->prepare("UPDATE invoices SET amount_paid=amount_paid+?, status=IF(balance-?=0,'paid','partial'),
                    paid_at=IF(balance-?=0,NOW(),paid_at), balance=balance-? WHERE id=? AND school_id=?");
                $stmt->execute([$amount,$amount,$amount,$amount,$invoice,$school]);
            }
            $this->addToLedger($school,'income','Fee Payment',"Payment #{$number} received",$amount,'payment',$paymentId,$actor['user_id']);
            $this->logAudit('payment.created','payment',$paymentId);
            $this->db->commit();
            return ApiResponse::wrap(['id'=>$code,'payment_number'=>$number,'amount'=>$amount,'status'=>'completed'],'Payment recorded successfully',201);
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            error_log('Payment create failed: '.$error->getMessage());
            return $this->error('Unable to record payment',500);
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

    private function success($data, $message = 'Success', $code = 200) {
        http_response_code($code);
        return ['success' => true, 'message' => $message, 'data' => $data];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'message' => $message, 'data' => null];
    }
}
