<?php
/**
 * Invoice Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class InvoiceController {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('invoices.view');

        $page = max(1, intval($params['page'] ?? 1));
        $limit = min(MAX_PAGE_SIZE, max(1, intval($params['limit'] ?? DEFAULT_PAGE_SIZE)));
        $offset = ($page - 1) * $limit;
        $status = $params['status'] ?? '';
        $studentId = $params['student_id'] ?? '';
        $search = $params['search'] ?? '';
        $schoolId = $payload['school_id'];

        $where = ["i.school_id = ?"];
        $bindings = [$schoolId];

        if (!empty($status)) {
            $where[] = "i.status = ?";
            $bindings[] = $status;
        }

        if (!empty($studentId)) {
            $where[] = "i.student_id = ?";
            $bindings[] = $studentId;
        }

        if (!empty($search)) {
            $where[] = "(i.invoice_number LIKE ? OR s.first_name LIKE ? OR s.last_name LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindings = array_merge($bindings, [$searchTerm, $searchTerm, $searchTerm]);
        }

        // Parents can only see their children's invoices
        if ($payload['role'] === ROLE_PARENT) {
            $where[] = "i.student_id IN (SELECT sp.student_id FROM student_parents sp JOIN parents p ON p.id=sp.parent_id AND p.school_id=i.school_id WHERE p.user_id=?)";
            $bindings[] = $payload['user_id'];
        }

        $whereClause = implode(' AND ', $where);

        // Get total
        $countStmt = $this->db->prepare("
            SELECT COUNT(*) as total 
            FROM invoices i
            JOIN students s ON i.student_id = s.id
            WHERE {$whereClause}
        ");
        $countStmt->execute($bindings);
        $total = $countStmt->fetch()['total'];

        // Get invoices
        $stmt = $this->db->prepare("
            SELECT i.*, 
                   s.first_name, s.last_name, s.student_id as student_code,
                   TRIM(CONCAT_WS(' ', s.first_name, s.last_name)) AS student_name,
                   c.name as class_name,
                   (SELECT SUM(amount) FROM payments WHERE invoice_id = i.id AND status = 'completed') as paid_amount
            FROM invoices i
            JOIN students s ON i.student_id = s.id
            LEFT JOIN classes c ON s.class_id = c.id
            WHERE {$whereClause}
            ORDER BY i.created_at DESC
            LIMIT {$limit} OFFSET {$offset}
        ");
        $stmt->execute($bindings);
        $invoices = $stmt->fetchAll();

        // Calculate balance for each invoice
        foreach ($invoices as &$invoice) {
            $invoice['balance'] = $invoice['total_amount'] - ($invoice['paid_amount'] ?? 0);
        }

        return ApiResponse::success($invoices, 'Invoices retrieved successfully', [
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'pages' => ceil($total / $limit)
        ]);
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('invoices.view');
        $identity = ctype_digit((string)$id) ? 'i.id' : 'i.invoice_code';

        $stmt = $this->db->prepare("
            SELECT i.*, 
                   s.first_name, s.last_name, s.student_id as student_code,
                   TRIM(CONCAT_WS(' ', s.first_name, s.last_name)) AS student_name,
                   s.address as student_address,
                   c.name as class_name, c.grade,
                   sch.name as school_name, sch.address as school_address,
                   sch.phone as school_phone, sch.email as school_email
            FROM invoices i
            JOIN students s ON i.student_id = s.id
            LEFT JOIN classes c ON s.class_id = c.id
            JOIN schools sch ON i.school_id = sch.id
            WHERE {$identity} = ? AND i.school_id = ?
        ");
        $stmt->execute([$id, $payload['school_id']]);
        $invoice = $stmt->fetch();

        if (!$invoice) {
            return $this->error('Invoice not found', 404);
        }
        $id = $invoice['id'];

        // Get line items
        $stmt = $this->db->prepare("
            SELECT * FROM invoice_items WHERE invoice_id = ?
        ");
        $stmt->execute([$id]);
        $invoice['items'] = $stmt->fetchAll();

        // Get payments
        $stmt = $this->db->prepare("
            SELECT p.*, p.payment_method as method_name
            FROM payments p
            WHERE p.invoice_id = ?
            ORDER BY p.payment_date DESC
        ");
        $stmt->execute([$id]);
        $invoice['payments'] = $stmt->fetchAll();

        // Calculate totals
        $invoice['paid_amount'] = array_sum(array_column(
            array_filter($invoice['payments'], fn($p) => $p['status'] === 'completed'),
            'amount'
        ));
        $invoice['balance'] = $invoice['total_amount'] - $invoice['paid_amount'];

        return ApiResponse::wrap($invoice, 'invoices');
    }

    public function store($data) {
        $actor = RBACMiddleware::requireSchoolPermission('invoices.create', true);
        $school = (int)$actor['school_id'];
        if (isset($data['school_id']) && (int)$data['school_id'] !== $school) return $this->error('School access denied', 403);
        $studentRef = $data['student_id'] ?? '';
        if (!is_int($studentRef) && !is_string($studentRef)) return $this->error('Invalid learner reference',422);
        $studentField = ctype_digit((string)$studentRef) ? 'id' : 'student_code';
        $date = is_string($data['due_date'] ?? null) ? $data['due_date'] : '';
        $parsed = DateTimeImmutable::createFromFormat('!Y-m-d', $date);
        if ($studentRef === '' || !$parsed || $parsed->format('Y-m-d') !== $date || empty($data['items']) || !is_array($data['items'])) {
            return $this->error('A learner, due date and invoice items are required', 422);
        }

        $money = static function ($amount, int $digits = 10): ?int {
            if (!is_int($amount) && !is_float($amount) && !is_string($amount)) return null;
            if (!preg_match('/\A[0-9]{1,'.$digits.'}(?:\.[0-9]{1,2})?\z/', (string)$amount)) return null;
            [$whole,$fraction] = array_pad(explode('.', (string)$amount, 2), 2, '');
            return (int)$whole * 100 + (int)str_pad($fraction, 2, '0');
        };
        $decimal = static fn(int $cents): string => sprintf('%d.%02d', intdiv($cents,100), $cents%100);
        $subtotal = 0;
        $items = [];
        foreach ($data['items'] as $item) {
            if (!is_array($item)) return $this->error('Invalid invoice item', 422);
            $quantity = filter_var($item['quantity'] ?? 1, FILTER_VALIDATE_INT, ['options'=>['min_range'=>1,'max_range'=>1000000]]);
            $price = $money($item['unit_price'] ?? ($quantity === 1 ? ($item['amount'] ?? null) : null));
            $description = $item['description'] ?? null;
            if (!$quantity || $price === null || !is_string($description) || trim($description) === '' || mb_strlen($description)>255
                || $price > intdiv(999999999999-$subtotal, $quantity)) return $this->error('Invalid invoice item', 422);
            $items[] = [$description,$quantity,$decimal($price),$decimal($price*$quantity)];
            $subtotal += $quantity*$price;
        }
        $discount = $money($data['discount'] ?? 0);
        $vatRate = $money($data['vat_rate'] ?? 15, 3);
        if ($discount === null || $discount > $subtotal || $vatRate === null || $vatRate > 10000) return $this->error('Invalid discount or VAT rate', 422);
        $net = $subtotal - $discount;
        $vat = intdiv($net*$vatRate+5000,10000);
        $total = $net + $vat;
        if ($total > 999999999999) return $this->error('Invoice total exceeds the supported amount', 422);

        $this->db->beginTransaction();
        try {
            $student = $this->db->prepare("SELECT id FROM students WHERE {$studentField}=? AND school_id=? FOR UPDATE");
            $student->execute([$studentRef,$school]);
            $studentId = $student->fetchColumn();
            if (!$studentId) {
                $this->db->rollBack();
                return $this->error('Learner not found',404);
            }
            $code = 'b'.bin2hex(random_bytes(6));
            $invoiceNumber = 'INV-'.date('Ym').'-'.strtoupper($code);
            $stmt = $this->db->prepare("INSERT INTO invoices(invoice_number,school_id,student_id,issue_date,due_date,subtotal,discount,vat_rate,vat_amount,total_amount,balance,invoice_code,status,notes,created_by)
                VALUES(?,?,?,CURDATE(),?,?,?,?,?,?,?,?,'draft',?,?)");
            $stmt->execute([$invoiceNumber,$school,$studentId,$date,$decimal($subtotal),$decimal($discount),$decimal($vatRate),
                $decimal($vat),$decimal($total),$decimal($total),$code,$data['notes'] ?? null,$actor['user_id']]);
            $id = $this->db->lastInsertId();
            $stmt = $this->db->prepare("INSERT INTO invoice_items(invoice_id,description,quantity,unit_price,amount,item_code) VALUES(?,?,?,?,?,?)");
            foreach ($items as $item) $stmt->execute([$id,...$item,'b'.bin2hex(random_bytes(6))]);
            $this->logAudit($actor['user_id'],'invoice_create',"Created invoice: {$invoiceNumber}");
            $this->db->commit();
            return ApiResponse::wrap(['id'=>$code,'invoice_number'=>$invoiceNumber],'Invoice created successfully',201);
        } catch (Throwable $error) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            error_log('Invoice create failed: '.$error->getMessage());
            return $this->error('Unable to create invoice',500);
        }
    }

    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('invoices.update');

        $stmt = $this->db->prepare("SELECT * FROM invoices WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $invoice = $stmt->fetch();

        if (!$invoice) {
            return $this->error('Invoice not found', 404);
        }

        if ($invoice['status'] === 'paid') {
            return $this->error('Cannot modify a paid invoice', 400);
        }

        $fields = [];
        $values = [];
        $updatable = ['due_date', 'discount', 'notes', 'status'];

        foreach ($updatable as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }

        // Recalculate if items changed
        if (isset($data['items']) && is_array($data['items'])) {
            // Delete existing items
            $this->db->prepare("DELETE FROM invoice_items WHERE invoice_id = ?")->execute([$id]);

            // Add new items
            $subtotal = 0;
            $stmt = $this->db->prepare("
                INSERT INTO invoice_items (invoice_id, description, quantity, unit_price, amount, fee_type_id)
                VALUES (?, ?, ?, ?, ?, ?)
            ");
            foreach ($data['items'] as $item) {
                $quantity = $item['quantity'] ?? 1;
                $unitPrice = $item['unit_price'] ?? 0;
                $amount = $quantity * $unitPrice;
                $subtotal += $amount;
                $stmt->execute([
                    $id,
                    $item['description'],
                    $quantity,
                    $unitPrice,
                    $amount,
                    $item['fee_type_id'] ?? null
                ]);
            }

            $discount = $data['discount'] ?? $invoice['discount'];
            $vatRate = $invoice['vat_rate'];
            $vatAmount = ($subtotal - $discount) * ($vatRate / 100);
            $totalAmount = $subtotal - $discount + $vatAmount;

            $fields[] = "subtotal = ?";
            $values[] = $subtotal;
            $fields[] = "vat_amount = ?";
            $values[] = $vatAmount;
            $fields[] = "total_amount = ?";
            $values[] = $totalAmount;
        }

        if (!empty($fields)) {
            $fields[] = "updated_at = NOW()";
            $values[] = $id;

            $stmt = $this->db->prepare("UPDATE invoices SET " . implode(', ', $fields) . " WHERE id = ?");
            $stmt->execute($values);
        }

        $this->logAudit($payload['user_id'], 'invoice_update', "Updated invoice: {$invoice['invoice_number']}");

        return $this->success(null, 'Invoice updated successfully');
    }

    public function destroy($id) {
        $payload = RBACMiddleware::requirePermission('invoices.delete');

        $stmt = $this->db->prepare("SELECT * FROM invoices WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $invoice = $stmt->fetch();

        if (!$invoice) {
            return $this->error('Invoice not found', 404);
        }

        if ($invoice['status'] === 'paid') {
            return $this->error('Cannot delete a paid invoice', 400);
        }

        // Check for payments
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM payments WHERE invoice_id = ?");
        $stmt->execute([$id]);
        if ($stmt->fetch()['count'] > 0) {
            return $this->error('Cannot delete invoice with payments', 400);
        }

        // Soft delete
        $stmt = $this->db->prepare("UPDATE invoices SET status = 'cancelled', updated_at = NOW() WHERE id = ?");
        $stmt->execute([$id]);

        $this->logAudit($payload['user_id'], 'invoice_delete', "Cancelled invoice: {$invoice['invoice_number']}");

        return $this->success(null, 'Invoice cancelled successfully');
    }

    public function issue($id) {
        $payload = RBACMiddleware::requireSchoolPermission('invoices.update', true);
        $identity = ctype_digit((string)$id) ? 'id' : 'invoice_code';

        $stmt = $this->db->prepare("SELECT * FROM invoices WHERE $identity = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $invoice = $stmt->fetch();

        if (!$invoice) {
            return $this->error('Invoice not found', 404);
        }

        if ($invoice['status'] !== 'draft') {
            return $this->error('Only draft invoices can be issued', 400);
        }

        $stmt = $this->db->prepare("
            UPDATE invoices SET status = 'issued', issue_date = NOW(), updated_at = NOW()
            WHERE id = ? AND school_id = ? AND status = 'draft'
        ");
        $stmt->execute([$invoice['id'], $payload['school_id']]);
        if (!$stmt->rowCount()) {
            return $this->error('Only draft invoices can be issued', 409);
        }

        $this->logAudit($payload['user_id'], 'invoice_issue', "Issued invoice: {$invoice['invoice_number']}");

        return $this->success(null, 'Invoice issued successfully');
    }

    public function send($id, $data) {
        $payload = RBACMiddleware::requirePermission('invoices.update');

        $stmt = $this->db->prepare("
            SELECT i.*, s.first_name, s.last_name, 
                   pu.email as parent_email, pu.phone as parent_phone
            FROM invoices i
            JOIN students s ON i.student_id = s.id
            LEFT JOIN student_parents sp ON s.id = sp.student_id
            LEFT JOIN parents p ON sp.parent_id = p.id
            LEFT JOIN users pu ON p.user_id = pu.id
            WHERE i.id = ? AND i.school_id = ?
        ");
        $stmt->execute([$id, $payload['school_id']]);
        $invoice = $stmt->fetch();

        if (!$invoice) {
            return $this->error('Invoice not found', 404);
        }

        $sendEmail = $data['email'] ?? true;
        $sendSms = $data['sms'] ?? false;

        // Queue email
        if ($sendEmail && $invoice['parent_email']) {
            $this->db->prepare("
                INSERT INTO email_logs (
                    school_id, recipient_email, subject, body, template_id, status, created_at
                ) VALUES (?, ?, ?, ?, NULL, 'pending', NOW())
            ")->execute([
                $payload['school_id'],
                $invoice['parent_email'],
                "Invoice {$invoice['invoice_number']} - Academixy",
                "Dear Parent, your invoice for {$invoice['first_name']} {$invoice['last_name']} is ready. Amount: R{$invoice['total_amount']}"
            ]);
        }

        // Queue SMS
        if ($sendSms && $invoice['parent_phone']) {
            $this->db->prepare("
                INSERT INTO sms_logs (
                    school_id, recipient_phone, message, status, created_at
                ) VALUES (?, ?, ?, 'pending', NOW())
            ")->execute([
                $payload['school_id'],
                $invoice['parent_phone'],
                "Invoice {$invoice['invoice_number']} for R{$invoice['total_amount']} is ready. Due: {$invoice['due_date']}"
            ]);
        }

        return $this->success(null, 'Invoice sent successfully');
    }

    public function generatePdf($id) {
        $payload = RBACMiddleware::requirePermission('invoices.view');

        // Get full invoice data
        $result = $this->show($id);
        if (!$result['success']) {
            return $result;
        }

        $invoice = $result['data'];

        // In production, use TCPDF or DomPDF
        // For now, return invoice data for client-side PDF generation
        return ApiResponse::wrap(['invoice' => $invoice,
            'pdf_url' => "/api/invoices/{$id}/pdf/download"
        ], 'PDF data ready');
    }

    private function createLedgerEntry($invoiceId, $amount, $type) {
        // Ledger entries are optional - skip if table doesn't exist
        // Get invoice details
        $stmt = $this->db->prepare("SELECT * FROM invoices WHERE id = ?");
        $stmt->execute([$invoiceId]);
        $invoice = $stmt->fetch();

        try {
            // Check if ledger_entries table exists
            $this->db->query("SELECT 1 FROM ledger_entries LIMIT 1");
            
            // Debit Accounts Receivable, Credit Revenue
            $this->db->prepare("
                INSERT INTO ledger_entries (
                    school_id, account_id, invoice_id, date, description,
                    debit, credit, created_at
                ) VALUES (?, ?, ?, NOW(), ?, ?, 0, NOW())
            ")->execute([
                $invoice['school_id'],
                1, // Accounts Receivable account ID
                $invoiceId,
                "Invoice {$invoice['invoice_number']}",
                $amount
            ]);

            $this->db->prepare("
                INSERT INTO ledger_entries (
                    school_id, account_id, invoice_id, date, description,
                    debit, credit, created_at
                ) VALUES (?, ?, ?, NOW(), ?, 0, ?, NOW())
            ")->execute([
                $invoice['school_id'],
                2, // Fee Revenue account ID
                $invoiceId,
                "Invoice {$invoice['invoice_number']}",
                $amount
            ]);
        } catch (Exception $e) {
            // Ledger entries table doesn't exist, skip
        }
    }

    private function logAudit($userId, $action, $details) {
        // Generate unique identifier (13 characters: alphanumeric)
        $logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
        
        $stmt = $this->db->prepare("
            INSERT INTO audit_logs (log_code, user_id, action, details, ip_address, created_at)
            VALUES (?, ?, ?, ?, ?, NOW())
        ");
        $stmt->execute([$logCode, $userId, $action, $details, $_SERVER['REMOTE_ADDR'] ?? 'unknown']);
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
        return ['success' => true, 'data' => $data, 'message' => $message];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'data' => null, 'message' => $message];
    }
}
