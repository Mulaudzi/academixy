<?php
/**
 * Student Controller
 */

require_once __DIR__.'/../services/SchoolMembership.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/JsonTextField.php';
require_once __DIR__ . '/../services/CampusReadScope.php';
require_once __DIR__ . '/../services/DomainEventService.php';
require_once __DIR__ . '/../services/ContactSyncService.php';

require_once __DIR__.'/../services/CoreAccount.php';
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

        [$scope, $scopeBindings] = $this->readScope($payload);
        $where[] = $scope;
        array_push($bindings, ...$scopeBindings);
        $limitedView = in_array($payload['role'], ['teacher','parent','master'], true);

        if (!empty($search)) {
            $searchTerm = "%{$search}%";
            $where[] = '(s.first_name LIKE ? OR s.last_name LIKE ? OR s.student_id LIKE ?)';
            array_push($bindings, $searchTerm, $searchTerm, $searchTerm);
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

        $whereClause = !empty($where) ? ' WHERE ' . implode(' AND ', $where) : '';

        // Get total count
        $countStmt = $this->db->prepare("
            SELECT COUNT(*) as total 
            FROM students s
            {$whereClause}
        ");
        $countStmt->execute($bindings);
        $total = $countStmt->fetch()['total'];

        // Teaching directories return academic identity without health or personal contacts.
        $columns = $limitedView
            ? 's.id,s.school_id,s.student_code,s.student_id,s.first_name,s.last_name,s.grade,s.class_id,s.status'
            : 's.*, COALESCE(s.email,u.email) AS email, COALESCE(s.phone,u.phone) AS phone';
        $stmt = $this->db->prepare("
            SELECT $columns, c.name AS class_name
            FROM students s
            LEFT JOIN users u ON u.id=s.user_id AND u.school_id=s.school_id
            LEFT JOIN classes c ON c.id=s.class_id AND c.school_id=s.school_id
            {$whereClause}
            ORDER BY s.last_name, s.first_name, s.id
            LIMIT {$limit} OFFSET {$offset}
        ");
        $stmt->execute($bindings);
        $students = $stmt->fetchAll();
        if ($students && ($params['register_days']??'')==='1' && in_array($payload['role'],['admin','teacher','master'],true)
            && RBACMiddleware::allowsPermission($payload,'attendance.view')) {
            $ids=array_column($students,'id');
            $marks=$this->db->prepare('SELECT student_id,date,status FROM (SELECT student_id,date,status,
                ROW_NUMBER() OVER(PARTITION BY student_id ORDER BY date DESC) AS position_in_register
                FROM attendance WHERE school_id=? AND student_id IN ('.implode(',',array_fill(0,count($ids),'?')).')
                AND date<=CURRENT_DATE) recent WHERE position_in_register<=10 ORDER BY date DESC');
            $marks->execute([$schoolId,...$ids]);
            $days=[];
            foreach($marks->fetchAll(PDO::FETCH_ASSOC) as $mark)$days[$mark['student_id']][]=['date'=>$mark['date'],'status'=>$mark['status']];
            foreach($students as &$learner)$learner['register_days']=$days[$learner['id']]??[];
            unset($learner);
        }
        if (!$limitedView) $students = array_map([$this, 'normalizeMedicalInfoForResponse'], $students);

        return ApiResponse::paginated(
            ApiResponse::wrap($students, 'students'),
            $total,
            $page,
            $limit
        );
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('students.view');

        [$scope, $scopeBindings] = $this->readScope($payload);
        $limitedView = in_array($payload['role'], ['teacher','parent','master'], true);
        $columns = $limitedView
            ? 's.id,s.school_id,s.student_code,s.student_id,s.first_name,s.last_name,s.grade,s.class_id,s.status'
            : 's.*, COALESCE(s.email,u.email) AS email, COALESCE(s.phone,u.phone) AS phone, NULL AS avatar';
        $stmt = $this->db->prepare("
            SELECT $columns,
                   c.name as class_name, c.grade as class_grade,
                   sch.name as school_name
            FROM students s
            LEFT JOIN users u ON s.user_id = u.id AND u.school_id=s.school_id
            LEFT JOIN classes c ON s.class_id = c.id
            LEFT JOIN schools sch ON s.school_id = sch.id
            WHERE (s.id = ? OR s.student_code = ?) AND s.school_id = ? AND $scope
        ");
        $stmt->execute([$id, $id, $payload['school_id'], ...$scopeBindings]);
        $student = $stmt->fetch();

        if (!$student) {
            return $this->error('Student not found', 404);
        }

        if (in_array($payload['role'],['teacher','master'],true)) return ApiResponse::wrap($student, 'students');
        if ($payload['role'] === 'parent') {
            [$history, $historyBindings] = CampusReadScope::learner($payload, 'scope_student.id=s.id', true);
            $access = $this->db->prepare("SELECT 1 FROM students s WHERE s.id=? AND $history");
            $access->execute([$student['id'], ...$historyBindings]);
            if (!$access->fetchColumn()) return ApiResponse::wrap($student, 'students');
        }
        $studentId = $student['id'];

        if (!CampusReadScope::isFamily($payload)) {
        // Get parent info (with school_id filter for multi-tenant safety)
        $stmt = $this->db->prepare("
            SELECT p.*, ps.relation, COALESCE(p.email,u.email) AS email, COALESCE(p.phone,u.phone) AS phone
            FROM parents p
            JOIN student_parents ps ON p.id = ps.parent_id
            LEFT JOIN users u ON p.user_id = u.id AND u.school_id=p.school_id
            WHERE ps.student_id = ? AND p.school_id = ?
        ");
        $stmt->execute([$studentId, $payload['school_id']]);
        $student['parents'] = $stmt->fetchAll();
        }

        // Get attendance summary
        $stmt = $this->db->prepare("
            SELECT 
                COUNT(*) as total_days,
                SUM(CASE WHEN status = 'present' THEN 1 ELSE 0 END) as present,
                SUM(CASE WHEN status = 'absent' THEN 1 ELSE 0 END) as absent,
                SUM(CASE WHEN status = 'late' THEN 1 ELSE 0 END) as late
            FROM attendance
            WHERE student_id = ? AND school_id=? AND YEAR(date) = YEAR(CURDATE())
        ");
        $stmt->execute([$studentId,$payload['school_id']]);
        $student['attendance_summary'] = $stmt->fetch();

        // Get recent grades
        $stmt = $this->db->prepare("
            SELECT g.id, g.student_id, g.subject_id, g.exam_id, g.marks_obtained, 
                   g.percentage, g.grade_letter as grade, g.remarks as comments, g.created_at, s.name as subject_name,
                   e.id as exam_id, e.name as exam_name, e.date as exam_date
            FROM (SELECT * FROM grades WHERE pending_review IS NULL) g
            JOIN subjects s ON g.subject_id = s.id
            LEFT JOIN exams e ON g.exam_id = e.id
            WHERE g.student_id = ? AND g.school_id=?
            ORDER BY g.created_at DESC
            LIMIT 10
        ");
        $stmt->execute([$studentId,$payload['school_id']]);
        $student['recent_grades'] = $stmt->fetchAll();

        $student = $this->normalizeMedicalInfoForResponse($student);

        return ApiResponse::wrap($student, 'students');
    }

    private function readScope(array $actor): array {
        if (CampusReadScope::isFamily($actor)) {
            return CampusReadScope::learner($actor, 'scope_student.id=s.id');
        }
        if ($actor['role'] === 'teacher') {
            return ["EXISTS (SELECT 1 FROM teachers assigned_teacher
                JOIN classes assigned_class ON assigned_class.id=s.class_id AND assigned_class.school_id=s.school_id
                LEFT JOIN teacher_classes assigned_link ON assigned_link.class_id=assigned_class.id
                    AND assigned_link.teacher_id=assigned_teacher.id
                WHERE assigned_teacher.user_id=? AND assigned_teacher.school_id=s.school_id
                AND assigned_teacher.status='active' AND (assigned_link.class_id IS NOT NULL
                    OR assigned_class.class_teacher_id=assigned_teacher.id))", [(int)$actor['user_id']]];
        }
        return ['1=1', []];
    }

    /**
     * Get parents for a specific student
     */
    public function getParents($studentId) {
        $payload = RBACMiddleware::requirePermission('students.view');
        if (!in_array($payload['role'], ['admin','master','owner'], true)) {
            return $this->error('School administration access required.', 403);
        }

        // Verify student belongs to user's school
        $stmt = $this->db->prepare("SELECT school_id FROM students WHERE id = ?");
        $stmt->execute([$studentId]);
        $student = $stmt->fetch();

        if (!$student || $student['school_id'] != $payload['school_id']) {
            return $this->error('Student not found or access denied', 404);
        }

        // Get all parents linked to this student with full details
        $stmt = $this->db->prepare("
            SELECT 
                p.id, p.user_id, p.first_name, p.last_name, COALESCE(p.email,u.email) AS email, COALESCE(p.phone,u.phone) AS phone,
                sp.relation, sp.is_primary, sp.is_emergency_contact, sp.financial_responsible
            FROM parents p
            LEFT JOIN users u ON p.user_id = u.id AND u.school_id=p.school_id
            JOIN student_parents sp ON p.id = sp.parent_id
            WHERE sp.student_id = ? AND p.school_id = ?
            ORDER BY sp.is_primary DESC, p.id ASC
        ");
        $stmt->execute([$studentId, $payload['school_id']]);
        $parents = $stmt->fetchAll();

        return $this->success($parents);
    }

    public function store($data) {
        $payload = RBACMiddleware::requirePermission('students.create');
        if ($issue=CoreAccount::invalidContact($data)) return $this->error($issue,422);

        // CRITICAL: Validate required fields
        $required = ['first_name', 'last_name'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("$field is required", 422);
            }
        }

        // CRITICAL: Validate email format if provided
        if (!empty($data['email']) && !filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
            return $this->error('Invalid email format', 422);
        }

        // CRITICAL: Validate class_id exists if provided
        if (!empty($data['class_id'])) {
            $stmt = $this->db->prepare("SELECT id FROM classes WHERE id = ? AND school_id = ?");
            $stmt->execute([$data['class_id'], $payload['school_id']]);
            if (!$stmt->fetch()) {
                return $this->error('Class not found or unauthorized access', 422);
            }
        }

        $this->db->beginTransaction();
        try {
        if (CoreAccount::exists($this->db,(int)$payload['school_id'],'students',$data['email']??'',true)) {
            $this->db->rollBack();
            return $this->error('This directory already contains this email. Review the existing record.',409);
        }
        // Stable unique identifier independent of mutable dates and row counts.
        $studentId = 'STU' . date('Y') . strtoupper(bin2hex(random_bytes(5)));

        $userId = null; // Only verified school invitations can attach an identity.
        // Create student record
        $studentCode = $this->generateCode();
        $stmt = $this->db->prepare("
            INSERT INTO students (
                student_id, user_id, school_id, first_name, last_name, email, phone,
                date_of_birth, gender, grade, class_id, address, 
                medical_info, emergency_contact, student_code, status, admission_date, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW(), NOW())
        ");
        $stmt->execute([
            $studentId,
            $userId,
            $payload['school_id'],
            $data['first_name'],
            $data['last_name'],
            $data['email'] ?? null,
            $data['phone'] ?? null,
            $data['date_of_birth'] ?? null,
            $data['gender'] ?? null,
            $data['grade'] ?? 'Grade 1',
            $data['class_id'] ?? null,
            $data['address'] ?? null,
            JsonTextField::encodeNullable($data['medical_info'] ?? null),
            $data['emergency_contact'] ?? null,
            $studentCode
        ]);

        $id = $this->db->lastInsertId();

        // A submitted id must belong to this school even when the selector was bypassed.
        if (!empty($data['parent_id'])) {
            $parent=$this->db->prepare("SELECT 1 FROM parents WHERE id=? AND school_id=? AND status='active' FOR UPDATE");
            $parent->execute([$data['parent_id'],$payload['school_id']]);
            if (!$parent->fetchColumn()) {
                $this->db->rollBack();
                return $this->error('Choose an active guardian in this school.',422);
            }
            $stmt = $this->db->prepare("
                INSERT INTO student_parents (parent_id, student_id, relation)
                VALUES (?, ?, ?)
            ");
            $stmt->execute([$data['parent_id'], $id, $data['relationship'] ?? 'guardian']);
        }

        $this->logAudit($payload, (int)$id, 'student_create', "Created student: {$studentId}");

        (new ContactSyncService($this->db))->sync((int)$payload['school_id'],(int)$payload['user_id'],'student',(int)$id,$userId?(int)$userId:null,$data);

        (new DomainEventService($this->db))->append(
            (int)$payload['school_id'],(int)$payload['user_id'],'student',(string)$id,'student.created',
            ['student_id'=>(string)$id,'student_code'=>$studentCode,'class_id'=>$data['class_id']??null,'source'=>'manual'],
            "student:{$id}:created"
        );

        $this->db->commit();
        return $this->success(['id' => $id, 'student_id' => $studentId], 'Student created successfully', 201);
        } finally { if ($this->db->inTransaction()) $this->db->rollBack(); }
    }

    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('students.update');
        if ($issue=CoreAccount::invalidContact($data)) return $this->error($issue,422);

        // CRITICAL: Input validation
        if (isset($data['email']) && !empty($data['email']) && !filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
            return $this->error('Invalid email format', 422);
        }
        if (isset($data['first_name']) && strlen(trim($data['first_name'])) < 2) {
            return $this->error('First name must be at least 2 characters', 422);
        }
        if (isset($data['last_name']) && strlen(trim($data['last_name'])) < 2) {
            return $this->error('Last name must be at least 2 characters', 422);
        }

        // CRITICAL: Validate class_id FK if provided
        if (isset($data['class_id']) && !empty($data['class_id'])) {
            $stmt = $this->db->prepare("SELECT id FROM classes WHERE id = ? AND school_id = ?");
            $stmt->execute([$data['class_id'], $payload['school_id']]);
            if (!$stmt->fetch()) {
                return $this->error('Class not found or unauthorized access', 422);
            }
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
            'emergency_contact', 'status', 'email', 'phone'
        ];

        foreach ($updatable as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $field === 'medical_info'
                    ? JsonTextField::encodeNullable($data[$field])
                    : $data[$field];
            }
        }

        if (empty($fields)) {
            return $this->error('No fields to update', 400);
        }

        $ownsTransaction = !$this->db->inTransaction();
        if ($ownsTransaction) $this->db->beginTransaction();
        try {
        if ($issue=SchoolMembership::checkTransition($this->db,$payload,'student',(int)$id,$data)) {
            if ($ownsTransaction) $this->db->rollBack();
            return $issue;
        }


        if ($fields) {
            $fields[] = "updated_at = NOW()";
            $values[] = $id;
            $values[] = $payload['school_id'];

            $stmt = $this->db->prepare("
                UPDATE students SET " . implode(', ', $fields) . "
                WHERE id = ? AND school_id = ?
            ");
            $stmt->execute($values);
        }

        if (isset($data['status'])) SchoolMembership::holdInactive($this->db,$payload,'student',(int)$id);
        (new ContactSyncService($this->db))->syncSourceRecord((int)$payload['school_id'], (int)$payload['user_id'], 'student', (int)$id);
        $this->logAudit($payload, (int)$id, 'student_update', "Updated student: {$student['student_id']}");
        (new DomainEventService($this->db))->append(
            (int)$payload['school_id'],(int)$payload['user_id'],'student',(string)$id,'student.updated',
            ['student_id'=>(int)$id,'changed_fields'=>array_values(array_keys($data))],
            'student:'.$id.':updated:'.bin2hex(random_bytes(8))
        );
        if ($ownsTransaction) $this->db->commit();

        return $this->success(null, 'Student updated successfully');
        } catch (Throwable $e) {
            if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    public function destroy($id) {
        $payload = RBACMiddleware::requirePermission('students.delete');

        // Support both ID and student_code lookup
        $stmt = $this->db->prepare("SELECT * FROM students WHERE (id = ? OR student_code = ?) AND school_id = ?");
        $stmt->execute([$id, $id, $payload['school_id']]);
        $student = $stmt->fetch();

        if (!$student) {
            return $this->error('Student not found', 404);
        }

        $ownsTransaction = !$this->db->inTransaction();
        if ($ownsTransaction) $this->db->beginTransaction();
        try {
        // Soft delete - use 'inactive' status (valid enum value)
        $stmt = $this->db->prepare("UPDATE students SET status = 'inactive', updated_at = NOW() WHERE id = ? AND school_id = ?");
        $stmt->execute([$student['id'], $payload['school_id']]);

        SchoolMembership::holdInactive($this->db,$payload,'student',(int)$student['id']);
        (new ContactSyncService($this->db))->setSourceActive((int)$payload['school_id'], 'student', (int)$student['id'], false);
        $this->logAudit($payload, (int)$student['id'], 'student_delete', "Deactivated student: {$student['student_id']}");
        (new DomainEventService($this->db))->append(
            (int)$payload['school_id'],(int)$payload['user_id'],'student',(string)$student['id'],'student.archived',
            ['student_id'=>(int)$student['id']],'student:'.$student['id'].':archived:'.bin2hex(random_bytes(8))
        );
        if ($ownsTransaction) $this->db->commit();

        return $this->success(null, 'Student deactivated successfully');
        } catch (Throwable $e) {
            if ($ownsTransaction && $this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    public function getAssociations($id) {
        $payload = RBACMiddleware::requirePermission('students.delete');

        // Support both ID and student_code lookup
        $stmt = $this->db->prepare("SELECT * FROM students WHERE (id = ? OR student_code = ?) AND school_id = ?");
        $stmt->execute([$id, $id, $payload['school_id']]);
        $student = $stmt->fetch();

        if (!$student) {
            return $this->error('Student not found', 404);
        }

        // Use actual database ID for all association checks
        $studentId = $student['id'];

        $associations = [];
        $warnings = [];
        $canDelete = true;

        // Check grades
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM grades WHERE pending_review IS NULL AND student_id = ?");
        $stmt->execute([$studentId]);
        $gradesCount = $stmt->fetch()['count'];
        if ($gradesCount > 0) {
            $associations[] = ['label' => 'Grades', 'count' => (int)$gradesCount];
            $warnings[] = "Student has {$gradesCount} grade record(s) that will be orphaned";
        }

        // Check attendance records
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM attendance WHERE student_id = ?");
        $stmt->execute([$studentId]);
        $attendanceCount = $stmt->fetch()['count'];
        if ($attendanceCount > 0) {
            $associations[] = ['label' => 'Attendance Records', 'count' => (int)$attendanceCount];
            $warnings[] = "Student has {$attendanceCount} attendance record(s) that will be orphaned";
        }

        // Check invoices
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM invoices WHERE student_id = ?");
        $stmt->execute([$studentId]);
        $invoicesCount = $stmt->fetch()['count'];
        if ($invoicesCount > 0) {
            $associations[] = ['label' => 'Invoices', 'count' => (int)$invoicesCount];
            $warnings[] = "Student has {$invoicesCount} invoice(s) that will be orphaned";
        }

        // Check payments
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM payments WHERE student_id = ?");
        $stmt->execute([$studentId]);
        $paymentsCount = $stmt->fetch()['count'];
        if ($paymentsCount > 0) {
            $associations[] = ['label' => 'Payments', 'count' => (int)$paymentsCount];
            $warnings[] = "Student has {$paymentsCount} payment(s) that will be orphaned";
        }

        // Check discipline records
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM discipline_records WHERE student_id = ?");
        $stmt->execute([$studentId]);
        $disciplineCount = $stmt->fetch()['count'];
        if ($disciplineCount > 0) {
            $associations[] = ['label' => 'Discipline Records', 'count' => (int)$disciplineCount];
            $warnings[] = "Student has {$disciplineCount} discipline record(s) that will be orphaned";
        }

        // Check health records
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM health_records WHERE student_id = ?");
        $stmt->execute([$studentId]);
        $healthCount = $stmt->fetch()['count'];
        if ($healthCount > 0) {
            $associations[] = ['label' => 'Health Records', 'count' => (int)$healthCount];
            $warnings[] = "Student has {$healthCount} health record(s) that will be orphaned";
        }

        // Check library records (using library_issues table)
        try {
            $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM library_issues WHERE student_id = ? AND status = 'issued'");
            $stmt->execute([$studentId]);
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
            $stmt->execute([$studentId]);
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
        $stmt->execute([$studentId]);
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

    // Alias for consistency with frontend API calls
    public function checkAssociations($id) {
        return $this->getAssociations($id);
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

    private function logAudit(array $actor, int $studentId, string $action, string $details): void {
        // Generate unique identifier (13 characters: alphanumeric)
        $logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
        
        $stmt = $this->db->prepare("
            INSERT INTO audit_logs (log_code, school_id, user_id, action, entity_type, entity_id, details, ip_address, created_at)
            VALUES (?, ?, ?, ?, 'student', ?, ?, ?, NOW())
        ");
        $stmt->execute([$logCode, $actor['school_id'], $actor['user_id'], $action, $studentId, $details, $_SERVER['REMOTE_ADDR'] ?? 'unknown']);
    }

    private function success($data, $message = 'Success', $code = 200) {
        http_response_code($code);
        return ['success' => true, 'data' => $data, 'message' => $message];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'data' => null, 'message' => $message];
    }

    private function normalizeMedicalInfoForResponse(array $student): array {
        if (array_key_exists('medical_info', $student)) {
            $student['medical_info'] = JsonTextField::decodeText($student['medical_info']);
        }
        return $student;
    }
    
    private function generateCode() {
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
    }
}
