<?php
/**
 * Attendance Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class AttendanceController {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('attendance.view');

        $page = max(1, intval($params['page'] ?? 1));
        $limit = min(MAX_PAGE_SIZE, max(1, intval($params['limit'] ?? DEFAULT_PAGE_SIZE)));
        $offset = ($page - 1) * $limit;
        $date = $params['date'] ?? date('Y-m-d');
        $classId = $params['class_id'] ?? '';
        $studentId = $params['student_id'] ?? '';
        $status = $params['status'] ?? '';
        $schoolId = $payload['school_id'];

        $where = ["a.school_id = ?"];
        $bindings = [$schoolId];

        if (!empty($date)) {
            $where[] = "a.date = ?";
            $bindings[] = $date;
        }

        if (!empty($classId)) {
            $where[] = "s.class_id = ?";
            $bindings[] = $classId;
        }

        if (!empty($studentId)) {
            $where[] = "a.student_id = ?";
            $bindings[] = $studentId;
        }

        if (!empty($status)) {
            $where[] = "a.status = ?";
            $bindings[] = $status;
        }

        // Teacher can only see their classes
        if ($payload['role'] === ROLE_TEACHER) {
            $where[] = "s.class_id IN (SELECT class_id FROM teacher_classes WHERE teacher_id IN (SELECT id FROM teachers WHERE user_id = ?))";
            $bindings[] = $payload['user_id'];
        }

        // Parent can only see their children
        if ($payload['role'] === ROLE_PARENT) {
            $where[] = "s.id IN (SELECT student_id FROM student_parents WHERE parent_id IN (SELECT id FROM parents WHERE user_id = ?))";
            $bindings[] = $payload['user_id'];
        }

        $whereClause = implode(' AND ', $where);

        // Get total count
        $countStmt = $this->db->prepare("
            SELECT COUNT(*) as total 
            FROM attendance a
            JOIN students s ON a.student_id = s.id
            WHERE {$whereClause}
        ");
        $countStmt->execute($bindings);
        $total = $countStmt->fetch()['total'];

        // Get attendance records
        $stmt = $this->db->prepare("
            SELECT a.*, 
                   s.first_name, s.last_name, s.student_id as student_code,
                   c.name as class_name, c.grade,
                   CONCAT(t.first_name, ' ', t.last_name) as marked_by_name
            FROM attendance a
            JOIN students s ON a.student_id = s.id
            LEFT JOIN classes c ON s.class_id = c.id
            LEFT JOIN users u ON a.marked_by = u.id
            LEFT JOIN teachers t ON t.user_id = u.id
            WHERE {$whereClause}
            ORDER BY a.date DESC, s.last_name, s.first_name
            LIMIT {$limit} OFFSET {$offset}
        ");
        $stmt->execute($bindings);
        $attendance = $stmt->fetchAll();

        return ApiResponse::success($attendance, 'Attendance records retrieved successfully', [
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'pages' => ceil($total / $limit)
        ]);
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('attendance.view');

        $stmt = $this->db->prepare("
            SELECT a.*, 
                   s.first_name, s.last_name, s.student_id as student_code,
                   c.name as class_name
            FROM attendance a
            JOIN students s ON a.student_id = s.id
            LEFT JOIN classes c ON s.class_id = c.id
            WHERE a.id = ? AND a.school_id = ?
        ");
        $stmt->execute([$id, $payload['school_id']]);
        $record = $stmt->fetch();

        if (!$record) {
            return $this->error('Attendance record not found', 404);
        }

        return ApiResponse::wrap($record, 'attendance');
    }

    public function store($data) {
        $payload = RBACMiddleware::requirePermission('attendance.create');

        $required = ['student_id', 'date', 'status'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("$field is required", 400);
            }
        }

        // Validate status
        $validStatuses = ['present', 'absent', 'late', 'excused'];
        if (!in_array($data['status'], $validStatuses)) {
            return $this->error('Invalid status', 400);
        }

        if (!$this->db->inTransaction()) throw new RuntimeException('Attendance insert requires a transaction');
        $lock=$this->db->prepare('SELECT id FROM students WHERE id=? AND school_id=? FOR UPDATE');$lock->execute([$data['student_id'],$payload['school_id']]);
        // Check if record already exists
        $stmt = $this->db->prepare("
            SELECT id FROM attendance 
            WHERE student_id = ? AND date = ? AND school_id = ? FOR UPDATE
        ");
        $stmt->execute([$data['student_id'], $data['date'], $payload['school_id']]);
        if ($stmt->fetch()) {
            return $this->error('Attendance already marked for this student on this date', 409);
        }

        $stmt = $this->db->prepare("
            INSERT INTO attendance (
                student_id, school_id, date, status, period,
                remarks, attendance_code, marked_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())
        ");
        $stmt->execute([
            $data['student_id'],
            $payload['school_id'],
            $data['date'],
            $data['status'],
            $data['period'] ?? 'full_day',
            $data['remarks'] ?? null,
            $this->generateCode(),
            $payload['user_id']
        ]);

        $id = $this->db->lastInsertId();

        // Send notification for absence
        if ($data['status'] === 'absent') {
            $this->sendAbsenceNotification($data['student_id'], $data['date']);
        }

        return ApiResponse::wrap(['id' => $id], 'Attendance marked successfully', 201);
    }

    public function bulkStore($data) {
        $payload = RBACMiddleware::requirePermission('attendance.create');

        if (empty($data['attendance']) || !is_array($data['attendance'])) {
            return $this->error('Attendance array is required', 400);
        }

        $date = $data['date'] ?? date('Y-m-d');
        $classId = $data['class_id'] ?? '';
        $marked = 0;
        $errors = [];

        foreach ($data['attendance'] as $record) {
            if (empty($record['student_id']) || empty($record['status'])) {
                continue;
            }

            try {
                // Check if already exists
                $stmt = $this->db->prepare("
                    SELECT id FROM attendance 
                    WHERE student_id = ? AND date = ? AND school_id = ?
                ");
                $stmt->execute([$record['student_id'], $date, $payload['school_id']]);
                $existing = $stmt->fetch();

                if ($existing) {
                    // Update existing
                    $stmt = $this->db->prepare("
                        UPDATE attendance SET status = ?, remarks = ?, updated_at = NOW()
                        WHERE id = ?
                    ");
                    $stmt->execute([
                        $record['status'],
                        $record['remarks'] ?? null,
                        $existing['id']
                    ]);
                } else {
                    // Insert new
                    $stmt = $this->db->prepare("
                        INSERT INTO attendance (
                            student_id, school_id, date, status, period, remarks, marked_by, created_at
                        ) VALUES (?, ?, ?, ?, 'full_day', ?, ?, NOW())
                    ");
                    $stmt->execute([
                        $record['student_id'],
                        $payload['school_id'],
                        $date,
                        $record['status'],
                        $record['remarks'] ?? null,
                        $payload['user_id']
                    ]);
                }
                $marked++;

                // Notify for absences
                if ($record['status'] === 'absent') {
                    $this->sendAbsenceNotification($record['student_id'], $date);
                }
            } catch (Exception $e) {
                $errors[] = "Student {$record['student_id']}: {$e->getMessage()}";
            }
        }

        $this->logAudit($payload['user_id'], 'attendance_bulk', "Marked attendance for {$marked} students on {$date}");

        return ApiResponse::wrap(['marked' => $marked,
            'errors' => $errors
        ], "Attendance marked for {$marked} students");
    }

    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('attendance.update');
        if (isset($data['status']) && !in_array($data['status'],['present','absent','late','excused'],true)) return $this->error('Invalid status',400);

        $stmt = $this->db->prepare("SELECT * FROM attendance WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $record = $stmt->fetch();

        if (!$record) {
            return $this->error('Attendance record not found', 404);
        }

        $fields = [];
        $values = [];
        $updatable = ['status', 'remarks'];

        foreach ($updatable as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }

        if (empty($fields)) {
            return $this->error('No fields to update', 400);
        }

        $fields[] = "updated_at = NOW()";
        $values[] = $id;

        $stmt = $this->db->prepare("UPDATE attendance SET " . implode(', ', $fields) . " WHERE id = ?");
        $stmt->execute($values);

        return $this->success(null, 'Attendance updated successfully');
    }

    public function destroy($id) {
        $payload = RBACMiddleware::requirePermission('attendance.delete');

        $stmt = $this->db->prepare("SELECT * FROM attendance WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $record = $stmt->fetch();

        if (!$record) {
            return $this->error('Attendance record not found', 404);
        }

        $stmt = $this->db->prepare("DELETE FROM attendance WHERE id = ?");
        $stmt->execute([$id]);

        return $this->success(null, 'Attendance record deleted');
    }

    public function getClassAttendance($classId, $params = []) {
        $payload = RBACMiddleware::requirePermission('attendance.view');
        $date = $params['date'] ?? date('Y-m-d');

        // Get all students in class
        $stmt = $this->db->prepare("
            SELECT s.id, s.student_id, s.first_name, s.last_name,
                   a.id as attendance_id, a.status, a.remarks
            FROM students s
            LEFT JOIN attendance a ON s.id = a.student_id AND a.date = ?
            WHERE s.class_id = ? AND s.status = 'active'
            ORDER BY s.last_name, s.first_name
        ");
        $stmt->execute([$date, $classId]);
        $students = $stmt->fetchAll();

        // Get summary
        $summary = [
            'total' => count($students),
            'present' => 0,
            'absent' => 0,
            'late' => 0,
            'excused' => 0,
            'unmarked' => 0
        ];

        foreach ($students as $student) {
            if ($student['status']) {
                $summary[$student['status']]++;
            } else {
                $summary['unmarked']++;
            }
        }

        return ApiResponse::wrap(['date' => $date,
            'class_id' => $classId,
            'students' => $students,
            'summary' => $summary
        ]);
    }

    public function getStudentAttendance($studentId, $params = []) {
        $payload = RBACMiddleware::requirePermission('attendance.view');

        $startDate = $params['start_date'] ?? date('Y-m-01');
        $endDate = $params['end_date'] ?? date('Y-m-t');

        $stmt = $this->db->prepare("
            SELECT * FROM attendance
            WHERE student_id = ? AND date BETWEEN ? AND ?
            ORDER BY date DESC
        ");
        $stmt->execute([$studentId, $startDate, $endDate]);
        $records = $stmt->fetchAll();

        // Calculate stats
        $stats = [
            'total_days' => count($records),
            'present' => 0,
            'absent' => 0,
            'late' => 0,
            'excused' => 0,
            'attendance_rate' => 0
        ];

        foreach ($records as $record) {
            $stats[$record['status']]++;
        }

        if ($stats['total_days'] > 0) {
            $stats['attendance_rate'] = round(
                (($stats['present'] + $stats['late']) / $stats['total_days']) * 100,
                1
            );
        }

        return ApiResponse::wrap(['records' => $records,
            'stats' => $stats,
            'period' => ['start' => $startDate, 'end' => $endDate]
        ]);
    }

    public function getReport($params = []) {
        $payload = RBACMiddleware::requirePermission('attendance.view');

        $startDate = $params['start_date'] ?? date('Y-m-01');
        $endDate = $params['end_date'] ?? date('Y-m-t');
        $classId = $params['class_id'] ?? '';

        $where = ["a.school_id = ?", "a.date BETWEEN ? AND ?"];
        $bindings = [$payload['school_id'], $startDate, $endDate];

        if (!empty($classId)) {
            $where[] = "s.class_id = ?";
            $bindings[] = $classId;
        }

        $whereClause = implode(' AND ', $where);

        $stmt = $this->db->prepare("
            SELECT 
                c.name as class_name,
                c.grade,
                COUNT(DISTINCT s.id) as total_students,
                COUNT(DISTINCT a.date) as total_days,
                SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) as present_count,
                SUM(CASE WHEN a.status = 'absent' THEN 1 ELSE 0 END) as absent_count,
                SUM(CASE WHEN a.status = 'late' THEN 1 ELSE 0 END) as late_count,
                ROUND(SUM(CASE WHEN a.status = 'present' THEN 1 ELSE 0 END) * 100.0 / COUNT(*), 1) as attendance_rate
            FROM attendance a
            JOIN students s ON a.student_id = s.id
            JOIN classes c ON s.class_id = c.id
            WHERE {$whereClause}
            GROUP BY c.id
            ORDER BY c.grade, c.name
        ");
        $stmt->execute($bindings);
        $report = $stmt->fetchAll();

        return ApiResponse::wrap(['report' => $report,
            'period' => ['start' => $startDate, 'end' => $endDate]
        ]);
    }

    private function sendAbsenceNotification($studentId, $date) {
        // Get parent contact info
        $stmt = $this->db->prepare("
            SELECT u.id AS user_id,u.email, u.phone, p.first_name as parent_name,
                   s.first_name as student_name, s.last_name as student_last,s.school_id
            FROM student_parents sp
            JOIN parents p ON sp.parent_id = p.id
            JOIN users u ON p.user_id = u.id
            JOIN students s ON sp.student_id = s.id
            WHERE sp.student_id = ?
        ");
        $stmt->execute([$studentId]);
        $parents = $stmt->fetchAll();

        foreach ($parents as $parent) {
            // Queue notification (would integrate with SMS/Email controllers)
            $this->db->prepare("
                INSERT INTO notifications (
                    school_id,user_id, type, title, message, created_at
                ) VALUES (?, ?, 'absence', ?, ?, NOW())
            ")->execute([
                $parent['school_id'],
                $parent['user_id'] ?? null,
                'Absence Notification',
                "{$parent['student_name']} {$parent['student_last']} was marked absent on {$date}"
            ]);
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

    private function logAudit($userId, $action, $details) {
        // Generate unique identifier (13 characters: alphanumeric)
        $logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
        
        $stmt = $this->db->prepare("
            INSERT INTO audit_logs (log_code, user_id, action, details, ip_address, created_at)
            VALUES (?, ?, ?, ?, ?, NOW())
        ");
        $stmt->execute([$logCode, $userId, $action, $details, $_SERVER['REMOTE_ADDR'] ?? 'unknown']);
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
