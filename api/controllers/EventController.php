<?php
/**
 * Events Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class EventController {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('events.view');
        
        $schoolId = $payload['school_id'];
        $startDate = isset($params['start_date']) ? $params['start_date'] : date('Y-m-01');
        $endDate = isset($params['end_date']) ? $params['end_date'] : date('Y-m-t');
        $eventType = isset($params['event_type']) ? trim($params['event_type']) : '';

        $where = ["start_date >= ?", "start_date <= ?", "school_id = ?"];
        $bindParams = [$startDate, $endDate, $schoolId];

        if ($eventType) {
            $where[] = "event_type = ?";
            $bindParams[] = $eventType;
        }

        $whereClause = implode(' AND ', $where);
        $sql = "SELECT * FROM events WHERE {$whereClause} ORDER BY start_date, start_time";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $events = $stmt->fetchAll();
        
        // Decode JSON fields
        foreach ($events as &$event) {
            $event['target_audience'] = json_decode($event['target_audience'] ?? '[]', true);
        }

        return $this->success($events);
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('events.view');

        $stmt = $this->db->prepare("
            SELECT e.*, CONCAT(u.first_name, ' ', u.last_name) as created_by_name
            FROM events e
            LEFT JOIN users u ON e.created_by = u.id
            WHERE e.id = ? AND e.school_id = ?
        ");
        $stmt->execute([$id, $payload['school_id']]);
        $event = $stmt->fetch();

        if (!$event) {
            return $this->error('Event not found', 404);
        }

        $event['target_audience'] = json_decode($event['target_audience'] ?? '[]', true);
        return $this->success($event);
    }

    public function store($data) {
        $payload = RBACMiddleware::requirePermission('events.create');

        $required = ['title', 'start_date'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("$field is required", 400);
            }
        }

        $stmt = $this->db->prepare("
            INSERT INTO events (
                school_id, title, description, event_type, start_date, end_date,
                start_time, end_time, location, is_all_day, is_public, target_audience,
                status, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, NOW())
        ");
        
        $targetAudience = json_encode($data['target_audience'] ?? []);
        $stmt->execute([
            $payload['school_id'],
            $data['title'],
            $data['description'] ?? null,
            $data['event_type'] ?? 'other',
            $data['start_date'],
            $data['end_date'] ?? $data['start_date'],
            $data['start_time'] ?? null,
            $data['end_time'] ?? null,
            $data['location'] ?? null,
            $data['is_all_day'] ?? 0,
            $data['is_public'] ?? 1,
            $targetAudience,
            $payload['user_id']
        ]);

        $eventId = $this->db->lastInsertId();
        
        $this->logAudit($payload['user_id'], 'event_create', "Created event: {$data['title']}");

        return $this->success(['id' => $eventId], 'Event created successfully', 201);
    }

    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('events.update');
        
        $stmt = $this->db->prepare("SELECT * FROM events WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $event = $stmt->fetch();

        if (!$event) {
            return $this->error('Event not found', 404);
        }

        $fields = [];
        $values = [];
        $allowedFields = ['title', 'description', 'event_type', 'start_date', 'end_date', 'start_time', 'end_time', 'location', 'is_all_day', 'is_public', 'status'];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }

        if (isset($data['target_audience'])) {
            $fields[] = "target_audience = ?";
            $values[] = json_encode($data['target_audience']);
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $fields[] = "updated_at = NOW()";
        $values[] = $id;
        $values[] = $payload['school_id'];

        $stmt = $this->db->prepare("UPDATE events SET " . implode(", ", $fields) . " WHERE id = ? AND school_id = ?");
        $stmt->execute($values);

        $this->logAudit($payload['user_id'], 'event_update', "Updated event ID: {$id}");

        return $this->success(null, 'Event updated successfully');
    }

    public function destroy($id) {
        $payload = RBACMiddleware::requirePermission('events.delete');
        
        $stmt = $this->db->prepare("SELECT * FROM events WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $event = $stmt->fetch();

        if (!$event) {
            return $this->error('Event not found', 404);
        }

        $stmt = $this->db->prepare("DELETE FROM events WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);

        $this->logAudit($payload['user_id'], 'event_delete', "Deleted event: {$event['title']}");

        return $this->success(null, 'Event deleted successfully');
    }

    public function getUpcoming($schoolId = null, $limit = 10) {
        $payload = RBACMiddleware::requirePermission('events.view');
        $schoolId = $schoolId ?? $payload['school_id'];
        
        $stmt = $this->db->prepare("
            SELECT * FROM events 
            WHERE school_id = ? AND start_date >= CURDATE() AND status = 'scheduled' 
            ORDER BY start_date 
            LIMIT ?
        ");
        $stmt->execute([$schoolId, $limit]);
        $events = $stmt->fetchAll();

        return $this->success($events);
    }

    public function getAssociations($id) {
        $payload = RBACMiddleware::requirePermission('events.view');

        $stmt = $this->db->prepare("SELECT * FROM events WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $event = $stmt->fetch();

        if (!$event) {
            return $this->error('Event not found', 404);
        }

        $associations = [];
        $warnings = [];
        $canDelete = true;

        // Check event participants/attendees (if table exists)
        try {
            $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM event_participants WHERE event_id = ?");
            $stmt->execute([$id]);
            $participantsCount = $stmt->fetch()['count'];
            if ($participantsCount > 0) {
                $associations[] = ['label' => 'Participants', 'count' => (int)$participantsCount];
                $warnings[] = "Event has {$participantsCount} registered participant(s)";
            }
        } catch (Exception $e) {
            // Table may not exist, skip
        }

        return $this->success([
            'associations' => $associations,
            'warnings' => $warnings,
            'canDelete' => $canDelete,
            'totalAssociations' => array_sum(array_column($associations, 'count'))
        ]);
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
        return ['success' => true, 'message' => $message, 'data' => $data];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'message' => $message, 'data' => null];
    }
}
