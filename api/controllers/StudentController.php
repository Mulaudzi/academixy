<?php
/**
 * Student Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class StudentController {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('students.view');

        $page = max(1, intval($params['page'] ?? 1));
        $limit = min(MAX_PAGE_SIZE, max(1, intval($params['limit'] ?? DEFAULT_PAGE_SIZE)));
        $offset = ($page - 1) * $limit;
        $search = $params['search'] ?? '';
        $grade = $params['grade'] ?? '';
        $status = $params['status'] ?? '';
        $classId = $params['class_id'] ?? '';
        $schoolId = $payload['school_id'];

        $where = ["s.school_id = ?"];
        $bindings = [$schoolId];

        // Non-admin users can only see students in their scope
        if ($payload['role'] === ROLE_TEACHER) {
            $where[] = "s.class_id IN (SELECT class_id FROM teacher_classes WHERE teacher_id = ?)";
            $bindings[] = $payload['user_id'];
        } elseif ($payload['role'] === ROLE_PARENT) {
            $where[] = "s.id IN (SELECT student_id FROM student_parents WHERE parent_id = ?)";
            $bindings[] = $payload['user_id'];
        } elseif ($payload['role'] === ROLE_STUDENT) {
            $where[] = "s.user_id = ?";
            $bindings[] = $payload['user_id'];
        }

        if (!empty($search)) {
            $where[] = "(s.first_name LIKE ? OR s.last_name LIKE ? OR s.student_id LIKE ? OR u.email LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindings = array_merge($bindings, [$searchTerm, $searchTerm, $searchTerm, $searchTerm]);
        }

        if (!empty($grade)) {
            $where[] = "s.grade = ?";
            $bindings[] = $grade;
        }

        if (!empty($status)) {
            $where[] = "s.status = ?";
            $bindings[] = $status;
        }

        if (!empty($classId)) {
            $where[] = "s.class_id = ?";
            $bindings[] = $classId;
        }

        $whereClause = implode(' AND ', $where);

        // Get total count
        $countStmt = $this->db->prepare("
            SELECT COUNT(*) as total 
            FROM students s
            LEFT JOIN users u ON s.user_id = u.id
            WHERE {$whereClause}
        ");
        $countStmt->execute($bindings);
        $total = $countStmt->fetch()['total'];

        // Get students
        $stmt = $this->db->prepare("
            SELECT s.*, u.email, u.avatar,
                   c.name as class_name, c.grade as class_grade,
                   CONCAT(p.first_name, ' ', p.last_name) as parent_name,
                   pu.phone as parent_phone, pu.email as parent_email
            FROM students s
            LEFT JOIN users u ON s.user_id = u.id
            LEFT JOIN classes c ON s.class_id = c.id
            LEFT JOIN student_parents ps ON s.id = ps.student_id
            LEFT JOIN parents p ON ps.parent_id = p.id
            LEFT JOIN users pu ON p.user_id = pu.id
            WHERE {$whereClause}
            ORDER BY s.last_name, s.first_name
            LIMIT {$limit} OFFSET {$offset}
        ");
        $stmt->execute($bindings);
        $students = $stmt->fetchAll();

        return $this->success([
            'students' => $students,
            'meta' => [
                'total' => $total,
                'page' => $page,
                'limit' => $limit,
                'pages' => ceil($total / $limit)
            ]
        ]);
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('students.view');

        $stmt = $this->db->prepare("
            SELECT s.*, u.email, u.phone, u.avatar,
                   c.name as class_name, c.grade as class_grade,
                   sch.name as school_name
            FROM students s
            LEFT JOIN users u ON s.user_id = u.id
            LEFT JOIN classes c ON s.class_id = c.id
            LEFT JOIN schools sch ON s.school_id = sch.id
            WHERE s.id = ? AND s.school_id = ?
        ");
        $stmt->execute([$id, $payload['school_id']]);
        $student = $stmt->fetch();

        if (!$student) {
            return $this->error('Student not found', 404);
        }

        // Get parent info
        $stmt = $this->db->prepare("
            SELECT p.*, u.email, u.phone
            FROM parents p
            JOIN student_parents ps ON p.id = ps.parent_id
            JOIN users u ON p.user_id = u.id
            WHERE ps.student_id = ?
        ");
        $stmt->execute([$id]);
        $student['parents'] = $stmt->fetchAll();

        // Get attendance summary
        $stmt = $this->db->prepare("
            SELECT 
                COUNT(*) as total_days,
                SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) as present,
                SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absent,
                SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as late
            FROM attendance
            WHERE student_id = ? AND YEAR(date) = YEAR(CURDATE())
        ");
        $stmt->execute([$id]);
        $student['attendance_summary'] = $stmt->fetch();

        // Get recent grades
        $stmt = $this->db->prepare("
            SELECT g.*, s.name as subject_name, e.title as exam_title
            FROM grades g
            JOIN subjects s ON g.subject_id = s.id
            LEFT JOIN exams e ON g.exam_id = e.id
            WHERE g.student_id = ?
            ORDER BY g.created_at DESC
            LIMIT 10
        ");
        $stmt->execute([$id]);
        $student['recent_grades'] = $stmt->fetchAll();

        return $this->success($student);
    }

    public function store($data) {
        $payload = RBACMiddleware::requirePermission('students.create');

        // Only first_name and last_name are required, grade is optional
        $required = ['first_name', 'last_name'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("$field is required", 400);
            }
        }

        // Generate student ID
        $year = date('Y');
        $stmt = $this->db->prepare("
            SELECT COUNT(*) as count FROM students 
            WHERE school_id = ? AND YEAR(admission_date) = ?
        ");
        $stmt->execute([$payload['school_id'], $year]);
        $count = $stmt->fetch()['count'] + 1;
        $studentId = "STU{$year}" . str_pad($count, 4, '0', STR_PAD_LEFT);

        // Create user account if email provided
        $userId = null;
        if (!empty($data['email'])) {
            // Check email uniqueness first
            $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
            $stmt->execute([$data['email']]);
            if ($stmt->fetch()) {
                return $this->error('Email already exists', 409);
            }

            $stmt = $this->db->prepare("
                INSERT INTO users (email, password, first_name, last_name, phone, school_id, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, 'active', NOW())
            ");
            $defaultPassword = password_hash('student123', PASSWORD_ARGON2ID);
            $stmt->execute([
                $data['email'],
                $defaultPassword,
                $data['first_name'],
                $data['last_name'],
                $data['phone'] ?? null,
                $payload['school_id']
            ]);
            $userId = $this->db->lastInsertId();

            // Assign student role
            $stmt = $this->db->prepare("
                INSERT INTO user_roles (user_id, role_id) 
                SELECT ?, id FROM roles WHERE role_name = 'student'
            ");
            $stmt->execute([$userId]);
        }

        // Create student record
        $stmt = $this->db->prepare("
            INSERT INTO students (
                student_id, user_id, school_id, first_name, last_name, 
                date_of_birth, gender, grade, class_id, address, 
                medical_info, emergency_contact, status, admission_date, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW(), NOW())
        ");
        $stmt->execute([
            $studentId,
            $userId,
            $payload['school_id'],
            $data['first_name'],
            $data['last_name'],
            $data['date_of_birth'] ?? null,
            $data['gender'] ?? null,
            $data['grade'] ?? 'Grade 1',
            $data['class_id'] ?? null,
            $data['address'] ?? null,
            $data['medical_info'] ?? null,
            $data['emergency_contact'] ?? null
        ]);

        $id = $this->db->lastInsertId();

        // Link to parent if provided
        if (!empty($data['parent_id'])) {
            $stmt = $this->db->prepare("
                INSERT INTO student_parents (parent_id, student_id, relationship)
                VALUES (?, ?, ?)
            ");
            $stmt->execute([$data['parent_id'], $id, $data['relationship'] ?? 'parent']);
        }

        $this->logAudit($payload['user_id'], 'student_create', "Created student: {$studentId}");

        return $this->success(['id' => $id, 'student_id' => $studentId], 'Student created successfully', 201);
    }

    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('students.update');

        // Input validation
        if (isset($data['email']) && !empty($data['email']) && !filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
            return $this->error('Invalid email format', 400);
        }
        if (isset($data['first_name']) && strlen(trim($data['first_name'])) < 2) {
            return $this->error('First name must be at least 2 characters', 400);
        }
        if (isset($data['last_name']) && strlen(trim($data['last_name'])) < 2) {
            return $this->error('Last name must be at least 2 characters', 400);
        }

        // Check if student exists
        $stmt = $this->db->prepare("SELECT * FROM students WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $student = $stmt->fetch();

        if (!$student) {
            return $this->error('Student not found', 404);
        }

        $fields = [];
        $values = [];
        $updatable = [
            'first_name', 'last_name', 'date_of_birth', 'gender', 
            'grade', 'class_id', 'address', 'medical_info', 
            'emergency_contact', 'status'
        ];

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
        $values[] = $payload['school_id'];

        $stmt = $this->db->prepare("
            UPDATE students SET " . implode(', ', $fields) . " 
            WHERE id = ? AND school_id = ?
        ");
        $stmt->execute($values);

        // Update user account if exists
        if ($student['user_id'] && (isset($data['first_name']) || isset($data['last_name']))) {
            $stmt = $this->db->prepare("
                UPDATE users SET first_name = COALESCE(?, first_name), 
                last_name = COALESCE(?, last_name), updated_at = NOW()
                WHERE id = ?
            ");
            $stmt->execute([
                $data['first_name'] ?? null,
                $data['last_name'] ?? null,
                $student['user_id']
            ]);
        }

        $this->logAudit($payload['user_id'], 'student_update', "Updated student: {$student['student_id']}");

        return $this->success(null, 'Student updated successfully');
    }

    public function destroy($id) {
        $payload = RBACMiddleware::requirePermission('students.delete');

        $stmt = $this->db->prepare("SELECT * FROM students WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $student = $stmt->fetch();

        if (!$student) {
            return $this->error('Student not found', 404);
        }

        // Soft delete - use 'inactive' status (valid enum value)
        $stmt = $this->db->prepare("UPDATE students SET status = 'inactive', updated_at = NOW() WHERE id = ?");
        $stmt->execute([$id]);

        // Deactivate user account if exists
        if ($student['user_id']) {
            $stmt = $this->db->prepare("UPDATE users SET status = 'inactive' WHERE id = ?");
            $stmt->execute([$student['user_id']]);
        }

        $this->logAudit($payload['user_id'], 'student_delete', "Deleted student: {$student['student_id']}");

        return $this->success(null, 'Student deleted successfully');
    }

    public function getAssociations($id) {
        $payload = RBACMiddleware::requirePermission('students.view');

        $stmt = $this->db->prepare("SELECT * FROM students WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $student = $stmt->fetch();

        if (!$student) {
            return $this->error('Student not found', 404);
        }

        $associations = [];
        $warnings = [];
        $canDelete = true;

        // Check grades
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM grades WHERE student_id = ?");
        $stmt->execute([$id]);
        $gradesCount = $stmt->fetch()['count'];
        if ($gradesCount > 0) {
            $associations[] = ['label' => 'Grades', 'count' => (int)$gradesCount];
            $warnings[] = "Student has {$gradesCount} grade record(s) that will be orphaned";
        }

        // Check attendance records
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM attendance WHERE student_id = ?");
        $stmt->execute([$id]);
        $attendanceCount = $stmt->fetch()['count'];
        if ($attendanceCount > 0) {
            $associations[] = ['label' => 'Attendance Records', 'count' => (int)$attendanceCount];
            $warnings[] = "Student has {$attendanceCount} attendance record(s) that will be orphaned";
        }

        // Check invoices
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM invoices WHERE student_id = ?");
        $stmt->execute([$id]);
        $invoicesCount = $stmt->fetch()['count'];
        if ($invoicesCount > 0) {
            $associations[] = ['label' => 'Invoices', 'count' => (int)$invoicesCount];
            $warnings[] = "Student has {$invoicesCount} invoice(s) that will be orphaned";
        }

        // Check payments
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM payments WHERE student_id = ?");
        $stmt->execute([$id]);
        $paymentsCount = $stmt->fetch()['count'];
        if ($paymentsCount > 0) {
            $associations[] = ['label' => 'Payments', 'count' => (int)$paymentsCount];
            $warnings[] = "Student has {$paymentsCount} payment(s) that will be orphaned";
        }

        // Check discipline records
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM discipline_records WHERE student_id = ?");
        $stmt->execute([$id]);
        $disciplineCount = $stmt->fetch()['count'];
        if ($disciplineCount > 0) {
            $associations[] = ['label' => 'Discipline Records', 'count' => (int)$disciplineCount];
            $warnings[] = "Student has {$disciplineCount} discipline record(s) that will be orphaned";
        }

        // Check health records
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM health_records WHERE student_id = ?");
        $stmt->execute([$id]);
        $healthCount = $stmt->fetch()['count'];
        if ($healthCount > 0) {
            $associations[] = ['label' => 'Health Records', 'count' => (int)$healthCount];
            $warnings[] = "Student has {$healthCount} health record(s) that will be orphaned";
        }

        // Check library records (using library_issues table)
        try {
            $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM library_issues WHERE student_id = ? AND status = 'issued'");
            $stmt->execute([$id]);
            $libraryCount = $stmt->fetch()['count'];
            if ($libraryCount > 0) {
                $associations[] = ['label' => 'Borrowed Books', 'count' => (int)$libraryCount];
                $warnings[] = "Student has {$libraryCount} borrowed book(s) that need to be returned";
                $canDelete = false; // Cannot delete if books are borrowed
            }
        } catch (Exception $e) {
            // Table may not exist, skip this check
        }

        // Check transport assignments
        try {
            $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM transport_assignments WHERE student_id = ?");
            $stmt->execute([$id]);
            $transportCount = $stmt->fetch()['count'];
            if ($transportCount > 0) {
                $associations[] = ['label' => 'Transport Assignments', 'count' => (int)$transportCount];
                $warnings[] = "Student has {$transportCount} transport assignment(s) that will be removed";
            }
        } catch (Exception $e) {
            // Table may not exist, skip this check
        }

        // Check parent links
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM student_parents WHERE student_id = ?");
        $stmt->execute([$id]);
        $parentsCount = $stmt->fetch()['count'];
        if ($parentsCount > 0) {
            $associations[] = ['label' => 'Parent Links', 'count' => (int)$parentsCount];
        }

        return $this->success([
            'associations' => $associations,
            'warnings' => $warnings,
            'canDelete' => $canDelete,
            'totalAssociations' => array_sum(array_column($associations, 'count'))
        ]);
    }

    public function bulkImport($data) {
        $payload = RBACMiddleware::requirePermission('students.create');

        if (empty($data['students']) || !is_array($data['students'])) {
            return $this->error('Students array is required', 400);
        }

        $imported = 0;
        $errors = [];

        foreach ($data['students'] as $index => $studentData) {
            try {
                $studentData['school_id'] = $payload['school_id'];
                $result = $this->store($studentData);
                if ($result['success']) {
                    $imported++;
                } else {
                    $errors[] = "Row {$index}: {$result['message']}";
                }
            } catch (Exception $e) {
                $errors[] = "Row {$index}: {$e->getMessage()}";
            }
        }

        return $this->success([
            'imported' => $imported,
            'errors' => $errors
        ], "Imported {$imported} students");
    }

    private function logAudit($userId, $action, $details) {
        $stmt = $this->db->prepare("
            INSERT INTO audit_logs (user_id, action, details, ip_address, created_at)
            VALUES (?, ?, ?, ?, NOW())
        ");
        $stmt->execute([$userId, $action, $details, $_SERVER['REMOTE_ADDR'] ?? 'unknown']);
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
