<?php
/**
 * Events Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class EventController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
        $this->rbac = new RBACMiddleware();
    }

    public function index($params = []) {
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;
        $startDate = isset($params['start_date']) ? $params['start_date'] : date('Y-m-01');
        $endDate = isset($params['end_date']) ? $params['end_date'] : date('Y-m-t');
        $eventType = isset($params['event_type']) ? trim($params['event_type']) : '';

        $where = "WHERE start_date >= ? AND start_date <= ?";
        $bindParams = [$startDate, $endDate];
        $types = "ss";

        if ($schoolId) {
            $where .= " AND school_id = ?";
            $bindParams[] = $schoolId;
            $types .= "i";
        }

        if ($eventType) {
            $where .= " AND event_type = ?";
            $bindParams[] = $eventType;
            $types .= "s";
        }

        $sql = "SELECT * FROM events {$where} ORDER BY start_date, start_time";

        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$bindParams);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $events = [];
        while ($row = $result->fetch_assoc()) {
            $row['target_audience'] = json_decode($row['target_audience'], true);
            $events[] = $row;
        }

        return $this->success($events);
    }

    public function show($id) {
        $sql = "SELECT e.*, CONCAT(u.first_name, ' ', u.last_name) as created_by_name
                FROM events e
                LEFT JOIN users u ON e.created_by = u.id
                WHERE e.id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $event = $stmt->get_result()->fetch_assoc();

        if (!$event) {
            return $this->error('Event not found', 404);
        }

        $event['target_audience'] = json_decode($event['target_audience'], true);
        return $this->success($event);
    }

    public function store($data) {
        $this->rbac->requirePermission('events.create');
        
        $user = $this->auth->authenticate();

        $sql = "INSERT INTO events (school_id, title, description, event_type, start_date, end_date, start_time, end_time, location, is_all_day, is_public, target_audience, created_by)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $targetAudience = json_encode($data['target_audience'] ?? []);
        $stmt->bind_param("issssssssiisi",
            $data['school_id'],
            $data['title'],
            $data['description'] ?? null,
            $data['event_type'] ?? 'other',
            $data['start_date'],
            $data['end_date'] ?? $data['start_date'],
            $data['start_time'] ?? null,
            $data['end_time'] ?? null,
            $data['location'] ?? null,
            $data['is_all_day'] ?? false,
            $data['is_public'] ?? true,
            $targetAudience,
            $user['user_id']
        );

        if ($stmt->execute()) {
            return $this->show($this->db->insert_id);
        }

        return $this->error('Failed to create event', 500);
    }

    public function update($id, $data) {
        $this->rbac->requirePermission('events.update');
        
        $fields = [];
        $values = [];
        $types = "";

        $allowedFields = ['title', 'description', 'event_type', 'start_date', 'end_date', 'start_time', 'end_time', 'location', 'is_all_day', 'is_public', 'status'];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
                $types .= in_array($field, ['is_all_day', 'is_public']) ? "i" : "s";
            }
        }

        if (isset($data['target_audience'])) {
            $fields[] = "target_audience = ?";
            $values[] = json_encode($data['target_audience']);
            $types .= "s";
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $values[] = $id;
        $types .= "i";

        $sql = "UPDATE events SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$values);

        if ($stmt->execute()) {
            return $this->show($id);
        }

        return $this->error('Failed to update event', 500);
    }

    public function destroy($id) {
        $this->rbac->requirePermission('events.delete');
        
        $stmt = $this->db->prepare("DELETE FROM events WHERE id = ?");
        $stmt->bind_param("i", $id);

        if ($stmt->execute()) {
            return $this->success(null, 'Event deleted');
        }

        return $this->error('Failed to delete event', 500);
    }

    public function getUpcoming($schoolId, $limit = 10) {
        $sql = "SELECT * FROM events WHERE school_id = ? AND start_date >= CURDATE() AND status = 'scheduled' ORDER BY start_date LIMIT ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("ii", $schoolId, $limit);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $events = [];
        while ($row = $result->fetch_assoc()) {
            $events[] = $row;
        }

        return $this->success($events);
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
