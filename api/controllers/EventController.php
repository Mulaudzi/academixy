<?php
/**
 * Events Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';

class EventController {
    private $db;
    private const TYPES = ['academic', 'sports', 'cultural', 'meeting', 'holiday', 'exam', 'other'];
    private const STATUSES = ['scheduled', 'ongoing', 'completed', 'cancelled'];
    private const AUDIENCES = ['student', 'parent', 'teacher', 'staff', 'driver', 'admin'];

    public function __construct() {
        $this->db = getDB();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('events.view');
        
        $schoolId = $payload['school_id'];

        if (!empty($params['breaks'])) {
            $q=$this->db->prepare("SELECT ends, LEAD(starts) OVER (ORDER BY starts) AS next_start FROM academic_periods WHERE school_id=?");
            $q->execute([$schoolId]);
            return ApiResponse::wrap(array_values(array_filter($q->fetchAll(PDO::FETCH_ASSOC),fn($r)=>$r['next_start']!==null)));
        }
        $stmt = $this->db->prepare("SELECT e.*,
            (SELECT SUM(a.attending) FROM campus_event_answers a WHERE a.school_id=e.school_id AND a.event_id=e.id) AS coming,
            (SELECT a.attending FROM campus_event_answers a WHERE a.school_id=e.school_id AND a.event_id=e.id AND a.user_id=?) AS my_answer
            FROM events e WHERE school_id = ? ORDER BY start_date");
        $stmt->execute([$payload['user_id'],$schoolId]);
        $events = $stmt->fetchAll();
        
        // Decode JSON fields
        foreach ($events as &$event) {
            $event['target_audience'] = json_decode($event['target_audience'] ?? '[]', true);
        }

        return ApiResponse::wrap($events, 'events');
    }

    public function answer($id,$data) {
        $actor=RBACMiddleware::requirePermission('events.view');
        if (!is_bool($data['attending']??null)) return ApiResponse::error('Choose yes or no.',422);
        $q=$this->db->prepare("SELECT id FROM events WHERE school_id=? AND id=? AND status IN ('scheduled','ongoing')
            AND COALESCE(end_date,start_date)>=DATE(UTC_TIMESTAMP()+INTERVAL 2 HOUR) FOR UPDATE");
        $q->execute([$actor['school_id'],$id]);
        if (!$q->fetchColumn()) return ApiResponse::error('Event unavailable.',404);
        $this->db->prepare('INSERT INTO campus_event_answers(school_id,event_id,user_id,attending) VALUES(?,?,?,?)
            ON DUPLICATE KEY UPDATE attending=VALUES(attending)')->execute([$actor['school_id'],$id,$actor['user_id'],(int)$data['attending']]);
        return ApiResponse::wrap(['attending'=>$data['attending']]);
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
        return ApiResponse::wrap($event, 'events');
    }

    public function store($data) {
        $payload = RBACMiddleware::requirePermission('events.create');

        $error = $this->validate($data, false);
        if ($error) return $error;

        $stmt = $this->db->prepare("
            INSERT INTO events (
                school_id, title, description, event_type, start_date, end_date,
                start_time, end_time, location, is_all_day, is_public, target_audience,
                event_code, status, created_by, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, NOW())
        ");
        
        $targetAudience = json_encode($data['target_audience'] ?? []);
        $this->db->beginTransaction();
        try {
            $stmt->execute([
                $payload['school_id'],
                trim($data['title']),
                isset($data['description']) ? trim((string)$data['description']) : null,
                $data['event_type'] ?? 'other',
                $data['start_date'],
                $data['end_date'] ?? $data['start_date'],
                $data['start_time'] ?? null,
                $data['end_time'] ?? null,
                isset($data['location']) ? trim((string)$data['location']) : null,
                !empty($data['is_all_day']) ? 1 : 0,
                array_key_exists('is_public', $data) && !$data['is_public'] ? 0 : 1,
                $targetAudience,
                $this->generateCode(),
                $payload['user_id']
            ]);

            $eventId = (int)$this->db->lastInsertId();
            $this->logAudit($payload['user_id'], 'event_create', "Created event ID: {$eventId}");
            (new DomainEventService($this->db))->append(
                (int)$payload['school_id'], (int)$payload['user_id'], 'event', (string)$eventId,
                'event.created', ['event_id'=>(string)$eventId, 'status'=>'scheduled', 'event_type'=>$data['event_type'] ?? 'other'],
                "event:{$eventId}:created"
            );
            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }

        // Fetch and return the created event with code
        $stmt = $this->db->prepare("SELECT * FROM events WHERE id = ? AND school_id = ?");
        $stmt->execute([$eventId, $payload['school_id']]);
        $newEvent = $stmt->fetch(PDO::FETCH_ASSOC);

        return ApiResponse::wrap($newEvent, 'Event created successfully', 201);
    }

    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('events.update');
        
        $stmt = $this->db->prepare("SELECT * FROM events WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        $event = $stmt->fetch();

        if (!$event) {
            return $this->error('Event not found', 404);
        }
        if ($event['status'] === 'cancelled') return $this->error('Cancelled events cannot be edited', 409);
        $candidate = array_merge($event, $data);
        if (!array_key_exists('target_audience', $data)) {
            $candidate['target_audience'] = json_decode((string)($event['target_audience'] ?? '[]'), true);
        }
        $error = $this->validate($candidate, false);
        if ($error) return $error;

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

        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("UPDATE events SET " . implode(", ", $fields) . " WHERE id = ? AND school_id = ?");
            $stmt->execute($values);
            $this->logAudit($payload['user_id'], 'event_update', "Updated event ID: {$id}");
            (new DomainEventService($this->db))->append(
                (int)$payload['school_id'], (int)$payload['user_id'], 'event', (string)$id,
                'event.updated', ['event_id'=>(string)$id, 'changed_fields'=>array_values(array_intersect(array_keys($data), [...$allowedFields, 'target_audience']))],
                "event:{$id}:updated:" . bin2hex(random_bytes(8))
            );
            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }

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

        if ($event['status'] === 'cancelled') return $this->success(null, 'Event is already cancelled');
        $this->db->beginTransaction();
        try {
            $stmt = $this->db->prepare("UPDATE events SET status = 'cancelled', updated_at = NOW() WHERE id = ? AND school_id = ?");
            $stmt->execute([$id, $payload['school_id']]);
            $this->logAudit($payload['user_id'], 'event_cancel', "Cancelled event ID: {$id}");
            (new DomainEventService($this->db))->append(
                (int)$payload['school_id'], (int)$payload['user_id'], 'event', (string)$id,
                'event.archived', ['event_id'=>(string)$id, 'status'=>'cancelled'],
                "event:{$id}:archived"
            );
            $this->db->commit();
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }

        return $this->success(null, 'Event cancelled successfully');
    }

    public function getUpcoming($schoolId = null, $limit = 10) {
        $payload = RBACMiddleware::requirePermission('events.view');
        $schoolId = $payload['school_id'];
        $limit = max(1, min((int)$limit, 100));
        
        $stmt = $this->db->prepare("
            SELECT * FROM events 
            WHERE school_id = ? AND start_date >= CURDATE() AND status = 'scheduled' 
            ORDER BY start_date 
            LIMIT ?
        ");
        $stmt->execute([$schoolId, $limit]);
        $events = $stmt->fetchAll();

        return ApiResponse::wrap($events, 'events');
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

    private function validate(array $data, bool $partial): ?array {
        if (!$partial && trim((string)($data['title'] ?? '')) === '') return $this->error('title is required', 422);
        if (!$partial && trim((string)($data['start_date'] ?? '')) === '') return $this->error('start_date is required', 422);
        if (isset($data['title']) && (trim((string)$data['title']) === '' || mb_strlen(trim((string)$data['title'])) > 255)) return $this->error('title must be between 1 and 255 characters', 422);
        foreach (['description'=>10000, 'location'=>255] as $field=>$limit) if (isset($data[$field]) && mb_strlen((string)$data[$field]) > $limit) return $this->error("{$field} is too long", 422);
        if (isset($data['event_type']) && !in_array($data['event_type'], self::TYPES, true)) return $this->error('Invalid event type', 422);
        if (isset($data['status']) && !in_array($data['status'], self::STATUSES, true)) return $this->error('Invalid event status', 422);
        foreach (['start_date', 'end_date'] as $field) if (isset($data[$field]) && !$this->validDate((string)$data[$field])) return $this->error("{$field} must use YYYY-MM-DD", 422);
        if (isset($data['start_date'], $data['end_date']) && $data['end_date'] < $data['start_date']) return $this->error('end_date cannot be before start_date', 422);
        if (isset($data['target_audience'])) {
            if (!is_array($data['target_audience']) || count($data['target_audience']) > count(self::AUDIENCES)) return $this->error('Invalid target audience', 422);
            foreach ($data['target_audience'] as $audience) if (!is_string($audience) || !in_array($audience, self::AUDIENCES, true)) return $this->error('Invalid target audience', 422);
        }
        return null;
    }

    private function validDate(string $value): bool {
        $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
        return $date && $date->format('Y-m-d') === $value;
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
        return ['success' => true, 'message' => $message, 'data' => $data];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'message' => $message, 'data' => null];
    }
}
