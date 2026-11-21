<?php
/**
 * Transport Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class TransportController {
    private $db;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
    }

    // Index method for listing routes (MANDATORY school_id)
    public function index($params = []) {
        // SECURITY: school_id is MANDATORY - no cross-tenant data access
        if (!isset($params['school_id']) || empty($params['school_id'])) {
            return $this->error('school_id is required in headers (X-School-ID) or params', 400);
        }
        
        $schoolId = (int)$params['school_id'];
        $where = "WHERE r.school_id = ?";
        $bindParams = [$schoolId];
        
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

        return ApiResponse::wrap($routes, 'transport_routes');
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

        return ApiResponse::wrap($routes, 'transport_routes');
    }

    public function createRoute($data) {
        RBACMiddleware::requirePermission('transport.create');
        
        $sql = "INSERT INTO transport_routes (school_id, route_name, description, pickup_points, distance_km, monthly_fee, route_code)
                VALUES (?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $pickupPoints = json_encode($data['pickup_points'] ?? []);
        $stmt->execute([
            $data['school_id'],
            $data['route_name'],
            $data['description'] ?? null,
            $pickupPoints,
            $data['distance_km'] ?? null,
            $data['monthly_fee'] ?? 0,
            $this->generateCode()
        ]);

        if ($stmt->rowCount() > 0) {
            return ApiResponse::wrap(['id' => $this->db->lastInsertId()], 'Route created');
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

        return ApiResponse::wrap($vehicles, 'transport_vehicles');
    }

    public function createVehicle($data) {
        RBACMiddleware::requirePermission('transport.create');
        
        // Validate required fields
        if (!isset($data['school_id']) || empty($data['school_id'])) {
            return $this->error('school_id is required', 400);
        }
        if (!isset($data['vehicle_number']) || empty($data['vehicle_number'])) {
            return $this->error('vehicle_number is required', 400);
        }
        if (!isset($data['capacity']) || empty($data['capacity'])) {
            return $this->error('capacity is required', 400);
        }

        // NOTE: Driver information should be managed via DriverController
        // Vehicle should only store: vehicle details, route assignment, maintenance dates
        $sql = "INSERT INTO transport_vehicles (school_id, route_id, vehicle_number, vehicle_type, capacity, insurance_expiry, fitness_expiry, vehicle_code, gps_enabled, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $data['school_id'],
            $data['route_id'] ?? null,
            $data['vehicle_number'],
            $data['vehicle_type'] ?? 'bus',
            $data['capacity'],
            $data['insurance_expiry'] ?? null,
            $data['fitness_expiry'] ?? null,
            $this->generateCode(),
            (int)($data['gps_enabled'] ?? false),
            $data['status'] ?? 'active'
        ]);

        if ($stmt->rowCount() > 0) {
            $vehicleId = $this->db->lastInsertId();
            return ApiResponse::wrap(['id' => $vehicleId], 'Vehicle added successfully. Assign driver via DriverController');
        }

        return $this->error('Failed to add vehicle', 500);
    }

    public function assignStudent($data) {
        RBACMiddleware::requirePermission('transport.assign');
        
        // SECURITY: Verify route and student belong to same school
        if (!isset($data['school_id']) || empty($data['school_id'])) {
            return $this->error('school_id is required', 400);
        }
        
        $schoolId = (int)$data['school_id'];
        
        // Verify route belongs to this school
        $stmt = $this->db->prepare("SELECT id FROM transport_routes WHERE id = ? AND school_id = ?");
        $stmt->execute([$data['route_id'], $schoolId]);
        if (!$stmt->fetch()) {
            return $this->error('Route not found or does not belong to your school', 403);
        }
        
        // Verify student belongs to this school
        $stmt = $this->db->prepare("SELECT id FROM students WHERE id = ? AND school_id = ?");
        $stmt->execute([$data['student_id'], $schoolId]);
        if (!$stmt->fetch()) {
            return $this->error('Student not found or does not belong to your school', 403);
        }
        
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

        return ApiResponse::wrap($students, 'transports');
    }

    public function getStats($schoolId) {
        $payload = RBACMiddleware::requirePermission('transport.view');
        
        // Verify school access
        if ($payload['school_id'] != $schoolId) {
            return $this->error('Unauthorized', 403);
        }

        $stats = [
            'total_routes' => 0,
            'total_vehicles' => 0,
            'total_students' => 0,
            'active_routes' => 0
        ];

        $sql = "SELECT COUNT(*) as count FROM transport_routes WHERE school_id = ? AND status = 'active'";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId]);
        $stats['active_routes'] = $stmt->fetch(PDO::FETCH_ASSOC)['count'] ?? 0;

        $sql = "SELECT COUNT(*) as count FROM transport_routes WHERE school_id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId]);
        $stats['total_routes'] = $stmt->fetch(PDO::FETCH_ASSOC)['count'] ?? 0;

        $sql = "SELECT COUNT(*) as count FROM transport_vehicles WHERE school_id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId]);
        $stats['total_vehicles'] = $stmt->fetch(PDO::FETCH_ASSOC)['count'] ?? 0;

        $sql = "SELECT COUNT(*) as count FROM transport_assignments WHERE status = 'active' AND route_id IN (SELECT id FROM transport_routes WHERE school_id = ?)";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId]);
        $stats['total_students'] = $stmt->fetch(PDO::FETCH_ASSOC)['count'] ?? 0;

        return ApiResponse::wrap($stats, 'transports');
    }

    public function showRoute($id) { return $this->findRecord('transport_routes',$id); }
    public function showVehicle($id) { return $this->findRecord('transport_vehicles',$id); }
    private function findRecord($table,$id) { $user=AuthMiddleware::authenticate();$q=$this->db->prepare("SELECT * FROM `{$table}` WHERE id=? AND school_id=?");$q->execute([$id,$user['school_id']]);$row=$q->fetch();return $row?ApiResponse::success($row):ApiResponse::error('Record not found',404); }
    public function updateRoute($id,$data) { return $this->editRecord('transport_routes',$id,$data,['route_name','description','pickup_points','distance_km']); }
    public function updateVehicle($id,$data) { return $this->editRecord('transport_vehicles',$id,$data,['vehicle_number','vehicle_type','capacity','route_id','insurance_expiry','fitness_expiry','status']); }
    private function editRecord($table,$id,$data,$allowed) { RBACMiddleware::requirePermission('transport.update');$values=[];$fields=[];foreach($allowed as$key)if(array_key_exists($key,$data)){$fields[]="`{$key}`=?";$values[]=$key==='pickup_points'?json_encode($data[$key]):$data[$key];}if(!$fields)return ApiResponse::error('No editable fields',422);$values[]=$id;$this->db->prepare("UPDATE `{$table}` SET ".implode(',',$fields).' WHERE id=?')->execute($values);return $this->findRecord($table,$id); }
    public function deleteRoute($id) { return $this->deleteRecord('transport_routes',$id); }
    public function deleteVehicle($id) { return $this->deleteRecord('transport_vehicles',$id); }
    private function deleteRecord($table,$id) { RBACMiddleware::requirePermission('transport.delete');try{$this->db->prepare("DELETE FROM `{$table}` WHERE id=?")->execute([$id]);return ApiResponse::success(null,'Record deleted');}catch(PDOException $e){if($e->getCode()==='23000')return ApiResponse::error('Record has linked assignments or vehicles',409);throw $e;} }
    private function generateCode() {
        return substr(bin2hex(random_bytes(7)), 0, 13);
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
