<?php
/**
 * Timetable Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class TimetableController {
    private $db;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->rbac = new RBACMiddleware();
    }

    public function index($params = []) {
        $this->rbac->requirePermission('timetable.view');
        
        $classId = isset($params['class_id']) ? (int)$params['class_id'] : null;
        $teacherId = isset($params['teacher_id']) ? (int)$params['teacher_id'] : null;
        $day = isset($params['day']) ? trim($params['day']) : '';

        $where = "WHERE 1=1";
        $bindParams = [];
        $types = "";

        if ($classId) {
            $where .= " AND t.class_id = ?";
            $bindParams[] = $classId;
            $types .= "i";
        }

        if ($teacherId) {
            $where .= " AND t.teacher_id = ?";
            $bindParams[] = $teacherId;
            $types .= "i";
        }

        if ($day) {
            $where .= " AND t.day_of_week = ?";
            $bindParams[] = $day;
            $types .= "s";
        }

        $sql = "SELECT t.*, s.name as subject_name, c.name as class_name,
                CONCAT(te.first_name, ' ', te.last_name) as teacher_name
                FROM timetables t
                LEFT JOIN subjects s ON t.subject_id = s.id
                LEFT JOIN classes c ON t.class_id = c.id
                LEFT JOIN teachers te ON t.teacher_id = te.id
                {$where}
                ORDER BY FIELD(t.day_of_week, 'monday','tuesday','wednesday','thursday','friday'), t.start_time";

        $stmt = $this->db->prepare($sql);
        if (!empty($bindParams)) {
            $stmt->bind_param($types, ...$bindParams);
        }
        $stmt->execute();
        $result = $stmt->get_result();
        
        $timetables = [];
        while ($row = $result->fetch_assoc()) {
            $timetables[] = $row;
        }

        return $this->success($timetables, 'Timetable retrieved successfully');
    }

    public function store($data) {
        $this->rbac->requirePermission('timetable.create');
        
        $required = ['school_id', 'class_id', 'subject_id', 'teacher_id', 'day_of_week', 'start_time', 'end_time'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        // Check for conflicts
        $conflict = $this->checkConflict($data);
        if ($conflict) {
            return $this->error($conflict, 400);
        }

        $sql = "INSERT INTO timetables (school_id, class_id, subject_id, teacher_id, day_of_week, start_time, end_time, room, term, academic_year)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("iiiissssii",
            $data['school_id'],
            $data['class_id'],
            $data['subject_id'],
            $data['teacher_id'],
            $data['day_of_week'],
            $data['start_time'],
            $data['end_time'],
            $data['room'] ?? null,
            $data['term'] ?? 1,
            $data['academic_year'] ?? date('Y')
        );

        if ($stmt->execute()) {
            return $this->success(['id' => $this->db->insert_id], 'Timetable entry created');
        }

        return $this->error('Failed to create timetable entry', 500);
    }

    public function update($id, $data) {
        $this->rbac->requirePermission('timetable.update');
        
        $fields = [];
        $values = [];
        $types = "";

        $allowedFields = ['day_of_week', 'start_time', 'end_time', 'room', 'subject_id', 'teacher_id'];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
                $types .= in_array($field, ['subject_id', 'teacher_id']) ? "i" : "s";
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $values[] = $id;
        $types .= "i";

        $sql = "UPDATE timetables SET " . implode(", ", $fields) . " WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$values);

        if ($stmt->execute()) {
            return $this->success(null, 'Timetable entry updated');
        }

        return $this->error('Failed to update timetable entry', 500);
    }

    public function destroy($id) {
        $this->rbac->requirePermission('timetable.delete');
        
        $stmt = $this->db->prepare("DELETE FROM timetables WHERE id = ?");
        $stmt->bind_param("i", $id);

        if ($stmt->execute()) {
            return $this->success(null, 'Timetable entry deleted');
        }

        return $this->error('Failed to delete timetable entry', 500);
    }

    public function getClassSchedule($classId) {
        return $this->index(['class_id' => $classId]);
    }

    public function getTeacherSchedule($teacherId) {
        return $this->index(['teacher_id' => $teacherId]);
    }

    private function checkConflict($data) {
        // Check teacher conflict
        $sql = "SELECT id FROM timetables WHERE teacher_id = ? AND day_of_week = ? AND 
                ((start_time <= ? AND end_time > ?) OR (start_time < ? AND end_time >= ?))";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("isssss", $data['teacher_id'], $data['day_of_week'], 
            $data['start_time'], $data['start_time'], $data['end_time'], $data['end_time']);
        $stmt->execute();
        if ($stmt->get_result()->fetch_assoc()) {
            return 'Teacher has a conflicting class at this time';
        }

        // Check class conflict
        $sql = "SELECT id FROM timetables WHERE class_id = ? AND day_of_week = ? AND 
                ((start_time <= ? AND end_time > ?) OR (start_time < ? AND end_time >= ?))";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("isssss", $data['class_id'], $data['day_of_week'],
            $data['start_time'], $data['start_time'], $data['end_time'], $data['end_time']);
        $stmt->execute();
        if ($stmt->get_result()->fetch_assoc()) {
            return 'Class already has a lesson at this time';
        }

        return null;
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
