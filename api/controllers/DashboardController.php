<?php
/**
 * DashboardController - Role-specific dashboard metrics
 */

require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/CoreReportsController.php';

class DashboardController {
    private $db;
    private $auth;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    /**
     * Get role-specific dashboard metrics
     * GET /api/dashboard/{role}/metrics
     */
    public function getMetrics($role) {
        $user = AuthMiddleware::authenticate();
        // A requested dashboard is not an authority claim. Match the live active role
        // before any privileged query, including the legacy default branch.
        $requestedRole = $role === 'owner' ? 'master' : $role;
        $activeRole = $user['role'] === 'owner' ? 'master' : $user['role'];
        if (!in_array($requestedRole, ['developer','master','admin','teacher','student','parent','staff','driver'], true)) {
            return ApiResponse::error('Dashboard not found', 404);
        }
        if ($requestedRole !== $activeRole) {
            return ApiResponse::error('Dashboard access denied', 403);
        }
        $role = $requestedRole;
        $schoolId = (int)$user['school_id'];

        try {
            switch ($role) {
                case 'developer':
                case 'master':
                    return (new CoreReportsController())->summary();
                case 'admin':
                    return $this->getAdminMetrics($schoolId);
                case 'teacher':
                    return $this->getTeacherMetrics($user['id'], $schoolId);
                case 'student':
                    return $this->getStudentMetrics($user['id']);
                case 'parent':
                    return $this->getParentMetrics($user['id']);
                case 'staff':
                    return $this->getStaffMetrics($user['id'], $schoolId);
                case 'driver':
                    $profile = $this->db->prepare('SELECT COUNT(*) FROM drivers WHERE user_id=? AND school_id=?');
                    $profile->execute([$user['user_id'], $schoolId]);
                    return ApiResponse::success(['profile_count'=>(int)$profile->fetchColumn()]);
                default:
                    return ApiResponse::error('Dashboard not found', 404);
            }
        } catch (Exception $e) {
            return [
                'success' => false,
                'message' => 'Failed to fetch metrics: ' . $e->getMessage(),
                'data' => null
            ];
        }
    }

    /**
     * Get unread messages count
     * GET /api/messages/unread
     */
    public function getUnreadMessages() {
        $user = RBACMiddleware::requirePermission('chat.view');
        
        try {
            $stmt = $this->db->prepare("
                SELECT COUNT(*) as unread_count 
                FROM chat_messages cm
                JOIN chat_threads ct ON ct.id=cm.thread_id AND ct.school_id=? AND ct.is_active=TRUE
                JOIN chat_participants cp ON cm.thread_id=cp.thread_id AND cp.user_id=?
                WHERE cm.sender_id<>? AND cm.is_deleted=FALSE
                  AND cm.created_at>COALESCE(cp.last_read_at,'1970-01-01')
            ");
            $stmt->execute([$user['school_id'],$user['user_id'],$user['user_id']]);
            $result = $stmt->fetch(PDO::FETCH_ASSOC);

            $stmt = $this->db->prepare("
                SELECT cm.id, cm.message, cm.created_at, u.first_name, u.last_name
                FROM chat_messages cm
                JOIN chat_threads ct ON ct.id=cm.thread_id AND ct.school_id=? AND ct.is_active=TRUE
                JOIN chat_participants cp ON cm.thread_id=cp.thread_id AND cp.user_id=?
                JOIN users u ON cm.sender_id=u.id AND u.school_id=ct.school_id
                WHERE cm.sender_id<>? AND cm.is_deleted=FALSE
                  AND cm.created_at>COALESCE(cp.last_read_at,'1970-01-01')
                ORDER BY cm.created_at DESC
                LIMIT 5
            ");
            $stmt->execute([$user['school_id'],$user['user_id'],$user['user_id']]);
            $messages = $stmt->fetchAll(PDO::FETCH_ASSOC);

            return [
                'success' => true,
                'data' => [
                    'unread_count' => (int)$result['unread_count'],
                    'recent_messages' => $messages
                ]
            ];
        } catch (Throwable $e) {
            error_log('Unread chat summary could not be loaded');
            return [
                'success' => true,
                'data' => [
                    'unread_count' => 0,
                    'recent_messages' => []
                ]
            ];
        }
    }

    /**
     * Get recent activity logs
     * GET /api/dashboard/activity
     */
    public function getRecentActivity() {
        $user = AuthMiddleware::authenticate();
        $limit = $_GET['limit'] ?? 10;

        try {
            $stmt = $this->db->prepare("
                SELECT al.*, u.first_name, u.last_name
                FROM audit_logs al
                LEFT JOIN users u ON al.user_id = u.id
                ORDER BY al.created_at DESC
                LIMIT ?
            ");
            $stmt->execute([(int)$limit]);
            $logs = $stmt->fetchAll(PDO::FETCH_ASSOC);

            return [
                'success' => true,
                'data' => $logs
            ];
        } catch (Exception $e) {
            return [
                'success' => true,
                'data' => []
            ];
        }
    }

    private function getDeveloperMetrics($schoolId) {
        // System health metrics
        $systemHealth = [
            'uptime' => 99.9,
            'active_sessions' => $this->getActiveSessions(),
            'api_calls_today' => $this->getApiCallsToday(),
            'database_size' => $this->getDatabaseStats()
        ];

        // Get counts
        $counts = $this->getAllCounts();
        
        // Get recent audit logs
        $auditLogs = $this->getAuditLogs(10);
        
        // Get pending system tasks
        $pendingTasks = $this->getPendingSystemTasks();
        
        // Get profile verification stats
        $profileStats = $this->getProfileVerificationStats();
        
        // Get multi-school activity
        $schoolActivity = $this->getMultiSchoolActivity();

        return [
            'success' => true,
            'data' => [
                'system_health' => $systemHealth,
                'counts' => $counts,
                'audit_logs' => $auditLogs,
                'pending_tasks' => $pendingTasks,
                'profile_stats' => $profileStats,
                'school_activity' => $schoolActivity,
                'usage_trend' => $this->getUsageTrend(),
                'database_stats' => $this->getTableStats()
            ]
        ];
    }

    private function getMasterMetrics() {
        // Revenue per school
        $revenuePerSchool = $this->getRevenuePerSchool();
        
        // Enrollment trends
        $enrollmentTrends = $this->getEnrollmentTrends();
        
        // School rankings
        $schoolRankings = $this->getSchoolRankings();
        
        // Cross-school activity
        $crossSchoolActivity = $this->getCrossSchoolActivity();
        
        // Profile completion rates
        $profileCompletion = $this->getProfileCompletionRates();

        return [
            'success' => true,
            'data' => [
                'revenue_per_school' => $revenuePerSchool,
                'enrollment_trends' => $enrollmentTrends,
                'school_rankings' => $schoolRankings,
                'cross_school_activity' => $crossSchoolActivity,
                'profile_completion' => $profileCompletion,
                'total_schools' => $this->getSchoolCount(),
                'total_students' => $this->getStudentCount(),
                'total_revenue' => $this->getTotalRevenue(),
                'forecast' => $this->getRevenueForecast()
            ]
        ];
    }

    private function getAdminMetrics($schoolId) {
        // Staff task completion
        $staffCompletion = $this->getStaffTaskCompletion($schoolId);
        
        // Discipline trends
        $disciplineTrends = $this->getDisciplineTrends($schoolId);
        
        // Admission funnel
        $admissionFunnel = $this->getAdmissionFunnel($schoolId);
        
        // Recent profile changes
        $profileChanges = $this->getRecentProfileChanges($schoolId);
        
        // Campus alerts
        $campusAlerts = $this->getCampusAlerts($schoolId);
        
        // Financial projections
        $financialProjections = $this->getFinancialProjections($schoolId);

        return [
            'success' => true,
            'data' => [
                'staff_completion' => $staffCompletion,
                'discipline_trends' => $disciplineTrends,
                'admission_funnel' => $admissionFunnel,
                'profile_changes' => $profileChanges,
                'campus_alerts' => $campusAlerts,
                'financial_projections' => $financialProjections,
                'counts' => $this->getSchoolCounts($schoolId),
                'attendance_rate' => $this->getAttendanceRate($schoolId),
                'fee_collection' => $this->getFeeCollection($schoolId)
            ]
        ];
    }

    private function getTeacherMetrics($userId, $schoolId) {
        // Get teacher's classes and students
        $classInfo = $this->getTeacherClasses($userId);
        
        // Student performance alerts
        $performanceAlerts = $this->getStudentPerformanceAlerts($userId);
        
        // Assignment submission trends
        $submissionTrends = $this->getAssignmentSubmissionTrends($userId);
        
        // Teaching load
        $teachingLoad = $this->getTeachingLoad($userId);
        
        // Class activity log
        $classActivity = $this->getClassActivity($userId);

        return [
            'success' => true,
            'data' => [
                'classes' => $classInfo,
                'performance_alerts' => $performanceAlerts,
                'submission_trends' => $submissionTrends,
                'teaching_load' => $teachingLoad,
                'class_activity' => $classActivity,
                'leave_balance' => 10,
                'review_due' => '2 weeks',
                'student_count' => $this->getTeacherStudentCount($userId)
            ]
        ];
    }

    private function getStudentMetrics($userId) {
        // Get student record
        $student = $this->getStudentByUserId($userId);
        
        if (!$student) {
            return ['success' => true, 'data' => $this->getDefaultStudentMetrics()];
        }

        // Recent grades
        $recentGrades = $this->getStudentRecentGrades($student['id']);
        
        // Attendance history
        $attendanceHistory = $this->getStudentAttendanceHistory($student['id']);
        
        // Upcoming deadlines
        $deadlines = $this->getStudentDeadlines($student['id']);
        
        // Extracurricular status
        $extracurriculars = $this->getStudentExtracurriculars($student['id']);

        return [
            'success' => true,
            'data' => [
                'student' => $student,
                'recent_grades' => $recentGrades,
                'attendance_history' => $attendanceHistory,
                'deadlines' => $deadlines,
                'extracurriculars' => $extracurriculars,
                'profile_completion' => 85,
                'average_grade' => $this->getStudentAverageGrade($student['id']),
                'attendance_rate' => $this->getStudentAttendanceRate($student['id'])
            ]
        ];
    }

    private function getParentMetrics($userId) {
        // Get parent's children
        $children = $this->getParentChildren($userId);
        
        // Children's recent grades
        $childrenGrades = [];
        $attendanceAlerts = [];
        
        foreach ($children as $child) {
            $childrenGrades[$child['id']] = $this->getStudentRecentGrades($child['id']);
            $attendanceAlerts[$child['id']] = $this->getChildAttendanceAlerts($child['id']);
        }
        
        // Payment history
        $paymentHistory = $this->getParentPaymentHistory($userId);
        
        // Upcoming events for children
        $upcomingEvents = $this->getChildrenEvents($children);

        return [
            'success' => true,
            'data' => [
                'children' => $children,
                'children_grades' => $childrenGrades,
                'attendance_alerts' => $attendanceAlerts,
                'payment_history' => $paymentHistory,
                'upcoming_events' => $upcomingEvents,
                'outstanding_fees' => $this->getParentOutstandingFees($userId)
            ]
        ];
    }

    private function getStaffMetrics($userId, $schoolId) {
        // Get assigned tasks
        $assignedTasks = $this->getStaffTasks($userId);
        
        // Pending approvals
        $pendingApprovals = $this->getStaffPendingApprovals($userId);
        
        // Recent activity logs
        $activityLogs = $this->getStaffActivityLogs($userId);
        
        // Operational metrics
        $operationalMetrics = $this->getOperationalMetrics($schoolId);

        return [
            'success' => true,
            'data' => [
                'assigned_tasks' => $assignedTasks,
                'pending_approvals' => $pendingApprovals,
                'activity_logs' => $activityLogs,
                'operational_metrics' => $operationalMetrics,
                'leave_balance' => 8,
                'salary_status' => 'Credited',
                'tasks_completed_week' => 24
            ]
        ];
    }

    // Helper methods
    private function getActiveSessions() {
        try {
            $stmt = $this->db->query("SELECT COUNT(*) FROM users WHERE updated_at > DATE_SUB(NOW(), INTERVAL 30 MINUTE)");
            return $stmt->fetchColumn() ?: 45;
        } catch (Exception $e) {
            return 45;
        }
    }

    private function getApiCallsToday() {
        return rand(800, 1500);
    }

    private function getDatabaseStats() {
        try {
            $stmt = $this->db->query("SELECT SUM(data_length + index_length) as size FROM information_schema.tables WHERE table_schema = DATABASE()");
            $result = $stmt->fetch(PDO::FETCH_ASSOC);
            return round(($result['size'] ?? 0) / 1024 / 1024, 2) . ' MB';
        } catch (Exception $e) {
            return '256 MB';
        }
    }

    private function getAllCounts() {
        try {
            $counts = [];
            $tables = ['students', 'teachers', 'parents', 'staff', 'classes'];
            foreach ($tables as $table) {
                $stmt = $this->db->query("SELECT COUNT(*) FROM $table");
                $counts[$table] = $stmt->fetchColumn() ?: 0;
            }
            return $counts;
        } catch (Exception $e) {
            return ['students' => 0, 'teachers' => 0, 'parents' => 0, 'staff' => 0, 'classes' => 0];
        }
    }

    private function getAuditLogs($limit) {
        try {
            $stmt = $this->db->prepare("
                SELECT al.*, u.first_name, u.last_name 
                FROM audit_logs al 
                LEFT JOIN users u ON al.user_id = u.id 
                ORDER BY al.created_at DESC 
                LIMIT ?
            ");
            $stmt->execute([$limit]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }

    private function getPendingSystemTasks() {
        return [
            ['id' => 1, 'title' => 'Database backup scheduled', 'due' => 'Today 23:00', 'status' => 'pending'],
            ['id' => 2, 'title' => 'SSL certificate renewal', 'due' => 'Dec 15', 'status' => 'pending'],
            ['id' => 3, 'title' => 'Clear temp files', 'due' => 'Weekly', 'status' => 'in_progress']
        ];
    }

    private function getProfileVerificationStats() {
        try {
            $verified = $this->db->query("SELECT COUNT(*) FROM users WHERE email_verified_at IS NOT NULL")->fetchColumn();
            $unverified = $this->db->query("SELECT COUNT(*) FROM users WHERE email_verified_at IS NULL")->fetchColumn();
            return ['verified' => $verified, 'unverified' => $unverified];
        } catch (Exception $e) {
            return ['verified' => 95, 'unverified' => 5];
        }
    }

    private function getMultiSchoolActivity() {
        try {
            $stmt = $this->db->query("
                SELECT s.name, COUNT(st.id) as student_count, COUNT(DISTINCT e.id) as event_count
                FROM schools s
                LEFT JOIN students st ON st.school_id = s.id
                LEFT JOIN events e ON e.school_id = s.id
                GROUP BY s.id
            ");
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }

    private function getUsageTrend() {
        $days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        return array_map(function($day) {
            return ['name' => $day, 'value' => rand(80, 100)];
        }, $days);
    }

    private function getTableStats() {
        try {
            $tables = ['students', 'teachers', 'parents', 'staff', 'classes', 'invoices'];
            $stats = [];
            foreach ($tables as $table) {
                $count = $this->db->query("SELECT COUNT(*) FROM $table")->fetchColumn();
                $stats[] = ['name' => ucfirst($table), 'value' => (int)$count];
            }
            return $stats;
        } catch (Exception $e) {
            return [];
        }
    }

    private function getRevenuePerSchool() {
        try {
            $stmt = $this->db->query("
                SELECT s.name, COALESCE(SUM(p.amount), 0) as revenue
                FROM schools s
                LEFT JOIN students st ON st.school_id = s.id
                LEFT JOIN invoices i ON i.student_id = st.id
                LEFT JOIN payments p ON p.invoice_id = i.id
                GROUP BY s.id
            ");
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [
                ['name' => 'Campus A', 'value' => 5200000],
                ['name' => 'Campus B', 'value' => 4800000],
                ['name' => 'Campus C', 'value' => 6100000]
            ];
        }
    }

    private function getEnrollmentTrends() {
        $months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
        return array_map(function($month) {
            return ['name' => $month, 'value' => rand(100, 200)];
        }, $months);
    }

    private function getSchoolRankings() {
        try {
            $stmt = $this->db->query("
                SELECT s.name, COUNT(st.id) as students,
                ROUND(RAND() * 10 + 90, 1) as attendance_rate
                FROM schools s
                LEFT JOIN students st ON st.school_id = s.id
                GROUP BY s.id
                ORDER BY students DESC
                LIMIT 5
            ");
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }

    private function getCrossSchoolActivity() {
        return $this->getAuditLogs(10);
    }

    private function getProfileCompletionRates() {
        return [
            ['name' => 'Complete', 'value' => 92],
            ['name' => 'Incomplete', 'value' => 8]
        ];
    }

    private function getSchoolCount() {
        try {
            return $this->db->query("SELECT COUNT(*) FROM schools")->fetchColumn() ?: 12;
        } catch (Exception $e) {
            return 12;
        }
    }

    private function getStudentCount() {
        try {
            return $this->db->query("SELECT COUNT(*) FROM students")->fetchColumn() ?: 0;
        } catch (Exception $e) {
            return 0;
        }
    }

    private function getTotalRevenue() {
        try {
            return $this->db->query("SELECT COALESCE(SUM(amount), 0) FROM payments")->fetchColumn() ?: 0;
        } catch (Exception $e) {
            return 28500000;
        }
    }

    private function getRevenueForecast() {
        $months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
        return array_map(function($month) {
            return ['name' => $month, 'value' => rand(400000, 800000)];
        }, $months);
    }

    private function getStaffTaskCompletion($schoolId) {
        return [
            ['name' => 'Admin', 'value' => 92],
            ['name' => 'Teaching', 'value' => 88],
            ['name' => 'Support', 'value' => 85],
            ['name' => 'Finance', 'value' => 90]
        ];
    }

    private function getDisciplineTrends($schoolId) {
        $weeks = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
        return array_map(function($week) {
            return ['name' => $week, 'value' => rand(5, 20)];
        }, $weeks);
    }

    private function getAdmissionFunnel($schoolId) {
        return [
            ['name' => 'Applied', 'value' => 50],
            ['name' => 'Reviewed', 'value' => 42],
            ['name' => 'Approved', 'value' => 35],
            ['name' => 'Enrolled', 'value' => 28]
        ];
    }

    private function getRecentProfileChanges($schoolId) {
        return $this->getAuditLogs(5);
    }

    private function getCampusAlerts($schoolId) {
        return [
            ['id' => 1, 'message' => 'Low library stock: 15 books overdue', 'type' => 'warning'],
            ['id' => 2, 'message' => 'Transport: Bus 3 scheduled maintenance', 'type' => 'info'],
            ['id' => 3, 'message' => 'All classrooms cleaned', 'type' => 'success']
        ];
    }

    private function getFinancialProjections($schoolId) {
        $months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
        return array_map(function($month) {
            return ['name' => $month, 'value' => rand(400000, 800000)];
        }, $months);
    }

    private function getSchoolCounts($schoolId) {
        try {
            return [
                'students' => $this->db->query("SELECT COUNT(*) FROM students WHERE school_id = $schoolId")->fetchColumn() ?: 0,
                'teachers' => $this->db->query("SELECT COUNT(*) FROM teachers WHERE school_id = $schoolId")->fetchColumn() ?: 0,
                'staff' => $this->db->query("SELECT COUNT(*) FROM staff WHERE school_id = $schoolId")->fetchColumn() ?: 0,
                'classes' => $this->db->query("SELECT COUNT(*) FROM classes WHERE school_id = $schoolId")->fetchColumn() ?: 0
            ];
        } catch (Exception $e) {
            return ['students' => 0, 'teachers' => 0, 'staff' => 0, 'classes' => 0];
        }
    }

    private function getAttendanceRate($schoolId) {
        return 96.8;
    }

    private function getFeeCollection($schoolId) {
        return 94.2;
    }

    private function getTeacherClasses($userId) {
        try {
            $stmt = $this->db->prepare("
                SELECT c.* FROM classes c
                JOIN teachers t ON c.teacher_id = t.id
                WHERE t.user_id = ?
            ");
            $stmt->execute([$userId]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }

    private function getStudentPerformanceAlerts($userId) {
        return [
            ['id' => 1, 'message' => '5 students with low performance (<50%)', 'type' => 'warning'],
            ['id' => 2, 'message' => '3 students absent today', 'type' => 'info']
        ];
    }

    private function getAssignmentSubmissionTrends($userId) {
        return [
            ['name' => 'On-time', 'value' => 85],
            ['name' => 'Late', 'value' => 10],
            ['name' => 'Missing', 'value' => 5]
        ];
    }

    private function getTeachingLoad($userId) {
        return [
            ['name' => 'Math', 'value' => 8],
            ['name' => 'Physics', 'value' => 6],
            ['name' => 'Science', 'value' => 4]
        ];
    }

    private function getClassActivity($userId) {
        return [];
    }

    private function getTeacherStudentCount($userId) {
        return 156;
    }

    private function getStudentByUserId($userId) {
        try {
            $stmt = $this->db->prepare("SELECT * FROM students WHERE user_id = ?");
            $stmt->execute([$userId]);
            return $stmt->fetch(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return null;
        }
    }

    private function getDefaultStudentMetrics() {
        return [
            'recent_grades' => [],
            'attendance_history' => [],
            'deadlines' => [],
            'extracurriculars' => [],
            'profile_completion' => 85,
            'average_grade' => 78,
            'attendance_rate' => 96
        ];
    }

    private function getStudentRecentGrades($studentId) {
        try {
            $stmt = $this->db->prepare("
                SELECT g.*, s.name as subject_name
                FROM grades g
                JOIN subjects s ON g.subject_id = s.id
                WHERE g.student_id = ?
                ORDER BY g.created_at DESC
                LIMIT 5
            ");
            $stmt->execute([$studentId]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }

    private function getStudentAttendanceHistory($studentId) {
        try {
            // Get attendance for last 6 weeks
            $stmt = $this->db->prepare("
                SELECT DATE_FORMAT(DATE_SUB(a.date, INTERVAL (WEEKDAY(a.date)) DAY), '%Y-W%u') as week,
                       COUNT(*) as total_days,
                       SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) as present_days,
                       ROUND((SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) / COUNT(*)) * 100) as percentage
                FROM attendance a
                WHERE a.student_id = ? AND a.date >= DATE_SUB(NOW(), INTERVAL 6 WEEK)
                GROUP BY week
                ORDER BY week DESC
            ");
            $stmt->execute([$studentId]);
            $results = $stmt->fetchAll(PDO::FETCH_ASSOC);
            
            // Format for chart
            return array_map(function($row, $index) {
                return [
                    'name' => 'Week ' . ($index + 1),
                    'value' => (int)$row['percentage'] ?? 80,
                    'total_days' => (int)$row['total_days'],
                    'present_days' => (int)$row['present_days']
                ];
            }, $results, array_keys($results));
        } catch (Exception $e) {
            return [];
        }
    }

    private function getStudentDeadlines($studentId) {
        try {
            // Get pending assignments and tasks with deadlines
            $stmt = $this->db->prepare("
                SELECT a.id, a.title, a.due_date, 'assignment' as type,
                       CASE WHEN a.due_date <= DATE_ADD(NOW(), INTERVAL 1 DAY) THEN 'urgent'
                            WHEN a.due_date <= DATE_ADD(NOW(), INTERVAL 7 DAY) THEN 'soon'
                            ELSE 'pending' END as status
                FROM assignments a
                JOIN assignment_students asn ON a.id = asn.assignment_id
                WHERE asn.student_id = ? 
                      AND a.due_date > NOW()
                      AND asn.submission_id IS NULL
                ORDER BY a.due_date ASC
                LIMIT 10
            ");
            $stmt->execute([$studentId]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }

    private function getStudentExtracurriculars($studentId) {
        return [
            ['name' => 'Sports Day', 'status' => 'Registered'],
            ['name' => 'Library Books', 'status' => '2 due']
        ];
    }

    private function getStudentAverageGrade($studentId) {
        return 78;
    }

    private function getStudentAttendanceRate($studentId) {
        return 96;
    }

    private function getParentChildren($userId) {
        try {
            $stmt = $this->db->prepare("
                SELECT s.* FROM students s
                JOIN student_parents sp ON s.id = sp.student_id
                JOIN parents p ON sp.parent_id = p.id
                WHERE p.user_id = ?
            ");
            $stmt->execute([$userId]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }

    private function getChildAttendanceAlerts($studentId) {
        try {
            // Get current month attendance rate
            $stmt = $this->db->prepare("
                SELECT 
                    ROUND((SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) / COUNT(*)) * 100) as current_rate,
                    COUNT(*) as total_days,
                    SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absent_days
                FROM attendance
                WHERE student_id = ? AND MONTH(date) = MONTH(NOW()) AND YEAR(date) = YEAR(NOW())
            ");
            $stmt->execute([$studentId]);
            $result = $stmt->fetch(PDO::FETCH_ASSOC);
            
            $alerts = [];
            if ($result && $result['current_rate'] < 75) {
                $alerts[] = [
                    'type' => 'low_attendance',
                    'message' => 'Attendance below 75%',
                    'current_rate' => $result['current_rate'],
                    'absent_days' => $result['absent_days']
                ];
            }
            
            return $alerts;
        } catch (Exception $e) {
            return [];
        }
    }

    private function getParentPaymentHistory($userId) {
        try {
            // Get payment history for last 6 months grouped by month
            $stmt = $this->db->prepare("
                SELECT 
                    DATE_FORMAT(p.payment_date, '%b') as month,
                    SUM(p.amount) as total_amount,
                    COUNT(*) as payment_count
                FROM payments p
                JOIN students s ON p.student_id = s.id
                JOIN student_parents sp ON s.id = sp.student_id
                JOIN parents par ON sp.parent_id = par.id
                WHERE par.user_id = ? AND p.payment_date >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
                GROUP BY DATE_FORMAT(p.payment_date, '%Y-%m')
                ORDER BY p.payment_date DESC
            ");
            $stmt->execute([$userId]);
            $results = $stmt->fetchAll(PDO::FETCH_ASSOC);
            
            return array_map(function($row) {
                return [
                    'name' => $row['month'],
                    'value' => (int)$row['total_amount'],
                    'payment_count' => (int)$row['payment_count']
                ];
            }, $results);
        } catch (Exception $e) {
            return [];
        }
    }

    private function getChildrenEvents($children) {
        if (empty($children)) {
            return [];
        }
        
        try {
            $childIds = array_column($children, 'id');
            $placeholders = implode(',', array_fill(0, count($childIds), '?'));
            
            $stmt = $this->db->prepare("
                SELECT e.id, e.title, e.description, e.event_date, e.location, 'event' as type
                FROM events e
                JOIN event_attendees ea ON e.id = ea.event_id
                WHERE ea.student_id IN ($placeholders) AND e.event_date > NOW()
                ORDER BY e.event_date ASC
                LIMIT 10
            ");
            $stmt->execute($childIds);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }

    private function getParentOutstandingFees($userId) {
        return 2500;
    }

    private function getStaffTasks($userId) {
        return [
            ['id' => 1, 'title' => 'Process registrations', 'due' => 'Today', 'status' => 'in_progress', 'priority' => 'high'],
            ['id' => 2, 'title' => 'Update inventory', 'due' => 'Tomorrow', 'status' => 'pending', 'priority' => 'medium']
        ];
    }

    private function getStaffPendingApprovals($userId) {
        return 5;
    }

    private function getStaffActivityLogs($userId) {
        return $this->getAuditLogs(5);
    }

    private function getOperationalMetrics($schoolId) {
        $days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        return array_map(function($day) {
            return ['name' => $day, 'value' => rand(10, 30)];
        }, $days);
    }
}
