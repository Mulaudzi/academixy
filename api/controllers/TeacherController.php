<?php
/**
 * Teacher Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ContactSyncService.php';
require_once __DIR__ . '/../services/DomainEventService.php';

require_once __DIR__.'/../services/CoreAccount.php';
class TeacherController {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('teachers.view');

        $page = max(1, intval($params['page'] ?? 1));
        $limit = min(MAX_PAGE_SIZE, max(1, intval($params['limit'] ?? DEFAULT_PAGE_SIZE)));
        $offset = ($page - 1) * $limit;
        $search = $params['search'] ?? '';
        $subject = $params['subject'] ?? '';
        $status = $params['status'] ?? '';
        $schoolId = $payload['school_id'];

        $where = ["t.school_id = ?"];
        $bindings = [$schoolId];

        if (!empty($search)) {
            $where[] = "(t.first_name LIKE ? OR t.last_name LIKE ? OR t.employee_id LIKE ? OR u.email LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindings = array_merge($bindings, [$searchTerm, $searchTerm, $searchTerm, $searchTerm]);
        }

        if (!empty($subject)) {
            $where[] = "t.id IN (SELECT teacher_id FROM teacher_subjects WHERE subject_id = ?)";
            $bindings[] = $subject;
        }

        if (!empty($status)) {
            $where[] = "t.status = ?";
            $bindings[] = $status;
        }

        $whereClause = implode(' AND ', $where);

        // Get total count
        $countStmt = $this->db->prepare("
            SELECT COUNT(*) as total 
            FROM teachers t
            LEFT JOIN users u ON t.user_id = u.id
            WHERE {$whereClause}
        ");
        $countStmt->execute($bindings);
        $total = $countStmt->fetch()['total'];

        // Get teachers
        $stmt = $this->db->prepare("
            SELECT t.*, u.email, u.phone, u.avatar
            FROM teachers t
            LEFT JOIN users u ON t.user_id = u.id
            WHERE {$whereClause}
            ORDER BY t.last_name, t.first_name, t.id
            LIMIT {$limit} OFFSET {$offset}
        ");
        $stmt->execute($bindings);
        $teachers = $stmt->fetchAll();

        return ApiResponse::paginated(
            ApiResponse::wrap($teachers, 'teachers'),
            $total,
            $page,
            $limit
        );
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('teachers.view');

        $stmt = $this->db->prepare("
            SELECT t.*, u.email, u.phone, u.avatar
            FROM teachers t
            LEFT JOIN users u ON t.user_id = u.id
            WHERE t.id = ? AND t.school_id = ?
        ");
        $stmt->execute([$id, $payload['school_id']]);
        $teacher = $stmt->fetch();

        if (!$teacher) {
            return $this->error('Teacher not found', 404);
        }

        // Get subjects
        $stmt = $this->db->prepare("
            SELECT s.* FROM subjects s
            JOIN teacher_subjects ts ON s.id = ts.subject_id
            WHERE ts.teacher_id = ?
        ");
        $stmt->execute([$id]);
        $teacher['subjects'] = $stmt->fetchAll();

        // Get classes
        $stmt = $this->db->prepare("
            SELECT c.*, COUNT(s.id) as student_count
            FROM classes c
            JOIN teacher_classes tc ON c.id = tc.class_id
            LEFT JOIN students s ON c.id = s.class_id AND s.status = 'active'
            WHERE tc.teacher_id = ?
            GROUP BY c.id
        ");
        $stmt->execute([$id]);
        $teacher['classes'] = $stmt->fetchAll();

        // Get schedule summary
        $stmt = $this->db->prepare("
            SELECT COUNT(*) as total_periods,
                   SUM(CASE WHEN day_of_week = DAYOFWEEK(CURDATE()) THEN 1 ELSE 0 END) as today_periods
            FROM timetables
            WHERE teacher_id = ?
        ");
        $stmt->execute([$id]);
        $teacher['schedule_summary'] = $stmt->fetch();

        return ApiResponse::wrap($teacher, 'teachers');
    }

    public function store($data) {
        $payload = RBACMiddleware::requirePermission('teachers.create');

        // Only first_name and last_name are required, email is optional
        $required = ['first_name', 'last_name'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("$field is required", 400);
            }
        }

        $this->db->beginTransaction();
        try {
        // Stable unique identifier independent of mutable dates and row counts.
        $employeeId = 'TCH' . date('Y') . strtoupper(bin2hex(random_bytes(5)));

        // Create user account only if email provided
        $userId = null;
        if (!empty($data['email'])) {
            // CRITICAL: Check email uniqueness within school (multi-tenant)
            $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ? AND school_id = ?");
            $stmt->execute([$data['email'], $payload['school_id']]);
            if ($stmt->fetch()) {
                return $this->error('Email already exists in this school', 409);
            }

            $stmt = $this->db->prepare("
                INSERT INTO users (email, password, first_name, last_name, phone, user_code, school_id, status, created_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, 'active', NOW())
            ");
            $defaultPassword = password_hash($data['password'] ?? bin2hex(random_bytes(64)), PASSWORD_DEFAULT);
            $stmt->execute([
                $data['email'],
                $defaultPassword,
                $data['first_name'],
                $data['last_name'],
                $data['phone'] ?? null,
                $this->generateCode(),
                $payload['school_id']
            ]);
            $userId = $this->db->lastInsertId();

            // Assign teacher role
            $roleCode = $this->generateCode();
            $stmt = $this->db->prepare("
                INSERT INTO user_roles (user_id, role_id, user_role_code) 
                SELECT ?, id, ? FROM roles WHERE role_name = 'teacher'
            ");
            $stmt->execute([$userId, $roleCode]);
        }

        // Create teacher record
        $stmt = $this->db->prepare("
            INSERT INTO teachers (
                employee_id, user_id, school_id, first_name, last_name,
                qualification, specialization, experience_years,
                salary, hire_date, teacher_code, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW())
        ");
        $stmt->execute([
            $employeeId,
            $userId,
            $payload['school_id'],
            $data['first_name'],
            $data['last_name'],
            $data['qualification'] ?? null,
            $data['specialization'] ?? null,
            $data['experience_years'] ?? 0,
            $data['salary'] ?? null,
            $data['hire_date'] ?? date('Y-m-d'),
            $this->generateCode()
        ]);

        $teacherId = $this->db->lastInsertId();

        // CRITICAL: Validate subject FKs exist and belong to school
        if (!empty($data['subject_ids']) && is_array($data['subject_ids'])) {
            $stmt = $this->db->prepare("SELECT id FROM subjects WHERE id = ? AND school_id = ?");
            foreach ($data['subject_ids'] as $subjectId) {
                $stmt->execute([$subjectId, $payload['school_id']]);
                if (!$stmt->fetch()) {
                    return $this->error("Subject $subjectId not found or unauthorized access", 422);
                }
            }
            
            // Now assign validated subjects
            $stmt = $this->db->prepare("INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)");
            foreach ($data['subject_ids'] as $subjectId) {
                $stmt->execute([$teacherId, $subjectId]);
            }
        }

        // CRITICAL: Validate class FKs exist and belong to school
        if (!empty($data['class_ids']) && is_array($data['class_ids'])) {
            $stmt = $this->db->prepare("SELECT id FROM classes WHERE id = ? AND school_id = ?");
            foreach ($data['class_ids'] as $classId) {
                $stmt->execute([$classId, $payload['school_id']]);
                if (!$stmt->fetch()) {
                    return $this->error("Class $classId not found or unauthorized access", 422);
                }
            }
            
            // Now assign validated classes
            $stmt = $this->db->prepare("INSERT INTO teacher_classes (teacher_id, class_id) VALUES (?, ?)");
            foreach ($data['class_ids'] as $classId) {
                $stmt->execute([$teacherId, $classId]);
            }
        }

        $this->logAudit($payload['user_id'], 'teacher_create', "Created teacher: {$employeeId}");
        (new ContactSyncService($this->db))->sync((int)$payload['school_id'],(int)$payload['user_id'],'teacher',(int)$teacherId,$userId?(int)$userId:null,$data);
        (new DomainEventService($this->db))->append(
            (int)$payload['school_id'],(int)$payload['user_id'],'teacher',(string)$teacherId,'teacher.created',
            ['teacher_id'=>(int)$teacherId,'user_id'=>$userId?(int)$userId:null,'source'=>'manual'],"teacher:$teacherId:created"
        );

        // Fetch and return the created teacher with code
        $stmt = $this->db->prepare("SELECT * FROM teachers WHERE id = ? AND school_id = ?");
        $stmt->execute([$teacherId, $payload['school_id']]);
        $newTeacher = $stmt->fetch(PDO::FETCH_ASSOC);

        $this->db->commit();
        return ApiResponse::wrap($newTeacher, 'Teacher created successfully', 201);
        } finally { if ($this->db->inTransaction()) $this->db->rollBack(); }
    }

    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('teachers.update');

        // Input validation
        if (isset($data['first_name']) && strlen(trim($data['first_name'])) < 2) {
            return $this->error('First name must be at least 2 characters', 400);
        }
        if (isset($data['last_name']) && strlen(trim($data['last_name'])) < 2) {
            return $this->error('Last name must be at least 2 characters', 400);
        }

        $stmt = $this->db->prepare("SELECT * FROM teachers WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $teacher = $stmt->fetch();

        if (!$teacher) {
            return $this->error('Teacher not found', 404);
        }

        $ownsTransaction = !$this->db->inTransaction();
        if ($ownsTransaction) $this->db->beginTransaction();
        try {
        CoreAccount::sync($this->db, $teacher['user_id'] ? (int)$teacher['user_id'] : null, $data);
        $fields = [];
        $values = [];
        $updatable = [
            'first_name', 'last_name', 'qualification', 'specialization',
            'email', 'phone', 'id_number', 'date_of_birth', 'gender', 'address', 'experience_years', 'hire_date', 'salary', 'status'
        ];

        foreach ($updatable as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }

        if (!empty($fields)) {
            $fields[] = "updated_at = NOW()";
            $values[] = $id;
            $values[] = $payload['school_id'];

            $stmt = $this->db->prepare("
                UPDATE teachers SET " . implode(', ', $fields) . " 
                WHERE id = ? AND school_id = ?
            ");
            $stmt->execute($values);
        }

        // Update subjects
        if (isset($data['subject_ids']) && is_array($data['subject_ids'])) {
            $this->db->prepare("DELETE FROM teacher_subjects WHERE teacher_id = ?")->execute([$id]);
            $stmt = $this->db->prepare("INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)");
            foreach ($data['subject_ids'] as $subjectId) {
                $stmt->execute([$id, $subjectId]);
            }
        }

        // Update classes
        if (isset($data['class_ids']) && is_array($data['class_ids'])) {
            $this->db->prepare("DELETE FROM teacher_classes WHERE teacher_id = ?")->execute([$id]);
            $stmt = $this->db->prepare("INSERT INTO teacher_classes (teacher_id, class_id) VALUES (?, ?)");
            foreach ($data['class_ids'] as $classId) {
                $stmt->execute([$id, $classId]);
            }
        }

        // Update user account
        if ($teacher['user_id']) {
            $userFields = [];
            $userValues = [];
            foreach (['first_name', 'last_name', 'phone'] as $field) {
                if (isset($data[$field])) {
                    $userFields[] = "{$field} = ?";
                    $userValues[] = $data[$field];
                }
            }
            if (!empty($userFields)) {
                $userFields[] = "updated_at = NOW()";
                $userValues[] = $teacher['user_id'];
                $this->db->prepare("
                    UPDATE users SET " . implode(', ', $userFields) . " WHERE id = ?
                ")->execute($userValues);
            }
        }

        (new ContactSyncService($this->db))->syncSourceRecord((int)$payload['school_id'], (int)$payload['user_id'], 'teacher', (int)$id);
        $this->logAudit($payload['user_id'], 'teacher_update', "Updated teacher: {$teacher['employee_id']}");
        (new DomainEventService($this->db))->append(
            (int)$payload['school_id'],(int)$payload['user_id'],'teacher',(string)$id,'teacher.updated',
            ['teacher_id'=>(int)$id,'changed_fields'=>array_values(array_keys($data))],
            'teacher:'.$id.':updated:'.bin2hex(random_bytes(8))
        );
        if ($ownsTransaction) $this->db->commit();

        return $this->success(null, 'Teacher updated successfully');
        } catch (Throwable $e) {
            if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    public function destroy($id) {
        $payload = RBACMiddleware::requirePermission('teachers.delete');

        $stmt = $this->db->prepare("SELECT * FROM teachers WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $teacher = $stmt->fetch();

        if (!$teacher) {
            return $this->error('Teacher not found', 404);
        }

        $ownsTransaction = !$this->db->inTransaction();
        if ($ownsTransaction) $this->db->beginTransaction();
        try {
        // Soft delete
        $stmt = $this->db->prepare("UPDATE teachers SET status = 'inactive', updated_at = NOW() WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);

        if ($teacher['user_id']) {
            $stmt = $this->db->prepare("UPDATE users SET status = 'inactive' WHERE id = ?");
            $stmt->execute([$teacher['user_id']]);
        }

        (new ContactSyncService($this->db))->setSourceActive((int)$payload['school_id'], 'teacher', (int)$id, false);
        $this->logAudit($payload['user_id'], 'teacher_delete', "Deleted teacher: {$teacher['employee_id']}");
        (new DomainEventService($this->db))->append(
            (int)$payload['school_id'],(int)$payload['user_id'],'teacher',(string)$id,'teacher.archived',
            ['teacher_id'=>(int)$id],'teacher:'.$id.':archived:'.bin2hex(random_bytes(8))
        );
        if ($ownsTransaction) $this->db->commit();

        return $this->success(null, 'Teacher deleted successfully');
        } catch (Throwable $e) {
            if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    public function getAssociations($id) {
        $payload = RBACMiddleware::requirePermission('teachers.view');

        $stmt = $this->db->prepare("SELECT * FROM teachers WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $teacher = $stmt->fetch();

        if (!$teacher) {
            return $this->error('Teacher not found', 404);
        }

        $associations = [];
        $warnings = [];
        $canDelete = true;

        // Check timetable entries
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM timetables WHERE teacher_id = ?");
        $stmt->execute([$id]);
        $timetableCount = $stmt->fetch()['count'];
        if ($timetableCount > 0) {
            $associations[] = ['label' => 'Timetable Entries', 'count' => (int)$timetableCount];
            $warnings[] = "Teacher has {$timetableCount} timetable entry(ies) that will be orphaned";
        }

        // Check class assignments
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM teacher_classes WHERE teacher_id = ?");
        $stmt->execute([$id]);
        $classCount = $stmt->fetch()['count'];
        if ($classCount > 0) {
            $associations[] = ['label' => 'Class Assignments', 'count' => (int)$classCount];
            $warnings[] = "Teacher is assigned to {$classCount} class(es) that will be unassigned";
        }

        // Check subject assignments
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM teacher_subjects WHERE teacher_id = ?");
        $stmt->execute([$id]);
        $subjectCount = $stmt->fetch()['count'];
        if ($subjectCount > 0) {
            $associations[] = ['label' => 'Subject Assignments', 'count' => (int)$subjectCount];
            $warnings[] = "Teacher is assigned to {$subjectCount} subject(s) that will be unassigned";
        }

        // Check grades entered (graded_by may not exist in all schemas)
        try {
            $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM grades WHERE graded_by = ?");
            $stmt->execute([$id]);
            $gradesCount = $stmt->fetch()['count'];
            if ($gradesCount > 0) {
                $associations[] = ['label' => 'Grades Entered', 'count' => (int)$gradesCount];
                $warnings[] = "Teacher has entered {$gradesCount} grade(s) in the system";
            }
        } catch (Exception $e) {
            // graded_by column may not exist, skip this check
        }

        // Check assignments created
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM assignments WHERE teacher_id = ?");
        $stmt->execute([$id]);
        $assignmentsCount = $stmt->fetch()['count'];
        if ($assignmentsCount > 0) {
            $associations[] = ['label' => 'Assignments Created', 'count' => (int)$assignmentsCount];
            $warnings[] = "Teacher has created {$assignmentsCount} assignment(s) that will be orphaned";
        }

        // Check exams (created_by column may not exist)
        try {
            $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM exams WHERE created_by = ?");
            $stmt->execute([$teacher['user_id']]);
            $examsCount = $stmt->fetch()['count'];
            if ($examsCount > 0) {
                $associations[] = ['label' => 'Exams Created', 'count' => (int)$examsCount];
                $warnings[] = "Teacher has created {$examsCount} exam(s) in the system";
            }
        } catch (Exception $e) {
            // created_by column may not exist, skip this check
        }

        // Check attendance records taken (using school_id scope since recorded_by may not exist)
        try {
            $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM attendance WHERE recorded_by = ?");
            $stmt->execute([$teacher['user_id']]);
            $attendanceCount = $stmt->fetch()['count'];
            if ($attendanceCount > 0) {
                $associations[] = ['label' => 'Attendance Records', 'count' => (int)$attendanceCount];
                $warnings[] = "Teacher has recorded {$attendanceCount} attendance record(s)";
            }
        } catch (Exception $e) {
            // Column may not exist, skip this check
        }

        return $this->success([
            'associations' => $associations,
            'warnings' => $warnings,
            'canDelete' => $canDelete,
            'totalAssociations' => array_sum(array_column($associations, 'count'))
        ]);
    }

    public function getSchedule($id) {
        $payload = RBACMiddleware::requirePermission('teachers.view');

        $stmt = $this->db->prepare("
            SELECT tt.*, s.name as subject_name, c.name as class_name, r.name as room_name
            FROM timetables tt
            JOIN subjects s ON tt.subject_id = s.id
            JOIN classes c ON tt.class_id = c.id
            LEFT JOIN rooms r ON tt.room_id = r.id
            WHERE tt.teacher_id = ?
            ORDER BY tt.day_of_week, tt.start_time
        ");
        $stmt->execute([$id]);
        $schedule = $stmt->fetchAll();

        // Group by day
        $grouped = [];
        foreach ($schedule as $period) {
            $day = $period['day_of_week'];
            if (!isset($grouped[$day])) {
                $grouped[$day] = [];
            }
            $grouped[$day][] = $period;
        }

        return $this->success($grouped);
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
