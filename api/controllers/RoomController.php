<?php

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/IdentifierService.php';

class RoomController {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    public function index($limit = 10, $offset = 0) {
        $payload = RBACMiddleware::requirePermission('rooms.view');

        $stmt = $this->db->prepare("
            SELECT SQL_CALC_FOUND_ROWS r.*, 
                   COALESCE(r.room_code, CONCAT('ROOM', r.id)) as room_code
            FROM rooms r
            WHERE r.school_id = ?
            LIMIT ? OFFSET ?
        ");
        $stmt->execute([$payload['school_id'], $limit, $offset]);
        $rooms = $stmt->fetchAll(PDO::FETCH_ASSOC);

        $total = $this->db->query("SELECT FOUND_ROWS() as count")->fetch()['count'];

        return ApiResponse::paginate($rooms, $total, $limit, $offset);
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('rooms.view');

        $stmt = $this->db->prepare("
            SELECT r.*, 
                   COALESCE(r.room_code, CONCAT('ROOM', r.id)) as room_code
            FROM rooms r
            WHERE r.id = ? AND r.school_id = ?
        ");
        $stmt->execute([$id, $payload['school_id']]);
        $room = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$room) {
            return $this->error('Room not found', 404);
        }

        return ApiResponse::wrap($room);
    }

    public function store($data) {
        $payload = RBACMiddleware::requirePermission('rooms.create');

        $required = ['name'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("$field is required", 400);
            }
        }

        $roomCode = $this->generateCode();

        $stmt = $this->db->prepare("
            INSERT INTO rooms (
                school_id, name, room_type, building, floor,
                capacity, room_code, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
        ");
        
        $stmt->execute([
            $payload['school_id'],
            $data['name'],
            $data['room_type'] ?? 'classroom',
            $data['building'] ?? null,
            $data['floor'] ?? null,
            $data['capacity'] ?? 30,
            $roomCode
        ]);

        $roomId = $this->db->lastInsertId();

        $this->logAudit($payload['user_id'], 'room_create', "Created room: {$data['name']}");

        // Fetch and return the created room with code
        $stmt = $this->db->prepare("SELECT * FROM rooms WHERE id = ? AND school_id = ?");
        $stmt->execute([$roomId, $payload['school_id']]);
        $newRoom = $stmt->fetch(PDO::FETCH_ASSOC);

        return ApiResponse::wrap($newRoom, 'Room created successfully', 201);
    }

    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('rooms.update');

        $stmt = $this->db->prepare("SELECT id FROM rooms WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        if (!$stmt->fetch()) {
            return $this->error('Room not found', 404);
        }

        $updateFields = [];
        $params = [];

        if (isset($data['name'])) {
            $updateFields[] = "name = ?";
            $params[] = $data['name'];
        }
        if (isset($data['room_type'])) {
            $updateFields[] = "room_type = ?";
            $params[] = $data['room_type'];
        }
        if (isset($data['capacity'])) {
            $updateFields[] = "capacity = ?";
            $params[] = $data['capacity'];
        }
        if (isset($data['status'])) {
            $updateFields[] = "status = ?";
            $params[] = $data['status'];
        }

        if (empty($updateFields)) {
            return $this->error('No fields to update', 400);
        }

        $params[] = $id;
        $params[] = $payload['school_id'];
        $sql = "UPDATE rooms SET " . implode(", ", $updateFields) . " WHERE id = ? AND school_id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);

        $this->logAudit($payload['user_id'], 'room_update', "Updated room: $id");

        return ApiResponse::wrap(['id' => $id], 'Room updated successfully');
    }

    public function delete($id) {
        $payload = RBACMiddleware::requirePermission('rooms.delete');

        $stmt = $this->db->prepare("SELECT id FROM rooms WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        if (!$stmt->fetch()) {
            return $this->error('Room not found', 404);
        }

        $stmt = $this->db->prepare("UPDATE rooms SET status = 'inactive' WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);

        $this->logAudit($payload['user_id'], 'room_delete', "Deleted room: $id");

        return ApiResponse::wrap(null, 'Room deleted successfully');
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
        $logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
    }

    private function error($message, $code = 400) {
        return ApiResponse::error($message, $code);
    }
}
