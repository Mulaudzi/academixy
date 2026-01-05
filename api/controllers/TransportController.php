<?php
/**
 * Transport Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class TransportController {
    private $db;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->rbac = new RBACMiddleware();
    }

    // Index method for listing routes (works with or without school_id)
    public function index($params = []) {
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;
        
        $where = "WHERE 1=1";
        $bindParams = [];
        
        if ($schoolId) {
            $where .= " AND r.school_id = ?";
            $bindParams[] = $schoolId;
        }
        
        $sql = "SELECT r.*, 
                (SELECT COUNT(*) FROM transport_assignments ta WHERE ta.route_id = r.id AND ta.status = 'active') as student_count,
                (SELECT COUNT(*) FROM transport_vehicles v WHERE v.route_id = r.id AND v.status = 'active') as vehicle_count
                FROM transport_routes r {$where} ORDER BY r.route_name";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $routes = $stmt->fetchAll(\PDO::FETCH_ASSOC);
        
        foreach ($routes as &$row) {
            if (isset($row['pickup_points'])) {
                $row['pickup_points'] = json_decode($row['pickup_points'], true);
            }
        }

        return $this->success($routes);
    }

    public function getRoutes($schoolId) {
        $sql = "SELECT r.*, 
                (SELECT COUNT(*) FROM transport_assignments ta WHERE ta.route_id = r.id AND ta.status = 'active') as student_count,
                (SELECT COUNT(*) FROM transport_vehicles v WHERE v.route_id = r.id AND v.status = 'active') as vehicle_count
                FROM transport_routes r WHERE r.school_id = ? ORDER BY r.route_name";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId]);
        $routes = $stmt->fetchAll(\PDO::FETCH_ASSOC);
        
        foreach ($routes as &$row) {
            if (isset($row['pickup_points'])) {
                $row['pickup_points'] = json_decode($row['pickup_points'], true);
            }
        }

        return $this->success($routes);
    }

    public function createRoute($data) {
        $this->rbac->requirePermission('transport.create');
        
        $sql = "INSERT INTO transport_routes (school_id, route_name, description, pickup_points, distance_km, monthly_fee)
                VALUES (?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $pickupPoints = json_encode($data['pickup_points'] ?? []);
        $stmt->execute([
            $data['school_id'],
            $data['route_name'],
            $data['description'] ?? null,
            $pickupPoints,
            $data['distance_km'] ?? null,
            $data['monthly_fee'] ?? 0
        ]);

        if ($stmt->rowCount() > 0) {
            return $this->success(['id' => $this->db->lastInsertId()], 'Route created');
        }

        return $this->error('Failed to create route', 500);
    }

    public function getVehicles($schoolId) {
        $sql = "SELECT v.*, r.route_name
                FROM transport_vehicles v
                LEFT JOIN transport_routes r ON v.route_id = r.id
                WHERE v.school_id = ? ORDER BY v.vehicle_number";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId]);
        $vehicles = $stmt->fetchAll(\PDO::FETCH_ASSOC);

        return $this->success($vehicles);
    }

    public function createVehicle($data) {
        $this->rbac->requirePermission('transport.create');
        
        $sql = "INSERT INTO transport_vehicles (school_id, route_id, vehicle_number, vehicle_type, capacity, driver_name, driver_phone, driver_license, assistant_name, assistant_phone, insurance_expiry, fitness_expiry)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $data['school_id'],
            $data['route_id'] ?? null,
            $data['vehicle_number'],
            $data['vehicle_type'] ?? 'bus',
            $data['capacity'],
            $data['driver_name'] ?? null,
            $data['driver_phone'] ?? null,
            $data['driver_license'] ?? null,
            $data['assistant_name'] ?? null,
            $data['assistant_phone'] ?? null,
            $data['insurance_expiry'] ?? null,
            $data['fitness_expiry'] ?? null
        ]);

        if ($stmt->rowCount() > 0) {
            return $this->success(['id' => $this->db->lastInsertId()], 'Vehicle added');
        }

        return $this->error('Failed to add vehicle', 500);
    }

    public function assignStudent($data) {
        $this->rbac->requirePermission('transport.assign');
        
        $sql = "INSERT INTO transport_assignments (student_id, route_id, vehicle_id, pickup_point, pickup_time, drop_time, start_date)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE route_id = VALUES(route_id), vehicle_id = VALUES(vehicle_id), pickup_point = VALUES(pickup_point)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $data['student_id'],
            $data['route_id'],
            $data['vehicle_id'] ?? null,
            $data['pickup_point'] ?? null,
            $data['pickup_time'] ?? null,
            $data['drop_time'] ?? null,
            $data['start_date'] ?? date('Y-m-d')
        ]);

        if ($stmt->rowCount() >= 0) {
            return $this->success(null, 'Student assigned to transport');
        }

        return $this->error('Failed to assign student', 500);
    }

    public function getRouteStudents($routeId) {
        $sql = "SELECT ta.*, CONCAT(s.first_name, ' ', s.last_name) as student_name, s.student_id as student_code, c.name as class_name
                FROM transport_assignments ta
                INNER JOIN students s ON ta.student_id = s.id
                LEFT JOIN classes c ON s.class_id = c.id
                WHERE ta.route_id = ? AND ta.status = 'active'
                ORDER BY ta.pickup_time, s.last_name";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$routeId]);
        $students = $stmt->fetchAll(\PDO::FETCH_ASSOC);

        return $this->success($students);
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
