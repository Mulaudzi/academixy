<?php


require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../middleware/ModuleScope.php';

class PayrollController
{
    private $db;
    private $userId;
    private $schoolId;
    private $userRole;

    public function __construct()
    {
        $user = ModuleScope::current();
        $this->db = getDB();
        $this->userId = $user['user_id'];
        $this->schoolId = $user['school_id'];
        $this->userRole = $user['role'];
    }

    /**
     * Get payroll records for a period
     */
    public function getRecords($params = []) {
        $payload = RBACMiddleware::requirePermission('payroll.view');
        
        $period = $params['period'] ?? date('Y-m');
        $employeeType = $params['employee_type'] ?? null;
        $schoolId = $payload['school_id'];

        $where = "WHERE pr.school_id = ? AND DATE_FORMAT(pr.pay_date, '%Y-%m') = ?";
        $bindings = [$schoolId, $period];

        if ($employeeType) {
            $where .= " AND pr.employee_type = ?";
            $bindings[] = $employeeType;
        }

        $sql = "SELECT pr.*, CONCAT(u.first_name, ' ', u.last_name) as employee_name
                FROM payroll_records pr
                LEFT JOIN users u ON pr.employee_id = u.id AND u.school_id = pr.school_id
                {$where}
                ORDER BY employee_name ASC";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindings);
        $records = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return $this->success($records);
    }

    /**
     * Get payroll periods
     */
    public function getPeriods($params = []) {
        $payload = RBACMiddleware::requirePermission('payroll.view');
        $schoolId = $payload['school_id'];

        $sql = "SELECT * FROM payroll_periods WHERE school_id = ? ORDER BY end_date DESC LIMIT 12";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId]);
        $periods = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return $this->success($periods);
    }

    /**
     * Create new payroll period
     */
    public function createPeriod($data) {
        $payload = RBACMiddleware::requirePermission('payroll.create');
        $schoolId = $payload['school_id'];

        // Validate required fields
        $required = ['name', 'start_date', 'end_date', 'pay_date'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("$field is required", 400);
            }
        }

        // Validate dates
        $startDate = strtotime($data['start_date']);
        $endDate = strtotime($data['end_date']);
        $payDate = strtotime($data['pay_date']);

        if (!$startDate || !$endDate || !$payDate) {
            return $this->error('Invalid date format', 400);
        }

        if ($startDate >= $endDate) {
            return $this->error('Start date must be before end date', 400);
        }

        if ($payDate < $endDate) {
            return $this->error('Pay date must be after end date', 400);
        }

        // Check for duplicate/overlapping period
        $sql = "SELECT COUNT(*) as count FROM payroll_periods 
                WHERE school_id = ? AND DATE(end_date) >= ? AND DATE(start_date) <= ?";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId, $data['start_date'], $data['end_date']]);
        
        if ($stmt->fetch()['count'] > 0) {
            return $this->error('Overlapping payroll period already exists', 409);
        }

        // Create period
        $sql = "INSERT INTO payroll_periods (school_id, name, start_date, end_date, pay_date, status, created_at)
                VALUES (?, ?, ?, ?, ?, 'draft', NOW())";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId, $data['name'], $data['start_date'], $data['end_date'], $data['pay_date']]);

        return ApiResponse::wrap(['id' => $this->db->lastInsertId()], 'Payroll period created successfully');
    }

    /**
     * Get payroll statistics
     */
    public function getStats($params = []) {
        $payload = RBACMiddleware::requirePermission('payroll.view');
        $schoolId = $payload['school_id'];
        
        $period = $params['period'] ?? date('Y-m');

        $sql = "SELECT 
                COUNT(DISTINCT employee_id) as total_employees,
                SUM(gross_pay) as total_gross,
                SUM(net_pay) as total_net,
                SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
                SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END) as processing,
                SUM(CASE WHEN status = 'paid' THEN 1 ELSE 0 END) as paid
                FROM payroll_records
                WHERE school_id = ? AND DATE_FORMAT(pay_date, '%Y-%m') = ?";

        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId, $period]);
        $stats = $stmt->fetch(PDO::FETCH_ASSOC);

        return $this->success($stats ?? [
            'total_employees' => 0,
            'total_gross' => 0,
            'total_net' => 0,
            'pending' => 0,
            'processing' => 0,
            'paid' => 0
        ]);
    }

    /**
     * Run payroll for a period
     */
    public function runPayroll($data) {
        $payload = RBACMiddleware::requirePermission('payroll.process');
        $schoolId = $payload['school_id'];

        if (empty($data['period']) || empty($data['pay_date'])) {
            return $this->error('Period and pay date required', 400);
        }

        $this->db->beginTransaction();

        try {
            // Get all staff/teachers for school
            $sql = "SELECT id, salary, bank_account FROM staff WHERE school_id = ?";
            $stmt = $this->db->prepare($sql);
            $stmt->execute([$schoolId]);
            $employees = $stmt->fetchAll(PDO::FETCH_ASSOC);

            $processedCount = 0;

            foreach ($employees as $employee) {
                // Calculate payroll (basic implementation)
                $gross = $employee['salary'];
                $deductions = ceil($gross * 0.15); // 15% for taxes/deductions
                $net = $gross - $deductions;
                $payrollCode = $this->generateCode();

                // Insert payroll record
                $sql = "INSERT INTO payroll_records 
                        (school_id, employee_id, employee_type, gross_pay, deductions, net_pay, 
                         payroll_code, pay_date, status, created_at)
                        VALUES (?, ?, 'staff', ?, ?, ?, ?, ?, 'pending', NOW())";

                $stmt = $this->db->prepare($sql);
                $stmt->execute([$schoolId, $employee['id'], $gross, $deductions, $net, $payrollCode, $data['pay_date']]);
                $processedCount++;
            }

            $this->db->commit();

            return ApiResponse::wrap(['processed' => $processedCount,
                'period' => $data['period']
            ], "Payroll run complete for $processedCount employees");

        } catch (Exception $e) {
            $this->db->rollBack();
            return $this->error('Payroll run failed: ' . $e->getMessage(), 500);
        }
    }

    private function generateCode() {
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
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
?>
