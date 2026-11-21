<?php
/**
 * Transport Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';

class TransportController {
    private $db;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
    }

    private function event(array $actor,string $entity,$id,string $name,array $payload,string $key):void {
        (new DomainEventService($this->db))->append((int)$actor['school_id'],(int)$actor['user_id'],$entity,(string)$id,$name,$payload,$key);
    }

    private function referenceExists(string $table,$id,$schoolId):bool {
        if(!in_array($table,['transport_routes','transport_vehicles','students'],true))return false;
        $q=$this->db->prepare("SELECT 1 FROM `{$table}` WHERE id=? AND school_id=?");$q->execute([$id,$schoolId]);return(bool)$q->fetchColumn();
    }

    private function validRoute(array $data,bool $create):?array {
        if(($create||array_key_exists('route_name',$data))&&trim((string)($data['route_name']??''))==='')return $this->error('Route name is required',422);
        if(array_key_exists('route_name',$data)&&mb_strlen((string)$data['route_name'])>100)return $this->error('Invalid route name',422);
        if(array_key_exists('description',$data)&&$data['description']!==null&&(!is_string($data['description'])||mb_strlen($data['description'])>10000))return $this->error('Invalid description',422);
        if(array_key_exists('pickup_points',$data)&&!is_array($data['pickup_points']))return $this->error('Pickup points must be a list',422);
        if(array_key_exists('distance_km',$data)&&$data['distance_km']!==null&&$data['distance_km']!==''&&(!is_numeric($data['distance_km'])||(float)$data['distance_km']<0))return $this->error('Invalid distance',422);
        return null;
    }

    private function validVehicle(array $data,bool $create):?array {
        if(($create||array_key_exists('vehicle_number',$data))&&trim((string)($data['vehicle_number']??''))==='')return $this->error('Vehicle number is required',422);
        if(array_key_exists('vehicle_number',$data)&&mb_strlen((string)$data['vehicle_number'])>50)return $this->error('Invalid vehicle number',422);
        if(($create||array_key_exists('capacity',$data))&&filter_var($data['capacity']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]])===false)return $this->error('Capacity must be a positive integer',422);
        if(array_key_exists('vehicle_type',$data)&&!in_array($data['vehicle_type'],['bus','minibus','van'],true))return $this->error('Invalid vehicle type',422);
        if(array_key_exists('status',$data)&&!in_array($data['status'],['active','maintenance','inactive'],true))return $this->error('Invalid vehicle status',422);
        return null;
    }

    // Index method for listing routes (MANDATORY school_id)
    public function index($params = []) {
        $actor=RBACMiddleware::requirePermission('transport.view');
        $schoolId=(int)$actor['school_id'];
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
        $actor=RBACMiddleware::requirePermission('transport.view');$schoolId=(int)$actor['school_id'];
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
        $actor=RBACMiddleware::requirePermission('transport.create');
        if($error=$this->validRoute($data,true))return $error;
        $this->db->beginTransaction();
        try{
        $sql = "INSERT INTO transport_routes (school_id, route_name, description, pickup_points, distance_km, monthly_fee, route_code)
                VALUES (?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $pickupPoints = json_encode($data['pickup_points'] ?? []);
        $stmt->execute([
            $actor['school_id'],
            $data['route_name'],
            $data['description'] ?? null,
            $pickupPoints,
            $data['distance_km'] ?? null,
            $data['monthly_fee'] ?? 0,
            $this->generateCode()
        ]);

        $id=$this->db->lastInsertId();$this->event($actor,'transport_route',$id,'transport.route_created',['route_id'=>(string)$id],"transport-route:{$id}:created");$this->db->commit();
        return ApiResponse::wrap(['id'=>$id],'Route created');
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    public function getVehicles($schoolId) {
        $actor=RBACMiddleware::requirePermission('transport.view');$schoolId=(int)$actor['school_id'];
        $sql = "SELECT v.*, r.route_name
                FROM transport_vehicles v
                LEFT JOIN transport_routes r ON v.route_id = r.id AND r.school_id=v.school_id
                WHERE v.school_id = ? ORDER BY v.vehicle_number";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$schoolId]);
        $vehicles = $stmt->fetchAll(\PDO::FETCH_ASSOC);

        return ApiResponse::wrap($vehicles, 'transport_vehicles');
    }

    public function createVehicle($data) {
        $actor=RBACMiddleware::requirePermission('transport.create');
        if($error=$this->validVehicle($data,true))return $error;
        if(!empty($data['route_id'])&&!$this->referenceExists('transport_routes',$data['route_id'],$actor['school_id']))return $this->error('Route not found',422);

        // NOTE: Driver information should be managed via DriverController
        // Vehicle should only store: vehicle details, route assignment, maintenance dates
        $this->db->beginTransaction();
        try{$sql = "INSERT INTO transport_vehicles (school_id, route_id, vehicle_number, vehicle_type, capacity, insurance_expiry, fitness_expiry, vehicle_code, gps_enabled, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $actor['school_id'],
            empty($data['route_id'])?null:$data['route_id'],
            $data['vehicle_number'],
            $data['vehicle_type'] ?? 'bus',
            $data['capacity'],
            $data['insurance_expiry'] ?? null,
            $data['fitness_expiry'] ?? null,
            $this->generateCode(),
            (int)($data['gps_enabled'] ?? false),
            $data['status'] ?? 'active'
        ]);

        $vehicleId=$this->db->lastInsertId();$this->event($actor,'transport_vehicle',$vehicleId,'transport.vehicle_created',['vehicle_id'=>(string)$vehicleId,'route_id'=>isset($data['route_id'])?(string)$data['route_id']:null],"transport-vehicle:{$vehicleId}:created");$this->db->commit();
        return ApiResponse::wrap(['id'=>$vehicleId],'Vehicle added successfully. Assign driver via DriverController');
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    public function assignStudent($data) {
        $actor=RBACMiddleware::requirePermission('transport.assign');
        $schoolId=(int)$actor['school_id'];
        $routeId=filter_var($data['route_id']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);$studentId=filter_var($data['student_id']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if($routeId===false||$studentId===false)return $this->error('Route and student are required',422);
        $vehicleId=null;if(array_key_exists('vehicle_id',$data)&&$data['vehicle_id']!==null&&$data['vehicle_id']!==''){$vehicleId=filter_var($data['vehicle_id'],FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);if($vehicleId===false)return $this->error('Invalid vehicle',422);}
        
        // Verify route belongs to this school
        $stmt = $this->db->prepare("SELECT id FROM transport_routes WHERE id = ? AND school_id = ?");
        $stmt->execute([$routeId,$schoolId]);
        if (!$stmt->fetch()) {
            return $this->error('Route not found or does not belong to your school', 403);
        }
        
        // Verify student belongs to this school
        $stmt = $this->db->prepare("SELECT id FROM students WHERE id = ? AND school_id = ?");
        $stmt->execute([$studentId,$schoolId]);
        if (!$stmt->fetch()) {
            return $this->error('Student not found or does not belong to your school', 403);
        }
        
        if($vehicleId!==null){$stmt=$this->db->prepare('SELECT 1 FROM transport_vehicles WHERE id=? AND school_id=? AND (route_id IS NULL OR route_id=?)');$stmt->execute([$vehicleId,$schoolId,$routeId]);if(!$stmt->fetchColumn())return $this->error('Vehicle not found for this route',422);}
        $this->db->beginTransaction();
        try{
        $q=$this->db->prepare("SELECT ta.id FROM transport_assignments ta JOIN transport_routes r ON r.id=ta.route_id WHERE ta.student_id=? AND ta.status='active' AND r.school_id=? FOR UPDATE");$q->execute([$studentId,$schoolId]);$active=$q->fetchAll(PDO::FETCH_COLUMN);
        if(count($active)>1){$this->db->rollBack();return $this->error('Duplicate active assignments require review',409);}
        $values=[$routeId,$vehicleId,$data['pickup_point']??null,$data['pickup_time']??null,$data['drop_time']??null,$data['start_date']??date('Y-m-d')];
        if($active){$assignmentId=$active[0];$this->db->prepare("UPDATE transport_assignments SET route_id=?,vehicle_id=?,pickup_point=?,pickup_time=?,drop_time=?,start_date=? WHERE id=?")->execute([...$values,$assignmentId]);}
        else{$this->db->prepare("INSERT INTO transport_assignments(student_id,route_id,vehicle_id,pickup_point,pickup_time,drop_time,start_date) VALUES(?,?,?,?,?,?,?)")->execute([$studentId,...$values]);$assignmentId=$this->db->lastInsertId();}
        $this->event($actor,'transport_assignment',$assignmentId,'transport.student_assigned',['assignment_id'=>(string)$assignmentId,'student_id'=>(string)$studentId,'route_id'=>(string)$routeId],"transport-assignment:{$assignmentId}:".hash('sha256',json_encode([$routeId,$vehicleId,$data['pickup_point']??null],JSON_THROW_ON_ERROR)));
        $this->db->commit();return $this->success(null,'Student assigned to transport');
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    public function getRouteStudents($routeId) {
        $actor=RBACMiddleware::requirePermission('transport.view');
        $sql = "SELECT ta.*, CONCAT(s.first_name, ' ', s.last_name) as student_name, s.student_id as student_code, c.name as class_name
                FROM transport_assignments ta
                INNER JOIN students s ON ta.student_id = s.id
                LEFT JOIN classes c ON s.class_id = c.id
                WHERE ta.route_id = ? AND s.school_id=? AND EXISTS(SELECT 1 FROM transport_routes owned_route WHERE owned_route.id=ta.route_id AND owned_route.school_id=?) AND ta.status = 'active'
                ORDER BY ta.pickup_time, s.last_name";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$routeId,$actor['school_id'],$actor['school_id']]);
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
    private function findRecord($table,$id) { $user=RBACMiddleware::requirePermission('transport.view');if(!in_array($table,['transport_routes','transport_vehicles'],true))return ApiResponse::error('Record not found',404);$q=$this->db->prepare("SELECT * FROM `{$table}` WHERE id=? AND school_id=?");$q->execute([$id,$user['school_id']]);$row=$q->fetch();return $row?ApiResponse::success($row):ApiResponse::error('Record not found',404); }
    public function updateRoute($id,$data) { return $this->editRecord('transport_routes',$id,$data,['route_name','description','pickup_points','distance_km']); }
    public function updateVehicle($id,$data) { return $this->editRecord('transport_vehicles',$id,$data,['vehicle_number','vehicle_type','capacity','route_id','insurance_expiry','fitness_expiry','status']); }
    private function editRecord($table,$id,$data,$allowed) {
        $actor=RBACMiddleware::requirePermission('transport.update');
        if(!in_array($table,['transport_routes','transport_vehicles'],true))return ApiResponse::error('Record not found',404);
        $error=$table==='transport_routes'?$this->validRoute($data,false):$this->validVehicle($data,false);if($error)return $error;
        if($table==='transport_vehicles'&&array_key_exists('route_id',$data)&&$data['route_id']!==null&&$data['route_id']!==''&&!$this->referenceExists('transport_routes',$data['route_id'],$actor['school_id']))return $this->error('Route not found',422);
        $values=[];$fields=[];foreach($allowed as$key)if(array_key_exists($key,$data)){$fields[]="`{$key}`=?";$values[]=$key==='pickup_points'?json_encode($data[$key],JSON_THROW_ON_ERROR):($key==='route_id'&&$data[$key]===''?null:$data[$key]);}
        if(!$fields)return ApiResponse::error('No editable fields',422);
        $this->db->beginTransaction();
        try{$q=$this->db->prepare("SELECT created_at,updated_at FROM `{$table}` WHERE id=? AND school_id=? FOR UPDATE");$q->execute([$id,$actor['school_id']]);$before=$q->fetch(PDO::FETCH_ASSOC);if(!$before){$this->db->rollBack();return $this->error('Record not found',404);}
        $values[]=$id;$values[]=$actor['school_id'];$this->db->prepare("UPDATE `{$table}` SET ".implode(',',$fields).',updated_at=NOW() WHERE id=? AND school_id=?')->execute($values);
        $entity=$table==='transport_routes'?'transport_route':'transport_vehicle';$name=$table==='transport_routes'?'transport.route_updated':'transport.vehicle_updated';$changed=array_values(array_intersect($allowed,array_keys($data)));
        $this->event($actor,$entity,$id,$name,[($table==='transport_routes'?'route_id':'vehicle_id')=>(string)$id,'changed_fields'=>$changed],"{$entity}:{$id}:updated:".hash('sha256',json_encode([$changed,$values,$before['updated_at']??$before['created_at']],JSON_THROW_ON_ERROR)));
        $this->db->commit();return $this->findRecord($table,$id);
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }
    public function deleteRoute($id) { return $this->deleteRecord('transport_routes',$id); }
    public function deleteVehicle($id) { return $this->deleteRecord('transport_vehicles',$id); }
    private function deleteRecord($table,$id) {
        $actor=RBACMiddleware::requirePermission('transport.delete');if(!in_array($table,['transport_routes','transport_vehicles'],true))return ApiResponse::error('Record not found',404);
        $this->db->beginTransaction();
        try{$q=$this->db->prepare("SELECT id FROM `{$table}` WHERE id=? AND school_id=? FOR UPDATE");$q->execute([$id,$actor['school_id']]);if(!$q->fetchColumn()){$this->db->rollBack();return ApiResponse::error('Record not found',404);}
        $this->db->prepare("DELETE FROM `{$table}` WHERE id=? AND school_id=?")->execute([$id,$actor['school_id']]);$entity=$table==='transport_routes'?'transport_route':'transport_vehicle';$name=$table==='transport_routes'?'transport.route_deleted':'transport.vehicle_deleted';$this->event($actor,$entity,$id,$name,[($table==='transport_routes'?'route_id':'vehicle_id')=>(string)$id],"{$entity}:{$id}:deleted");$this->db->commit();return ApiResponse::success(null,'Record deleted');
        }catch(PDOException $e){if($this->db->inTransaction())$this->db->rollBack();if($e->getCode()==='23000')return ApiResponse::error('Record has linked assignments or vehicles',409);throw $e;}catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }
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
