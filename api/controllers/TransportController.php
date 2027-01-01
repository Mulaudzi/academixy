<?php
/**
 * Transport Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';
require_once __DIR__ . '/../services/CampusReadScope.php';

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
        $time=$data['planned_departure']??'';
        if($time!==''&&(!is_string($time)||!preg_match('/^(?:[01][0-9]|2[0-3]):[0-5][0-9](?::00)?$/D',$time)))return $this->error('Choose a departure time in hours and minutes',422);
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
        [$visibility, $bindings] = $this->routeScope($actor);
        $columns = CampusReadScope::isFamily($actor) ? 'r.id,r.route_code,r.route_name,r.status' : "r.*,
            (SELECT COUNT(*) FROM transport_assignments ta WHERE ta.route_id=r.id AND ta.status='active') AS student_count,
            (SELECT COUNT(*) FROM transport_vehicles v WHERE v.route_id=r.id AND v.school_id=r.school_id AND v.status='active') AS vehicle_count";
        $bindParams = [$schoolId, ...$bindings];
        $sql = "SELECT $columns FROM transport_routes r
            WHERE r.school_id=? AND $visibility ORDER BY r.route_name";
        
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
        $sql = "INSERT INTO transport_routes (school_id, route_name, description, pickup_points, distance_km, monthly_fee, route_code, planned_departure)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $pickupPoints = json_encode($data['pickup_points'] ?? []);
        $stmt->execute([
            $actor['school_id'],
            $data['route_name'],
            $data['description'] ?? null,
            $pickupPoints,
            $data['distance_km'] ?? null,
            $data['monthly_fee'] ?? 0,
            $this->generateCode(), ($data['planned_departure']??'') ?: null
        ]);

        $id=$this->db->lastInsertId();$this->event($actor,'transport_route',$id,'transport.route_created',['route_id'=>(string)$id],"transport-route:{$id}:created");$this->db->commit();
        return ApiResponse::wrap(['id'=>$id],'Route created');
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    public function getVehicles($schoolId) {
        $actor = RBACMiddleware::requirePermission('transport.view');
        if (CampusReadScope::isFamily($actor)) return ApiResponse::error('Vehicle desk access is required.', 403);
        [$scope,$bindings] = $this->vehicleScope($actor);
        $sql = "SELECT v.*, r.route_name FROM transport_vehicles v
            LEFT JOIN transport_routes r ON v.route_id=r.id AND r.school_id=v.school_id
            WHERE v.school_id=? AND $scope ORDER BY v.vehicle_number";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([(int)$actor['school_id'], ...$bindings]);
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
        
        if (in_array($payload['role'], ['student','parent','driver'], true)
            || (int)$payload['school_id'] !== (int)$schoolId) {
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

    public function showRoute($id) {
        $actor = RBACMiddleware::requirePermission('transport.view');
        [$scope, $bindings] = $this->routeScope($actor);
        $columns = CampusReadScope::isFamily($actor) ? 'r.id,r.route_code,r.route_name,r.status' : 'r.*';
        $query = $this->db->prepare("SELECT $columns FROM transport_routes r WHERE r.id=? AND r.school_id=? AND $scope");
        $query->execute([$id,$actor['school_id'], ...$bindings]);
        $row = $query->fetch();
        return $row ? ApiResponse::success($row) : ApiResponse::error('Access denied',403);
    }

    public function showVehicle($id) {
        $actor = RBACMiddleware::requirePermission('transport.view');
        if (CampusReadScope::isFamily($actor)) return ApiResponse::error('Vehicle desk access is required.',403);
        [$scope,$bindings] = $this->vehicleScope($actor);
        $query = $this->db->prepare("SELECT v.* FROM transport_vehicles v WHERE v.id=? AND v.school_id=? AND $scope");
        $query->execute([$id,$actor['school_id'], ...$bindings]);
        $row = $query->fetch();
        return $row ? ApiResponse::success($row) : ApiResponse::error('Access denied',403);
    }

    private function tripRows(string $sql, array $values): array {
        $stmt = $this->db->prepare($sql);
        $stmt->execute($values);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function today(array $actor, bool $lock=false): ?array {
        if ($actor['role'] !== 'driver') return null;
        $date = (new DateTimeImmutable('now',new DateTimeZone('Africa/Johannesburg')))->format('Y-m-d');
        $rows = $this->tripRows("SELECT d.id driver_id,v.id vehicle_id,r.id route_id,r.route_name,
            v.vehicle_number,r.planned_departure,r.pickup_points FROM drivers d
            JOIN transport_vehicles v ON v.id=d.vehicle_id AND v.school_id=d.school_id AND v.status='active'
            JOIN transport_routes r ON r.id=v.route_id AND r.school_id=d.school_id AND r.status='active'
            WHERE d.school_id=? AND d.user_id=? AND d.employment_status='active'".($lock?' FOR UPDATE':''),
            [$actor['school_id'],$actor['user_id']]);
        if (count($rows)!==1) return null;
        $route=$rows[0];
        $trip=$this->tripRows("SELECT id,stops_json FROM driver_boarding_runs WHERE school_id=? AND driver_id=?
            AND vehicle_id=? AND route_id=? AND trip_date=? AND active_flag=1".($lock?' FOR UPDATE':''),
            [$actor['school_id'],$route['driver_id'],$route['vehicle_id'],$route['route_id'],$date])[0]??null;
        $stops=[];
        foreach ((array)json_decode($trip['stops_json']??$route['pickup_points']??'[]',true) as $point) {
            $label=is_array($point)?($point['name']??null):$point;
            if (is_string($label) && trim($label)!=='') $stops[]=trim($label);
        }
        $roster=$this->tripRows("SELECT DISTINCT s.id,s.first_name,s.last_name,ta.pickup_point,b.stop_index
            FROM transport_assignments ta JOIN students s ON s.id=ta.student_id AND s.school_id=? AND s.status='active'
            LEFT JOIN driver_boardings b ON b.trip_id=? AND b.student_id=s.id
            WHERE ta.route_id=? AND ta.vehicle_id=? AND ta.status='active'
            AND (ta.start_date IS NULL OR ta.start_date<=?) AND (ta.end_date IS NULL OR ta.end_date>=?)
            ORDER BY s.last_name,s.first_name,s.id".($lock?' FOR UPDATE':''),
            [$actor['school_id'],$trip['id']??0,$route['route_id'],$route['vehicle_id'],$date,$date]);
        foreach ($roster as &$row) {
            $point=trim($row['pickup_point']??'');
            $matches=array_keys($stops,$point,true);
            $row['stop']=count($matches)===1?$matches[0]:($point==='' && count($stops)===1?0:-1);
            unset($row['pickup_point']);
        }
        unset($route['pickup_points']);
        $route['writable']=($actor['school_access_level']??'view')!=='view'
            && (!isset($actor['school_role_test']) || SchoolRoleTest::workspaceMode($actor));
        return $route+['date'=>$date,'trip'=>$trip['id']??null,'stops'=>$stops,'roster'=>$roster];
    }

    public function changeTrip(array $data): array {
        $actor=RBACMiddleware::requirePermission('transport.view');
        if ($actor['role']!=='driver' || (AuthMiddleware::actorSchoolAuthority($actor)['access_level']??'view')==='view')
            return ApiResponse::error('Driver write access is required.',403);
        $this->db->beginTransaction();
        try {
            $route=$this->today($actor,true);
            if (!$route || !$route['stops'] || ($data['date']??null)!==$route['date']
                || ($data['route_id']??null)!==(int)$route['route_id'] || ($data['vehicle_id']??null)!==(int)$route['vehicle_id']
                || ($data['trip']??null)!==$route['trip']) return ApiResponse::error('Route changed. Reload your route.',409);
            $id=$route['trip'];
            $action=$data['action']??'';
            if ($action==='start' && !$id) {
                $this->db->prepare("INSERT INTO driver_boarding_runs (school_id,driver_id,vehicle_id,route_id,trip_date,stops_json,started_at,planned_departure)
                    VALUES (?,?,?,?,?,?,UTC_TIMESTAMP(),?)")->execute([$actor['school_id'],$route['driver_id'],$route['vehicle_id'],
                    $route['route_id'],$route['date'],json_encode($route['stops'],JSON_THROW_ON_ERROR),$route['planned_departure']]);
                $id=(int)$this->db->lastInsertId();
            } elseif ($action==='finish' && $id) {
                $this->db->prepare('UPDATE driver_boarding_runs SET active_flag=NULL,ended_at=UTC_TIMESTAMP() WHERE id=?')->execute([$id]);
            } elseif ($action==='board' && $id) {
                $stop=$data['stop']??null;
                $matches=array_values(array_filter($route['roster'],fn($row)=>(int)$row['id']===($data['student_id']??null)));
                if (!is_int($stop) || !isset($route['stops'][$stop]) || count($matches)!==1
                    || $matches[0]['stop']!==$stop) return ApiResponse::error('Passenger unavailable at this stop.',422);
                if ($matches[0]['stop_index']!==null) return ApiResponse::error('Passenger already boarded.',409);
                $this->db->prepare('INSERT INTO driver_boardings VALUES (?,?,?,UTC_TIMESTAMP())')->execute([$id,$matches[0]['id'],$stop]);
            } else return ApiResponse::error('This trip action is unavailable.',409);
            $this->db->commit();
            return ApiResponse::success(['trip'=>$id]);
        } catch (PDOException $e) {
            if (($e->errorInfo[1]??0)===1062) return ApiResponse::error('An active trip already exists.',409);
            throw $e;
        } finally {
            if ($this->db->inTransaction()) $this->db->rollBack();
        }
    }

    public function passengers(): array {
        $actor = RBACMiddleware::requirePermission('transport.view');
        if ($actor['role'] !== 'driver') return ApiResponse::error('Driver access is required.',403);
        $query = $this->db->prepare("SELECT DISTINCT s.id,s.first_name,s.last_name,r.route_name
            FROM drivers d
            JOIN transport_vehicles v ON v.id=d.vehicle_id AND v.school_id=d.school_id AND v.status='active'
            JOIN transport_routes r ON r.id=v.route_id AND r.school_id=d.school_id AND r.status='active'
            JOIN transport_assignments ta ON ta.route_id=r.id AND ta.vehicle_id=v.id AND ta.status='active'
            JOIN students s ON s.id=ta.student_id AND s.school_id=d.school_id AND s.status='active'
            WHERE d.school_id=? AND d.user_id=? AND d.employment_status='active'
            AND (ta.start_date IS NULL OR ta.start_date<=CURRENT_DATE)
            AND (ta.end_date IS NULL OR ta.end_date>=CURRENT_DATE)
            ORDER BY s.last_name,s.first_name,s.id");
        $query->execute([$actor['school_id'],$actor['user_id']]);
        return ApiResponse::success($query->fetchAll(PDO::FETCH_ASSOC));
    }

    private function routeScope(array $actor): array {
        if (CampusReadScope::isFamily($actor)) {
            return CampusReadScope::learner($actor, "EXISTS (SELECT 1 FROM transport_assignments leg
                WHERE leg.student_id=scope_student.id AND leg.route_id=r.id AND leg.status='active'
                AND (leg.start_date IS NULL OR leg.start_date<=CURRENT_DATE)
                AND (leg.end_date IS NULL OR leg.end_date>=CURRENT_DATE))");
        }
        if ($actor['role'] === 'driver') {
            return ["EXISTS (SELECT 1 FROM drivers d JOIN transport_vehicles v ON v.id=d.vehicle_id
                AND v.school_id=d.school_id WHERE v.route_id=r.id AND d.school_id=r.school_id
                AND d.user_id=? AND d.employment_status='active')", [(int)$actor['user_id']]];
        }
        return ['1=1',[]];
    }

    private function vehicleScope(array $actor): array {
        if ($actor['role'] !== 'driver') return ['1=1',[]];
        return ["EXISTS (SELECT 1 FROM drivers d WHERE d.vehicle_id=v.id AND d.school_id=v.school_id
            AND d.user_id=? AND d.employment_status='active')", [(int)$actor['user_id']]];
    }
    public function updateRoute($id,$data) { return $this->editRecord('transport_routes',$id,$data,['route_name','description','pickup_points','distance_km','planned_departure']); }
    public function updateVehicle($id,$data) { return $this->editRecord('transport_vehicles',$id,$data,['vehicle_number','vehicle_type','capacity','route_id','insurance_expiry','fitness_expiry','status']); }
    private function editRecord($table,$id,$data,$allowed) {
        $actor=RBACMiddleware::requirePermission('transport.update');
        if(!in_array($table,['transport_routes','transport_vehicles'],true))return ApiResponse::error('Record not found',404);
        $error=$table==='transport_routes'?$this->validRoute($data,false):$this->validVehicle($data,false);if($error)return $error;
        if($table==='transport_vehicles'&&array_key_exists('route_id',$data)&&$data['route_id']!==null&&$data['route_id']!==''&&!$this->referenceExists('transport_routes',$data['route_id'],$actor['school_id']))return $this->error('Route not found',422);
        if(($data['planned_departure']??null)==='')$data['planned_departure']=null;
        $values=[];$fields=[];foreach($allowed as$key)if(array_key_exists($key,$data)){$fields[]="`{$key}`=?";$values[]=$key==='pickup_points'?json_encode($data[$key],JSON_THROW_ON_ERROR):($key==='route_id'&&$data[$key]===''?null:$data[$key]);}
        if(!$fields)return ApiResponse::error('No editable fields',422);
        $this->db->beginTransaction();
        try{$q=$this->db->prepare("SELECT created_at,updated_at FROM `{$table}` WHERE id=? AND school_id=? FOR UPDATE");$q->execute([$id,$actor['school_id']]);$before=$q->fetch(PDO::FETCH_ASSOC);if(!$before){$this->db->rollBack();return $this->error('Record not found',404);}
        $values[]=$id;$values[]=$actor['school_id'];$this->db->prepare("UPDATE `{$table}` SET ".implode(',',$fields).',updated_at=NOW() WHERE id=? AND school_id=?')->execute($values);
        $entity=$table==='transport_routes'?'transport_route':'transport_vehicle';$name=$table==='transport_routes'?'transport.route_updated':'transport.vehicle_updated';$changed=array_values(array_intersect($allowed,array_keys($data)));
        $this->event($actor,$entity,$id,$name,[($table==='transport_routes'?'route_id':'vehicle_id')=>(string)$id,'changed_fields'=>$changed],"{$entity}:{$id}:updated:".hash('sha256',json_encode([$changed,$values,$before['updated_at']??$before['created_at']],JSON_THROW_ON_ERROR)));
        $this->db->commit();return ApiResponse::success(['id'=>(int)$id], 'Record updated');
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
