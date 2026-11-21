<?php
/**
 * Reports & Analytics Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';

class ReportController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    private function dateRange(array $params,string $defaultStart,string $defaultEnd):array|false {
        $start=(string)($params['start_date']??$defaultStart);$end=(string)($params['end_date']??$defaultEnd);
        foreach([$start,$end]as$value){$date=DateTimeImmutable::createFromFormat('!Y-m-d',$value);if(!$date||$date->format('Y-m-d')!==$value)return false;}
        return $start<=$end?[$start,$end]:false;
    }

    // Index method - returns list of available reports
    public function index() {
        $payload=RBACMiddleware::requirePermission('reports.view');
        $schoolId=(int)$payload['school_id'];$leadership=in_array($payload['role'],[ROLE_ADMIN,ROLE_MASTER,ROLE_DEVELOPER],true);
        
        $stmt = $this->db->prepare("
                SELECT r.*, u.email as generated_by_email
                FROM reports r
                LEFT JOIN users u ON r.generated_by = u.id
                WHERE r.school_id = ?".($leadership?'':" AND r.report_type<>'financial'")."
                ORDER BY r.id DESC
                LIMIT 50
            ");
        $stmt->execute([$schoolId]);
        $reports=$stmt->fetchAll(\PDO::FETCH_ASSOC);
        
        // Return available report types and saved reports
        $types=[
                ['id' => 'attendance', 'name' => 'Attendance Report', 'description' => 'Student attendance summary by date range'],
                ['id' => 'academic', 'name' => 'Academic Report', 'description' => 'Grade distributions and subject performance'],
                ['id' => 'dashboard', 'name' => 'Dashboard Stats', 'description' => 'Overview statistics for the school']
            ];if($leadership)array_splice($types,1,0,[['id'=>'financial','name'=>'Financial Report','description'=>'Income, expenses, and outstanding fees']]);
        return ApiResponse::wrap(['available_types'=>$types,
            'saved_reports' => $reports
        ]);
    }

    public function getDashboardStats($schoolId) {
        // These legacy payloads include school financial statistics. Reuse the
        // existing financial-report permission; URL IDs cannot select a tenant.
        $actor = RBACMiddleware::requirePermission('reports.financial');
        if ((string)$schoolId !== (string)$actor['school_id']) {
            return ApiResponse::error('School access denied', 403);
        }
        $schoolId = (int)$actor['school_id'];

        $stats = [];

        // Students
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM students WHERE school_id = ? AND status = 'active'");
        $stmt->execute([$schoolId]);
        $result = $stmt->fetch(\PDO::FETCH_ASSOC);
        $stats['total_students'] = $result['count'];

        // Teachers
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM teachers WHERE school_id = ? AND status = 'active'");
        $stmt->execute([$schoolId]);
        $result = $stmt->fetch(\PDO::FETCH_ASSOC);
        $stats['total_teachers'] = $result['count'];

        // Parents
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM parents WHERE school_id = ? AND status = 'active'");
        $stmt->execute([$schoolId]);
        $result = $stmt->fetch(\PDO::FETCH_ASSOC);
        $stats['total_parents'] = $result['count'];

        // Classes
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM classes WHERE school_id = ? AND status = 'active'");
        $stmt->execute([$schoolId]);
        $result = $stmt->fetch(\PDO::FETCH_ASSOC);
        $stats['total_classes'] = $result['count'];

        // Today's attendance
        $stmt = $this->db->prepare("SELECT 
            COUNT(CASE WHEN status = 'present' THEN 1 END) as present,
            COUNT(CASE WHEN status = 'absent' THEN 1 END) as absent,
            COUNT(CASE WHEN status = 'late' THEN 1 END) as late
            FROM attendance WHERE school_id = ? AND date = CURDATE()");
        $stmt->execute([$schoolId]);
        $stats['attendance_today'] = $stmt->fetch(\PDO::FETCH_ASSOC);

        // Financial summary
        $stmt = $this->db->prepare("SELECT 
            SUM(CASE WHEN status = 'paid' THEN total_amount ELSE 0 END) as collected,
            SUM(CASE WHEN status IN ('issued', 'partial', 'overdue') THEN balance ELSE 0 END) as outstanding,
            COUNT(CASE WHEN status = 'overdue' THEN 1 END) as overdue_count
            FROM invoices WHERE school_id = ?");
        $stmt->execute([$schoolId]);
        $stats['finance'] = $stmt->fetch(\PDO::FETCH_ASSOC);

        // Upcoming events
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM events WHERE school_id = ? AND start_date >= CURDATE() AND start_date <= DATE_ADD(CURDATE(), INTERVAL 7 DAY)");
        $stmt->execute([$schoolId]);
        $result = $stmt->fetch(\PDO::FETCH_ASSOC);
        $stats['upcoming_events'] = $result['count'];

        return ApiResponse::wrap($stats, 'reports');
    }

    public function getAttendanceReport($params) {
        $user = RBACMiddleware::requirePermission('reports.view');
        $schoolId=(int)$user['school_id'];$range=$this->dateRange($params,date('Y-m-01'),date('Y-m-d'));if($range===false)return $this->error('Invalid date range',422);[$startDate,$endDate]=$range;
        $classId = isset($params['class_id']) ? (int)$params['class_id'] : null;

        $teacherScope = $user['role'] === 'teacher'
            ? ' AND s.class_id IN (SELECT tc.class_id FROM teacher_classes tc JOIN teachers t ON t.id=tc.teacher_id WHERE t.user_id=? AND t.school_id=?)'
            : '';

        $sql = "SELECT 
                s.id as student_id, CONCAT(s.first_name, ' ', s.last_name) as student_name,
                c.name as class_name,
                COUNT(CASE WHEN a.status = 'present' THEN 1 END) as present_days,
                COUNT(CASE WHEN a.status = 'absent' THEN 1 END) as absent_days,
                COUNT(CASE WHEN a.status = 'late' THEN 1 END) as late_days,
                COUNT(a.id) as total_days,
                ROUND(COUNT(CASE WHEN a.status = 'present' THEN 1 END) / NULLIF(COUNT(a.id), 0) * 100, 2) as attendance_rate
                FROM students s
                LEFT JOIN attendance a ON s.id = a.student_id AND a.date BETWEEN ? AND ?
                LEFT JOIN classes c ON s.class_id = c.id
                WHERE s.school_id = ? AND s.status = 'active'
                " . ($classId ? "AND s.class_id = ?" : "") . "
                {$teacherScope}
                GROUP BY s.id
                ORDER BY attendance_rate DESC";

        $params = [$startDate, $endDate, $schoolId];
        if ($classId) {
            $params[] = $classId;
        }

        if ($user['role'] === 'teacher') {
            $params[] = $user['user_id'];
            $params[] = $schoolId;
        }

        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);
        $report = $stmt->fetchAll(\PDO::FETCH_ASSOC);

        return ApiResponse::wrap($report, 'reports');
    }

    public function getFinancialReport($params) {
        $actor=RBACMiddleware::requirePermission('reports.financial');
        $schoolId=(int)$actor['school_id'];$range=$this->dateRange($params,date('Y-01-01'),date('Y-12-31'));if($range===false)return $this->error('Invalid date range',422);[$startDate,$endDate]=$range;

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
        $stmt->execute([$schoolId, $startDate, $endDate]);
        $incomeByMonth = $stmt->fetchAll(\PDO::FETCH_ASSOC);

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
        $stmt->execute([$schoolId]);
        $outstandingByGrade = $stmt->fetchAll(\PDO::FETCH_ASSOC);

        // Payment methods breakdown
        $sql = "SELECT 
                payment_method,
                SUM(amount) as total,
                COUNT(*) as count
                FROM payments 
                WHERE school_id = ? AND payment_date BETWEEN ? AND ? AND status = 'completed'
                GROUP BY payment_method";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId, $startDate, $endDate]);
        $paymentMethods = $stmt->fetchAll(\PDO::FETCH_ASSOC);

        return ApiResponse::wrap(['income_by_month' => $incomeByMonth,
            'outstanding_by_grade' => $outstandingByGrade,
            'payment_methods' => $paymentMethods
        ]);
    }

    public function getAcademicReport($params) {
        $user = RBACMiddleware::requirePermission('reports.view');
        $schoolId=(int)$user['school_id'];
        $term = isset($params['term']) ? (int)$params['term'] : null;
        $year = isset($params['year']) ? (int)$params['year'] : date('Y');
        $classId = isset($params['class_id']) ? (int)$params['class_id'] : null;
        if(($term!==null&&($term<1||$term>4))||$year<2000||$year>(int)date('Y')+1)return $this->error('Invalid academic period',422);

        $where = "WHERE g.school_id = ? AND g.academic_year = ?";
        $bindParams = [$schoolId, $year];

        if ($term) {
            $where .= " AND g.term = ?";
            $bindParams[] = $term;
        }

        if ($classId) {
            $where .= " AND g.class_id = ?";
            $bindParams[] = $classId;
        }

        // Match the already established assigned-class boundary of /reports/core.
        if ($user['role'] === 'teacher') {
            $where .= " AND g.class_id IN (SELECT tc.class_id FROM teacher_classes tc JOIN teachers t ON t.id=tc.teacher_id WHERE t.user_id=? AND t.school_id=?)";
            $bindParams[] = $user['user_id'];
            $bindParams[] = $schoolId;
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
        $stmt->execute($bindParams);
        $subjectAverages = $stmt->fetchAll(\PDO::FETCH_ASSOC);

        // Grade distribution
        $sql = "SELECT 
                g.grade_letter,
                COUNT(*) as count,
                ROUND(COUNT(*) / NULLIF((SELECT COUNT(*) FROM grades g {$where}), 0) * 100, 2) as percentage
                FROM grades g
                {$where}
                GROUP BY g.grade_letter
                ORDER BY g.grade_letter";

        $distParams = array_merge($bindParams, $bindParams);
        $stmt = $this->db->prepare($sql);
        $stmt->execute($distParams);
        $gradeDistribution = $stmt->fetchAll(\PDO::FETCH_ASSOC);

        return ApiResponse::wrap(['subject_averages' => $subjectAverages,
            'grade_distribution' => $gradeDistribution
        ]);
    }

    public function generateReport($data) {
        $user=RBACMiddleware::requirePermission('reports.generate');
        if(!in_array($data['report_type']??null,['attendance','academic','financial','dashboard'],true))return $this->error('Invalid report type',422);
        if(trim((string)($data['name']??''))===''||mb_strlen((string)$data['name'])>255)return $this->error('Valid report name is required',422);
        if(isset($data['description'])&&(!is_string($data['description'])||mb_strlen($data['description'])>10000))return $this->error('Invalid description',422);
        if(isset($data['parameters'])&&!is_array($data['parameters']))return $this->error('Invalid report parameters',422);

        $this->db->beginTransaction();
        try{
        // Save report record
        $sql = "INSERT INTO reports (school_id, report_type, name, description, parameters, generated_by)
                VALUES (?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $params=json_encode($data['parameters']??[],JSON_THROW_ON_ERROR);
        $stmt->execute([
            $user['school_id'],
            $data['report_type'],
            $data['name'],
            $data['description'] ?? null,
            $params,
            $user['user_id']
        ]);

        $id=$this->db->lastInsertId();(new DomainEventService($this->db))->append((int)$user['school_id'],(int)$user['user_id'],'report',(string)$id,'report.generated',['report_id'=>(string)$id,'report_type'=>(string)$data['report_type']],"report:{$id}:generated");$this->db->commit();return ApiResponse::wrap(['id'=>$id],'Report generated');
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    // Analytics predictions (mock AI)
    public function getPredictions($schoolId) {
        RBACMiddleware::requirePermission('analytics.view');
        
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

        return ApiResponse::wrap($predictions, 'reports');
    }

    public function getReportStats($schoolId) {
        // These legacy payloads include school financial statistics. Reuse the
        // existing financial-report permission; URL IDs cannot select a tenant.
        $actor = RBACMiddleware::requirePermission('reports.financial');
        if ((string)$schoolId !== (string)$actor['school_id']) {
            return ApiResponse::error('School access denied', 403);
        }
        $schoolId = (int)$actor['school_id'];

        $payload = AuthMiddleware::authenticate();
        
        $schoolId = (int)$schoolId;
        
        return ApiResponse::wrap(['students_enrolled' => 450,
            'active_staff' => 25,
            'financial_balance' => 250000,
            'attendance_rate' => 92.5,
            'average_grade' => 72,
            'pending_invoices' => 15,
            'outstanding_amount' => 125000
        ]);
    }

    public function getAnalyticsData($params = []) {
        $payload = AuthMiddleware::authenticate();
        
        $schoolId = $payload['school_id'] ?? 1;
        $type = isset($params['type']) ? trim($params['type']) : 'overview';
        $timeRange = isset($params['time_range']) ? trim($params['time_range']) : 'month';
        
        $data = [];
        
        if ($type === 'overview' || $type === 'all') {
            $data['overview'] = [
                'total_students' => 450,
                'total_staff' => 25,
                'total_classes' => 18,
                'total_subjects' => 12
            ];
        }
        
        if ($type === 'attendance' || $type === 'all') {
            $data['attendance'] = [
                'present' => 398,
                'absent' => 32,
                'late' => 15,
                'excused' => 5,
                'rate' => 92.5
            ];
        }
        
        if ($type === 'financial' || $type === 'all') {
            $data['financial'] = [
                'total_invoiced' => 500000,
                'total_collected' => 375000,
                'outstanding' => 125000,
                'collection_rate' => 75
            ];
        }
        
        if ($type === 'academic' || $type === 'all') {
            $data['academic'] = [
                'average_grade' => 72,
                'grades_distribution' => [
                    'A' => 45,
                    'B' => 120,
                    'C' => 180,
                    'D' => 85,
                    'F' => 20
                ],
                'pass_rate' => 88.5
            ];
        }
        
        return ApiResponse::wrap($data, 'reports');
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
