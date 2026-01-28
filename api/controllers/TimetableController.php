<?php
/**
 * Timetable Controller - PDO Version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class TimetableController {
    private $db;
    private $rbac;

    public function __construct() {
        $this->db = getDB();
    }

    public function index($params = []) {
        RBACMiddleware::requirePermission('timetable.view');
        
        $classId = isset($params['class_id']) ? (int)$params['class_id'] : null;
        $teacherId = isset($params['teacher_id']) ? (int)$params['teacher_id'] : null;
        $day = isset($params['day']) ? trim($params['day']) : '';

        $where = "WHERE 1=1";
        $bindParams = [];

        if ($classId) {
            $where .= " AND t.class_id = ?";
            $bindParams[] = $classId;
        }

        if ($teacherId) {
            $where .= " AND t.teacher_id = ?";
            $bindParams[] = $teacherId;
        }

        if ($day) {
            $where .= " AND t.day_of_week = ?";
            $bindParams[] = $day;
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
        $stmt->execute($bindParams);
        $timetables = $stmt->fetchAll(\PDO::FETCH_ASSOC);

        return ApiResponse::wrap($timetables, 'timetables');
    }

    public function store($data) {
        RBACMiddleware::requirePermission('timetable.create');
        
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

        $sql = "INSERT INTO timetables (school_id, class_id, subject_id, teacher_id, day_of_week, start_time, end_time, room, term, academic_year, timetable_code)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $data['school_id'],
            $data['class_id'],
            $data['subject_id'],
            $data['teacher_id'],
            $data['day_of_week'],
            $data['start_time'],
            $data['end_time'],
            $data['room'] ?? null,
            $data['term'] ?? 1,
            $data['academic_year'] ?? date('Y'),
            $this->generateCode()
        ]);

        return ApiResponse::wrap(['id' => $this->db->lastInsertId()], 'Timetable entry created');
    }

    public function update($id, $data) {
        RBACMiddleware::requirePermission('timetable.update');
        
        $fields = [];
        $values = [];

        $allowedFields = ['day_of_week', 'start_time', 'end_time', 'room', 'subject_id', 'teacher_id'];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $values[] = $id;

        $sql = "UPDATE timetables SET " . implode(", ", $fields) . " WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($values);

        return $this->success(null, 'Timetable entry updated');
    }

    public function destroy($id) {
        RBACMiddleware::requirePermission('timetable.delete');
        
        $stmt = $this->db->prepare("DELETE FROM timetables WHERE id = ?");
        $stmt->execute([$id]);

        return $this->success(null, 'Timetable entry deleted');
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
        $stmt->execute([
            $data['teacher_id'], 
            $data['day_of_week'], 
            $data['start_time'], 
            $data['start_time'], 
            $data['end_time'], 
            $data['end_time']
        ]);
        if ($stmt->fetch(\PDO::FETCH_ASSOC)) {
            return 'Teacher has a conflicting class at this time';
        }

        // Check class conflict
        $sql = "SELECT id FROM timetables WHERE class_id = ? AND day_of_week = ? AND 
                ((start_time <= ? AND end_time > ?) OR (start_time < ? AND end_time >= ?))";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $data['class_id'], 
            $data['day_of_week'],
            $data['start_time'], 
            $data['start_time'], 
            $data['end_time'], 
            $data['end_time']
        ]);
        if ($stmt->fetch(\PDO::FETCH_ASSOC)) {
            return 'Class already has a lesson at this time';
        }

        // Check room conflict (if room specified)
        if (!empty($data['room'])) {
            $sql = "SELECT id FROM timetables WHERE room = ? AND day_of_week = ? AND 
                    ((start_time <= ? AND end_time > ?) OR (start_time < ? AND end_time >= ?))";
            $stmt = $this->db->prepare($sql);
            $stmt->execute([
                $data['room'],
                $data['day_of_week'],
                $data['start_time'],
                $data['start_time'],
                $data['end_time'],
                $data['end_time']
            ]);
            if ($stmt->fetch(\PDO::FETCH_ASSOC)) {
                return 'Room already booked at this time';
            }
        }

        return null;
    }

    private function generateCode() {
        $timestamp = microtime(true) * 10000;
        $random = mt_rand(1000, 9999);
        return 'TT' . substr((int)$timestamp, -8) . $random;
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
