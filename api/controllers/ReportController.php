<?php
/**
 * Reports & Analytics Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class ReportController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
        $this->rbac = new RBACMiddleware();
    }

    public function getDashboardStats($schoolId) {
        $stats = [];

        // Students
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM students WHERE school_id = ? AND status = 'active'");
        $stmt->bind_param("i", $schoolId);
        $stmt->execute();
        $stats['total_students'] = $stmt->get_result()->fetch_assoc()['count'];

        // Teachers
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM teachers WHERE school_id = ? AND status = 'active'");
        $stmt->bind_param("i", $schoolId);
        $stmt->execute();
        $stats['total_teachers'] = $stmt->get_result()->fetch_assoc()['count'];

        // Parents
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM parents WHERE school_id = ? AND status = 'active'");
        $stmt->bind_param("i", $schoolId);
        $stmt->execute();
        $stats['total_parents'] = $stmt->get_result()->fetch_assoc()['count'];

        // Classes
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM classes WHERE school_id = ? AND status = 'active'");
        $stmt->bind_param("i", $schoolId);
        $stmt->execute();
        $stats['total_classes'] = $stmt->get_result()->fetch_assoc()['count'];

        // Today's attendance
        $stmt = $this->db->prepare("SELECT 
            COUNT(CASE WHEN status = 'present' THEN 1 END) as present,
            COUNT(CASE WHEN status = 'absent' THEN 1 END) as absent,
            COUNT(CASE WHEN status = 'late' THEN 1 END) as late
            FROM attendance WHERE school_id = ? AND date = CURDATE()");
        $stmt->bind_param("i", $schoolId);
        $stmt->execute();
        $stats['attendance_today'] = $stmt->get_result()->fetch_assoc();

        // Financial summary
        $stmt = $this->db->prepare("SELECT 
            SUM(CASE WHEN status = 'paid' THEN total_amount ELSE 0 END) as collected,
            SUM(CASE WHEN status IN ('issued', 'partial', 'overdue') THEN balance ELSE 0 END) as outstanding,
            COUNT(CASE WHEN status = 'overdue' THEN 1 END) as overdue_count
            FROM invoices WHERE school_id = ?");
        $stmt->bind_param("i", $schoolId);
        $stmt->execute();
        $stats['finance'] = $stmt->get_result()->fetch_assoc();

        // Upcoming events
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM events WHERE school_id = ? AND start_date >= CURDATE() AND start_date <= DATE_ADD(CURDATE(), INTERVAL 7 DAY)");
        $stmt->bind_param("i", $schoolId);
        $stmt->execute();
        $stats['upcoming_events'] = $stmt->get_result()->fetch_assoc()['count'];

        return $this->success($stats);
    }

    public function getAttendanceReport($params) {
        $this->rbac->requirePermission('reports.view');
        
        $schoolId = (int)$params['school_id'];
        $startDate = $params['start_date'] ?? date('Y-m-01');
        $endDate = $params['end_date'] ?? date('Y-m-d');
        $classId = isset($params['class_id']) ? (int)$params['class_id'] : null;

        $where = "WHERE a.school_id = ? AND a.date BETWEEN ? AND ?";
        $bindParams = [$schoolId, $startDate, $endDate];
        $types = "iss";

        if ($classId) {
            $where .= " AND s.class_id = ?";
            $bindParams[] = $classId;
            $types .= "i";
        }

        $sql = "SELECT 
                s.id as student_id, CONCAT(s.first_name, ' ', s.last_name) as student_name,
                c.name as class_name,
                COUNT(CASE WHEN a.status = 'present' THEN 1 END) as present_days,
                COUNT(CASE WHEN a.status = 'absent' THEN 1 END) as absent_days,
                COUNT(CASE WHEN a.status = 'late' THEN 1 END) as late_days,
                COUNT(a.id) as total_days,
                ROUND(COUNT(CASE WHEN a.status = 'present' THEN 1 END) / COUNT(a.id) * 100, 2) as attendance_rate
                FROM students s
                LEFT JOIN attendance a ON s.id = a.student_id AND a.date BETWEEN ? AND ?
                LEFT JOIN classes c ON s.class_id = c.id
                WHERE s.school_id = ? AND s.status = 'active'
                " . ($classId ? "AND s.class_id = ?" : "") . "
                GROUP BY s.id
                ORDER BY attendance_rate DESC";

        $reportParams = [$startDate, $endDate, $schoolId];
        $reportTypes = "ssi";
        if ($classId) {
            $reportParams[] = $classId;
            $reportTypes .= "i";
        }

        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($reportTypes, ...$reportParams);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $report = [];
        while ($row = $result->fetch_assoc()) {
            $report[] = $row;
        }

        return $this->success($report);
    }

    public function getFinancialReport($params) {
        $this->rbac->requirePermission('reports.financial');
        
        $schoolId = (int)$params['school_id'];
        $startDate = $params['start_date'] ?? date('Y-01-01');
        $endDate = $params['end_date'] ?? date('Y-12-31');

        // Income by month
        $sql = "SELECT 
                DATE_FORMAT(payment_date, '%Y-%m') as month,
                SUM(amount) as total,
                COUNT(*) as count
                FROM payments 
                WHERE school_id = ? AND payment_date BETWEEN ? AND ? AND status = 'completed'
                GROUP BY DATE_FORMAT(payment_date, '%Y-%m')
                ORDER BY month";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("iss", $schoolId, $startDate, $endDate);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $incomeByMonth = [];
        while ($row = $result->fetch_assoc()) {
            $incomeByMonth[] = $row;
        }

        // Outstanding by grade
        $sql = "SELECT 
                s.grade,
                COUNT(DISTINCT i.student_id) as student_count,
                SUM(i.balance) as total_outstanding
                FROM invoices i
                INNER JOIN students s ON i.student_id = s.id
                WHERE i.school_id = ? AND i.status IN ('issued', 'partial', 'overdue')
                GROUP BY s.grade
                ORDER BY s.grade";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $schoolId);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $outstandingByGrade = [];
        while ($row = $result->fetch_assoc()) {
            $outstandingByGrade[] = $row;
        }

        // Payment methods breakdown
        $sql = "SELECT 
                payment_method,
                SUM(amount) as total,
                COUNT(*) as count
                FROM payments 
                WHERE school_id = ? AND payment_date BETWEEN ? AND ? AND status = 'completed'
                GROUP BY payment_method";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("iss", $schoolId, $startDate, $endDate);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $paymentMethods = [];
        while ($row = $result->fetch_assoc()) {
            $paymentMethods[] = $row;
        }

        return $this->success([
            'income_by_month' => $incomeByMonth,
            'outstanding_by_grade' => $outstandingByGrade,
            'payment_methods' => $paymentMethods
        ]);
    }

    public function getAcademicReport($params) {
        $this->rbac->requirePermission('reports.view');
        
        $schoolId = (int)$params['school_id'];
        $term = isset($params['term']) ? (int)$params['term'] : null;
        $year = isset($params['year']) ? (int)$params['year'] : date('Y');
        $classId = isset($params['class_id']) ? (int)$params['class_id'] : null;

        $where = "WHERE g.school_id = ? AND g.academic_year = ?";
        $bindParams = [$schoolId, $year];
        $types = "ii";

        if ($term) {
            $where .= " AND g.term = ?";
            $bindParams[] = $term;
            $types .= "i";
        }

        if ($classId) {
            $where .= " AND g.class_id = ?";
            $bindParams[] = $classId;
            $types .= "i";
        }

        // Subject averages
        $sql = "SELECT 
                sub.name as subject_name,
                AVG(g.percentage) as average,
                MIN(g.percentage) as lowest,
                MAX(g.percentage) as highest,
                COUNT(g.id) as student_count
                FROM grades g
                INNER JOIN subjects sub ON g.subject_id = sub.id
                {$where}
                GROUP BY sub.id
                ORDER BY average DESC";

        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$bindParams);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $subjectAverages = [];
        while ($row = $result->fetch_assoc()) {
            $subjectAverages[] = $row;
        }

        // Grade distribution
        $sql = "SELECT 
                g.grade_letter,
                COUNT(*) as count,
                ROUND(COUNT(*) / (SELECT COUNT(*) FROM grades WHERE school_id = ? AND academic_year = ?) * 100, 2) as percentage
                FROM grades g
                {$where}
                GROUP BY g.grade_letter
                ORDER BY g.grade_letter";

        $distParams = array_merge([$schoolId, $year], $bindParams);
        $distTypes = "ii" . $types;

        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($distTypes, ...$distParams);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $gradeDistribution = [];
        while ($row = $result->fetch_assoc()) {
            $gradeDistribution[] = $row;
        }

        return $this->success([
            'subject_averages' => $subjectAverages,
            'grade_distribution' => $gradeDistribution
        ]);
    }

    public function generateReport($data) {
        $this->rbac->requirePermission('reports.generate');
        $user = $this->auth->authenticate();

        // Save report record
        $sql = "INSERT INTO reports (school_id, report_type, name, description, parameters, generated_by)
                VALUES (?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $params = json_encode($data['parameters'] ?? []);
        $stmt->bind_param("issssi",
            $data['school_id'],
            $data['report_type'],
            $data['name'],
            $data['description'] ?? null,
            $params,
            $user['user_id']
        );

        if ($stmt->execute()) {
            return $this->success(['id' => $this->db->insert_id], 'Report generated');
        }

        return $this->error('Failed to generate report', 500);
    }

    // Analytics predictions (mock AI)
    public function getPredictions($schoolId) {
        $this->rbac->requirePermission('analytics.view');
        
        // Mock AI predictions based on patterns
        $predictions = [
            'attendance' => [
                'trend' => 'stable',
                'prediction' => 'Attendance expected to remain around 92% next month',
                'risk_students' => 5
            ],
            'finance' => [
                'trend' => 'improving',
                'prediction' => 'Collections expected to increase by 8% based on payment patterns',
                'at_risk_amount' => 45000
            ],
            'academic' => [
                'trend' => 'stable',
                'prediction' => 'Average grades expected to remain consistent',
                'improvement_areas' => ['Mathematics', 'Physical Science']
            ]
        ];

        return $this->success($predictions);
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
