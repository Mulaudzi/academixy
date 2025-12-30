<?php
/**
 * Class Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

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
                   r.name as room_name,
                   (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id AND s.status = 'active') as student_count,
                   (SELECT COUNT(DISTINCT tc.teacher_id) FROM teacher_classes tc WHERE tc.class_id = c.id) as teacher_count
            FROM classes c
            LEFT JOIN teachers t ON c.class_teacher_id = t.id
            LEFT JOIN rooms r ON c.room_id = r.id
            WHERE {$whereClause}
            ORDER BY c.grade, c.name
            LIMIT {$limit} OFFSET {$offset}
        ");
        $stmt->execute($bindings);
        $classes = $stmt->fetchAll();

        return $this->success([
            'classes' => $classes,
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

        $stmt = $this->db->prepare("
            SELECT c.*,
                   CONCAT(t.first_name, ' ', t.last_name) as class_teacher_name,
                   t.id as class_teacher_id,
                   r.name as room_name
            FROM classes c
            LEFT JOIN teachers t ON c.class_teacher_id = t.id
            LEFT JOIN rooms r ON c.room_id = r.id
            WHERE c.id = ? AND c.school_id = ?
        ");
        $stmt->execute([$id, $payload['school_id']]);
        $class = $stmt->fetch();

        if (!$class) {
            return $this->error('Class not found', 404);
        }

        // Get students
        $stmt = $this->db->prepare("
            SELECT s.id, s.student_id, s.first_name, s.last_name, s.status, u.email
            FROM students s
            LEFT JOIN users u ON s.user_id = u.id
            WHERE s.class_id = ? AND s.status != 'deleted'
            ORDER BY s.last_name, s.first_name
        ");
        $stmt->execute([$id]);
        $class['students'] = $stmt->fetchAll();

        // Get teachers
        $stmt = $this->db->prepare("
            SELECT t.id, t.employee_id, t.first_name, t.last_name,
                   GROUP_CONCAT(sub.name) as subjects
            FROM teachers t
            JOIN teacher_classes tc ON t.id = tc.teacher_id
            LEFT JOIN teacher_subjects ts ON t.id = ts.teacher_id
            LEFT JOIN subjects sub ON ts.subject_id = sub.id
            WHERE tc.class_id = ?
            GROUP BY t.id
        ");
        $stmt->execute([$id]);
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
            FROM timetable tt
            JOIN subjects s ON tt.subject_id = s.id
            JOIN teachers t ON tt.teacher_id = t.id
            WHERE tt.class_id = ?
            ORDER BY tt.day_of_week, tt.start_time
        ");
        $stmt->execute([$id]);
        $class['timetable'] = $stmt->fetchAll();

        return $this->success($class);
    }

    public function store($data) {
        $payload = RBACMiddleware::requirePermission('classes.create');

        $required = ['name', 'grade'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("$field is required", 400);
            }
        }

        // Check for duplicate class name in same grade
        $stmt = $this->db->prepare("
            SELECT id FROM classes 
            WHERE name = ? AND grade = ? AND school_id = ?
        ");
        $stmt->execute([$data['name'], $data['grade'], $payload['school_id']]);
        if ($stmt->fetch()) {
            return $this->error('A class with this name already exists in this grade', 409);
        }

        $stmt = $this->db->prepare("
            INSERT INTO classes (
                school_id, name, grade, section, class_teacher_id,
                room_id, capacity, academic_year, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW())
        ");
        $stmt->execute([
            $payload['school_id'],
            $data['name'],
            $data['grade'],
            $data['section'] ?? null,
            $data['class_teacher_id'] ?? null,
            $data['room_id'] ?? null,
            $data['capacity'] ?? 40,
            $data['academic_year'] ?? date('Y')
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

        return $this->success(['id' => $classId], 'Class created successfully', 201);
    }

    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('classes.update');

        $stmt = $this->db->prepare("SELECT * FROM classes WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $class = $stmt->fetch();

        if (!$class) {
            return $this->error('Class not found', 404);
        }

        $fields = [];
        $values = [];
        $updatable = [
            'name', 'grade', 'section', 'class_teacher_id',
            'room_id', 'capacity', 'status'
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

        return $this->success(null, 'Class updated successfully');
    }

    public function destroy($id) {
        $payload = RBACMiddleware::requirePermission('classes.delete');

        $stmt = $this->db->prepare("SELECT * FROM classes WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $class = $stmt->fetch();

        if (!$class) {
            return $this->error('Class not found', 404);
        }

        // Check for active students
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM students WHERE class_id = ? AND status = 'active'");
        $stmt->execute([$id]);
        if ($stmt->fetch()['count'] > 0) {
            return $this->error('Cannot delete class with active students', 400);
        }

        $stmt = $this->db->prepare("UPDATE classes SET status = 'inactive', updated_at = NOW() WHERE id = ?");
        $stmt->execute([$id]);

        $this->logAudit($payload['user_id'], 'class_delete', "Deleted class: {$class['name']}");

        return $this->success(null, 'Class deleted successfully');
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
        return $this->success($grades);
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
