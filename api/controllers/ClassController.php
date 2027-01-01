<?php
/**
 * Class Controller
 */

require_once __DIR__.'/../services/AcademicCalendar.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/DomainEventService.php';
require_once __DIR__ . '/../services/CampusReadScope.php';

class ClassController {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('classes.view');

        $page = max(1, intval($params['page'] ?? 1));
        $limit = min(MAX_PAGE_SIZE, max(1, intval($params['limit'] ?? DEFAULT_PAGE_SIZE)));
        $offset = ($page - 1) * $limit;
        $search = $params['search'] ?? '';
        $grade = $params['grade'] ?? '';
        $schoolId = $payload['school_id'];

        $where = ["c.school_id = ?"];
        $bindings = [$schoolId];
        [$scope,$scopeBindings] = $this->readScope($payload);
        $where[] = $scope;
        array_push($bindings, ...$scopeBindings);

        if (!empty($search)) {
            $where[] = "(c.name LIKE ? OR c.section LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindings = array_merge($bindings, [$searchTerm, $searchTerm]);
        }

        if (!empty($grade)) {
            $where[] = "c.grade = ?";
            $bindings[] = $grade;
        }

        $whereClause = implode(' AND ', $where);

        // Get total count
        $countStmt = $this->db->prepare("
            SELECT COUNT(*) as total FROM classes c WHERE {$whereClause}
        ");
        $countStmt->execute($bindings);
        $total = $countStmt->fetch()['total'];

        // Get classes with teacher and student counts
        $stmt = $this->db->prepare("
            SELECT c.*,
                   CONCAT(t.first_name, ' ', t.last_name) as class_teacher_name,
                   (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.status = 'active') as student_count,
                   (SELECT COUNT(DISTINCT tc.teacher_id) FROM teacher_classes tc WHERE tc.class_id = c.id) as teacher_count
            FROM classes c
            LEFT JOIN teachers t ON c.class_teacher_id = t.id
            WHERE {$whereClause}
            ORDER BY c.grade, c.name, c.id
            LIMIT {$limit} OFFSET {$offset}
        ");
        $stmt->execute($bindings);
        $classes = $stmt->fetchAll();

        return ApiResponse::wrap(['classes' => $classes,
            'meta' => [
                'total' => $total,
                'page' => $page,
                'limit' => $limit,
                'pages' => ceil($total / $limit)
            ]
        ]);
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('classes.view');
        [$scope,$scopeBindings] = $this->readScope($payload);
        $stmt = $this->db->prepare("
            SELECT c.*,
                   CONCAT(t.first_name, ' ', t.last_name) as class_teacher_name,
                   t.id as class_teacher_id
            FROM classes c
            LEFT JOIN teachers t ON c.class_teacher_id = t.id
            WHERE c.id = ? AND c.school_id = ? AND $scope
        ");
        $stmt->execute([$id, $payload['school_id'], ...$scopeBindings]);
        $class = $stmt->fetch();

        if (!$class) {
            return $this->error('Class not found', 404);
        }

        // Limit the roster to the same learner relationships used by the student directory.
        $roster = "s.class_id = ? AND s.school_id = ? AND s.status != 'deleted'";
        $rosterBindings = [$id, $payload['school_id']];
        if ($payload['role'] === ROLE_STUDENT) {
            $roster .= ' AND s.user_id=?';
            $rosterBindings[] = $payload['user_id'];
        } elseif ($payload['role'] === ROLE_PARENT) {
            $roster .= ' AND EXISTS (SELECT 1 FROM student_parents sp JOIN parents p ON p.id=sp.parent_id WHERE sp.student_id=s.id AND p.school_id=s.school_id AND p.user_id=?)';
            $rosterBindings[] = $payload['user_id'];
        }
        $stmt = $this->db->prepare("
            SELECT s.id, s.student_id, s.first_name, s.last_name, s.status, u.email
            FROM students s
            LEFT JOIN users u ON s.user_id = u.id AND u.school_id = s.school_id
            WHERE {$roster}
            ORDER BY s.last_name, s.first_name
        ");
        $stmt->execute($rosterBindings);
        $class['students'] = $stmt->fetchAll();

        // Get teachers
        $stmt = $this->db->prepare("
            SELECT t.id, t.first_name, t.last_name,
                   GROUP_CONCAT(sub.name) as subjects
            FROM teachers t
            JOIN teacher_classes tc ON t.id = tc.teacher_id
            LEFT JOIN teacher_subjects ts ON t.id = ts.teacher_id
            LEFT JOIN subjects sub ON ts.subject_id = sub.id
            WHERE tc.class_id = ? AND t.school_id=?
            GROUP BY t.id
        ");
        $stmt->execute([$id,$payload['school_id']]);
        $class['teachers'] = $stmt->fetchAll();

        // Get subjects taught in this class
        $stmt = $this->db->prepare("
            SELECT DISTINCT s.* FROM subjects s
            JOIN teacher_subjects ts ON s.id = ts.subject_id
            JOIN teacher_classes tc ON ts.teacher_id = tc.teacher_id
            WHERE tc.class_id = ?
        ");
        $stmt->execute([$id]);
        $class['subjects'] = $stmt->fetchAll();

        // Get timetable
        $stmt = $this->db->prepare("
            SELECT tt.*, s.name as subject_name,
                   CONCAT(t.first_name, ' ', t.last_name) as teacher_name
            FROM timetables tt
            JOIN subjects s ON tt.subject_id = s.id
            JOIN teachers t ON tt.teacher_id = t.id
            WHERE tt.class_id = ?".(CampusReadScope::isFamily($payload)?AcademicCalendar::filter('tt'):'')."
            ORDER BY tt.day_of_week, tt.start_time
        ");
        $stmt->execute([$id]);
        $class['timetable'] = $stmt->fetchAll();

        return ApiResponse::wrap($class, 'classes');
    }

    private function readScope(array $actor): array {
        if (CampusReadScope::isFamily($actor)) {
            return CampusReadScope::learner($actor, 'scope_student.class_id=c.id');
        }
        if ($actor['role'] === 'teacher') {
            return ["EXISTS (SELECT 1 FROM teachers educator
                LEFT JOIN teacher_classes assignment ON assignment.teacher_id=educator.id AND assignment.class_id=c.id
                WHERE educator.school_id=c.school_id AND educator.user_id=? AND educator.status='active'
                AND (assignment.class_id IS NOT NULL OR educator.id=c.class_teacher_id))", [$actor['user_id']]];
        }
        return ['1=1',[]];
    }

    public function store($data) {
        $payload = RBACMiddleware::requirePermission('classes.create');

        $required = ['name', 'grade'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("$field is required", 400);
            }
        }

        $art=$data['campus_art']??null;
        if ($art!==null&&!in_array($art,['maths','art','code','science','business','geography','sport','writing'],true))
            return $this->error('Choose an available picture',422);
        // Check for duplicate class name in same grade
        $stmt = $this->db->prepare("
            SELECT id FROM classes 
            WHERE name = ? AND grade = ? AND school_id = ?
        ");
        $stmt->execute([$data['name'], $data['grade'], $payload['school_id']]);
        if ($stmt->fetch()) {
            return $this->error('A class with this name already exists in this grade', 409);
        }

        $this->db->beginTransaction();
        try {
        $stmt = $this->db->prepare("
            INSERT INTO classes (
                school_id, name, grade, section, class_teacher_id,
                capacity, academic_year, class_code, campus_art, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW())
        ");
        $stmt->execute([
            $payload['school_id'],
            $data['name'],
            $data['grade'],
            $data['section'] ?? null,
            $data['class_teacher_id'] ?? null,
            $data['capacity'] ?? 40,
            $data['academic_year'] ?? date('Y'),
            $this->generateCode(),$art
        ]);

        $classId = $this->db->lastInsertId();

        // Assign teachers
        if (!empty($data['teacher_ids']) && is_array($data['teacher_ids'])) {
            $stmt = $this->db->prepare("INSERT INTO teacher_classes (teacher_id, class_id) VALUES (?, ?)");
            foreach ($data['teacher_ids'] as $teacherId) {
                $stmt->execute([$teacherId, $classId]);
            }
        }

        $this->logAudit($payload['user_id'], 'class_create', "Created class: {$data['name']}");
        (new DomainEventService($this->db))->append(
            (int)$payload['school_id'],(int)$payload['user_id'],'class',(string)$classId,'class.created',
            ['class_id'=>(string)$classId,'teacher_ids'=>array_values($data['teacher_ids']??[])],
            "class:{$classId}:created"
        );

        // Fetch and return the created class with code
        $stmt = $this->db->prepare("SELECT * FROM classes WHERE id = ? AND school_id = ?");
        $stmt->execute([$classId, $payload['school_id']]);
        $newClass = $stmt->fetch(PDO::FETCH_ASSOC);
        $this->db->commit();
        return ApiResponse::wrap($newClass, 'Class created successfully', 201);
        } finally { if($this->db->inTransaction())$this->db->rollBack(); }
    }

    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('classes.update');

        $this->db->beginTransaction();
        try {
        $stmt = $this->db->prepare("SELECT * FROM classes WHERE id = ? AND school_id = ? FOR UPDATE");
        $stmt->execute([$id, $payload['school_id']]);$class = $stmt->fetch();

        if (!$class) {
            $this->db->rollBack();
            return $this->error('Class not found', 404);
        }

        $fields = [];
        $values = [];
        $updatable = [
            'name', 'grade', 'section', 'class_teacher_id',
            'capacity', 'academic_year', 'status'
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
                UPDATE classes SET " . implode(', ', $fields) . " 
                WHERE id = ? AND school_id = ?
            ");
            $stmt->execute($values);
        }

        // Update teachers
        if (isset($data['teacher_ids']) && is_array($data['teacher_ids'])) {
            $this->db->prepare("DELETE FROM teacher_classes WHERE class_id = ?")->execute([$id]);
            $stmt = $this->db->prepare("INSERT INTO teacher_classes (teacher_id, class_id) VALUES (?, ?)");
            foreach ($data['teacher_ids'] as $teacherId) {
                $stmt->execute([$teacherId, $id]);
            }
        }

        $this->logAudit($payload['user_id'], 'class_update', "Updated class: {$class['name']}");

        $changed=array_values(array_intersect($updatable,array_keys($data)));
        if(array_key_exists('teacher_ids',$data))$changed[]='teacher_ids';
        if(!$changed){$this->db->rollBack();return $this->error('No supported class changes were provided',422);}
        $eventValues=array_intersect_key($data,array_flip($changed));
        (new DomainEventService($this->db))->append(
            (int)$payload['school_id'],(int)$payload['user_id'],'class',(string)$id,'class.updated',
            ['class_id'=>(string)$id,'changed_fields'=>array_values(array_unique($changed))],
            "class:{$id}:updated:".hash('sha256',json_encode([$changed,$eventValues,$class['updated_at']??$class['created_at']??''],JSON_THROW_ON_ERROR))
        );

        $this->db->commit();
        return $this->success(null, 'Class updated successfully');
        } catch(Throwable $e) { if($this->db->inTransaction())$this->db->rollBack();throw $e; }
    }

    public function destroy($id) {
        $payload = RBACMiddleware::requirePermission('classes.delete');

        $this->db->beginTransaction();
        try {
        $stmt = $this->db->prepare("SELECT * FROM classes WHERE id = ? AND school_id = ? FOR UPDATE");
        $stmt->execute([$id, $payload['school_id']]);$class = $stmt->fetch();

        if (!$class) {
            $this->db->rollBack();
            return $this->error('Class not found', 404);
        }

        // Check for active students
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM students WHERE class_id = ? AND status = 'active'");
        $stmt->execute([$id]);
        if ($stmt->fetch()['count'] > 0) {
            $this->db->rollBack();
            return $this->error('Cannot delete class with active students', 400);
        }

        $stmt = $this->db->prepare("UPDATE classes SET status = 'inactive', updated_at = NOW() WHERE id = ? AND school_id = ? AND status <> 'inactive'");
        $stmt->execute([$id,$payload['school_id']]);
        if($stmt->rowCount()!==1){$this->db->rollBack();return $this->error('Class is already inactive',409);}

        $this->logAudit($payload['user_id'], 'class_delete', "Deleted class: {$class['name']}");
        (new DomainEventService($this->db))->append(
            (int)$payload['school_id'],(int)$payload['user_id'],'class',(string)$id,'class.archived',
            ['class_id'=>(string)$id],"class:{$id}:archived"
        );

        $this->db->commit();
        return $this->success(null, 'Class deleted successfully');
        } catch(Throwable $e) { if($this->db->inTransaction())$this->db->rollBack();throw $e; }
    }

    public function addStudent($classId, $data) {
        $payload = RBACMiddleware::requirePermission('classes.update');

        $studentId = $data['student_id'] ?? '';
        if (empty($studentId)) {
            return $this->error('Student ID is required', 400);
        }

        $stmt = $this->db->prepare("
            UPDATE students SET class_id = ?, updated_at = NOW() 
            WHERE id = ? AND school_id = ?
        ");
        $stmt->execute([$classId, $studentId, $payload['school_id']]);

        return $this->success(null, 'Student added to class');
    }

    public function removeStudent($classId, $studentId) {
        $payload = RBACMiddleware::requirePermission('classes.update');

        $stmt = $this->db->prepare("
            UPDATE students SET class_id = NULL, updated_at = NOW() 
            WHERE id = ? AND class_id = ? AND school_id = ?
        ");
        $stmt->execute([$studentId, $classId, $payload['school_id']]);

        return $this->success(null, 'Student removed from class');
    }

    public function getGrades() {
        $grades = [
            'Grade R', 'Grade 1', 'Grade 2', 'Grade 3', 'Grade 4',
            'Grade 5', 'Grade 6', 'Grade 7', 'Grade 8', 'Grade 9',
            'Grade 10', 'Grade 11', 'Grade 12'
        ];
        return ApiResponse::wrap($grades, 'classes');
    }

    public function getAssociations($id) {
        $payload = RBACMiddleware::requirePermission('classes.delete');

        $stmt = $this->db->prepare("SELECT * FROM classes WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $class = $stmt->fetch();

        if (!$class) {
            return $this->error('Class not found', 404);
        }

        $associations = [];
        $warnings = [];
        $canDelete = true;

        // Check students
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM students WHERE class_id = ? AND status = 'active'");
        $stmt->execute([$id]);
        $studentsCount = $stmt->fetch()['count'];
        if ($studentsCount > 0) {
            $associations[] = ['label' => 'Active Students', 'count' => (int)$studentsCount];
            $warnings[] = "Class has {$studentsCount} active student(s) that will be unassigned";
            $canDelete = false; // Cannot delete if active students
        }

        // Check teachers
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM teacher_classes WHERE class_id = ?");
        $stmt->execute([$id]);
        $teachersCount = $stmt->fetch()['count'];
        if ($teachersCount > 0) {
            $associations[] = ['label' => 'Assigned Teachers', 'count' => (int)$teachersCount];
            $warnings[] = "Class has {$teachersCount} assigned teacher(s) that will be unassigned";
        }

        // Check timetable entries
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM timetables WHERE class_id = ?");
        $stmt->execute([$id]);
        $timetableCount = $stmt->fetch()['count'];
        if ($timetableCount > 0) {
            $associations[] = ['label' => 'Timetable Entries', 'count' => (int)$timetableCount];
            $warnings[] = "Class has {$timetableCount} timetable entry(ies) that will be orphaned";
        }

        // Check attendance records
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM attendance WHERE class_id = ?");
        $stmt->execute([$id]);
        $attendanceCount = $stmt->fetch()['count'];
        if ($attendanceCount > 0) {
            $associations[] = ['label' => 'Attendance Records', 'count' => (int)$attendanceCount];
            $warnings[] = "Class has {$attendanceCount} attendance record(s) that will be orphaned";
        }

        // Check grades
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM grades WHERE pending_review IS NULL AND class_id = ?");
        $stmt->execute([$id]);
        $gradesCount = $stmt->fetch()['count'];
        if ($gradesCount > 0) {
            $associations[] = ['label' => 'Grade Records', 'count' => (int)$gradesCount];
            $warnings[] = "Class has {$gradesCount} grade record(s) that will be orphaned";
        }

        // Check exams
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM exams WHERE class_id = ?");
        $stmt->execute([$id]);
        $examsCount = $stmt->fetch()['count'];
        if ($examsCount > 0) {
            $associations[] = ['label' => 'Exams', 'count' => (int)$examsCount];
            $warnings[] = "Class has {$examsCount} exam(s) that will be orphaned";
        }

        // Check assignments
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM assignments WHERE class_id = ?");
        $stmt->execute([$id]);
        $assignmentsCount = $stmt->fetch()['count'];
        if ($assignmentsCount > 0) {
            $associations[] = ['label' => 'Assignments', 'count' => (int)$assignmentsCount];
            $warnings[] = "Class has {$assignmentsCount} assignment(s) that will be orphaned";
        }

        return ApiResponse::wrap(['associations' => $associations,
            'warnings' => $warnings,
            'canDelete' => $canDelete,
            'totalAssociations' => array_sum(array_column($associations, 'count'))
        ]);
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
