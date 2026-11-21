<?php
/**
 * Tasks Controller - PDO version
 * Handles task management for school administrative staff
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';

class TasksController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    private function isLeadership(array $actor):bool { return in_array($actor['role'],[ROLE_ADMIN,ROLE_MASTER,ROLE_DEVELOPER],true); }

    private function accessSql(array $actor,string $alias='t'):array {
        if($this->isLeadership($actor))return['',[]];
        return[" AND ({$alias}.created_by=? OR {$alias}.assignee_id IN (SELECT id FROM staff WHERE user_id=? AND school_id=?) OR EXISTS(SELECT 1 FROM staff collaborator WHERE collaborator.user_id=? AND collaborator.school_id=? AND JSON_CONTAINS(COALESCE({$alias}.collaborators,JSON_ARRAY()),JSON_ARRAY(collaborator.id))))",[$actor['user_id'],$actor['user_id'],$actor['school_id'],$actor['user_id'],$actor['school_id']]];
    }

    private function validStaffIds(array $ids,int $schoolId):bool {
        if(count($ids)>100)return false;$normalized=[];foreach($ids as$id){$value=filter_var($id,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);if($value===false)return false;$normalized[]=$value;}$ids=array_values(array_unique($normalized));if(!$ids)return true;
        $marks=implode(',',array_fill(0,count($ids),'?'));$q=$this->db->prepare("SELECT COUNT(*) FROM staff WHERE id IN ({$marks}) AND school_id=?");$q->execute([...$ids,$schoolId]);return(int)$q->fetchColumn()===count($ids);
    }

    private function validate(array $data,bool $create,int $schoolId):?array {
        if(($create||array_key_exists('title',$data))&&trim((string)($data['title']??''))==='')return $this->error('Title is required',422);
        if(array_key_exists('title',$data)&&mb_strlen((string)$data['title'])>255)return $this->error('Invalid title',422);
        if(array_key_exists('description',$data)&&$data['description']!==null&&(!is_string($data['description'])||mb_strlen($data['description'])>20000))return $this->error('Invalid description',422);
        if(array_key_exists('status',$data)&&!in_array($data['status'],['pending','in_progress','completed','overdue'],true))return $this->error('Invalid status',422);
        if(array_key_exists('priority',$data)&&!in_array($data['priority'],['low','medium','high'],true))return $this->error('Invalid priority',422);
        if(!empty($data['due_date'])){$date=DateTimeImmutable::createFromFormat('!Y-m-d',(string)$data['due_date']);if(!$date||$date->format('Y-m-d')!==$data['due_date'])return $this->error('Invalid due date',422);}
        if(!empty($data['due_time'])&&!preg_match('/^(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/D',(string)$data['due_time']))return $this->error('Invalid due time',422);
        if(!empty($data['assignee_id'])&&!$this->validStaffIds([$data['assignee_id']],$schoolId))return $this->error('Assignee not found',422);
        if(array_key_exists('collaborators',$data)&&(!is_array($data['collaborators'])||!$this->validStaffIds($data['collaborators'],$schoolId)))return $this->error('Invalid collaborators',422);
        return null;
    }

    private function event(array $actor,$id,string $name,array $payload,string $key):void {
        (new DomainEventService($this->db))->append((int)$actor['school_id'],(int)$actor['user_id'],'task',(string)$id,$name,$payload,$key);
    }

    /**
     * GET /tasks - List all tasks for the school
     * RBAC: tasks.view
     */
    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('tasks.view');
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $status = isset($params['status']) ? trim($params['status']) : '';
        $priority = isset($params['priority']) ? trim($params['priority']) : '';
        $assigneeId = isset($params['assignee_id']) ? (int)$params['assignee_id'] : null;

        // MANDATORY: Always enforce school_id from authenticated payload
        $schoolId = $payload['school_id'];
        $userRole = $payload['role'];
        $userId = $payload['user_id'];

        $where = "WHERE t.school_id = ?";
        $bindParams = [$schoolId];

        if ($status) {
            $where .= " AND t.status = ?";
            $bindParams[] = $status;
        }

        if ($priority) {
            $where .= " AND t.priority = ?";
            $bindParams[] = $priority;
        }

        if ($assigneeId) {
            $where .= " AND t.assignee_id = ?";
            $bindParams[] = $assigneeId;
        }

        [$access,$accessValues]=$this->accessSql($payload);$where.=$access;$bindParams=[...$bindParams,...$accessValues];

        // Get total count
        $countSql = "SELECT COUNT(*) as total FROM tasks t {$where}";
        $countStmt = $this->db->prepare($countSql);
        $countStmt->execute($bindParams);
        $total = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];

        // Get paginated data
        $sql = "SELECT 
                t.id, t.title, t.description, t.status, t.priority,
                t.due_date, t.due_time, t.collaborators,
                t.created_at, t.updated_at,
                CONCAT(u.first_name, ' ', u.last_name) as created_by_name,
                CONCAT(st.first_name, ' ', st.last_name) as assignee_name,
                st.id as assignee_id
                FROM tasks t
                LEFT JOIN users u ON t.created_by = u.id
                LEFT JOIN staff st ON t.assignee_id = st.id
                {$where}
                ORDER BY 
                    CASE 
                        WHEN t.status = 'overdue' THEN 1
                        WHEN t.priority = 'high' THEN 2
                        WHEN t.due_date IS NOT NULL THEN 3
                        ELSE 4
                    END,
                    t.due_date ASC,
                    t.created_at DESC
                LIMIT {$limit} OFFSET {$offset}";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $tasks = $stmt->fetchAll(PDO::FETCH_ASSOC);

        // Parse JSON collaborators field
        foreach ($tasks as &$task) {
            $task['collaborators'] = !empty($task['collaborators']) 
                ? json_decode($task['collaborators'], true) 
                : [];
        }

        return ApiResponse::wrap(['tasks' => $tasks,
            'pagination' => [
                'total' => $total,
                'page' => $page,
                'limit' => $limit,
                'pages' => ceil($total / $limit)
            ]
        ], 'Tasks retrieved successfully');
    }

    /**
     * GET /tasks/{id} - Get single task details
     * RBAC: tasks.view
     */
    public function assignees() { $user=RBACMiddleware::requirePermission('tasks.view');$q=$this->db->prepare("SELECT id,first_name,last_name FROM staff WHERE school_id=? AND status='active' ORDER BY first_name");$q->execute([$user['school_id']]);return ApiResponse::success($q->fetchAll()); }
    public function show($id) {
        $payload = RBACMiddleware::requirePermission('tasks.view');
        $schoolId = $payload['school_id'];

        $sql = "SELECT 
                t.id, t.title, t.description, t.status, t.priority,
                t.due_date, t.due_time, t.collaborators,
                t.created_at, t.updated_at,
                CONCAT(u.first_name, ' ', u.last_name) as created_by_name,
                u.id as created_by,
                CONCAT(st.first_name, ' ', st.last_name) as assignee_name,
                st.id as assignee_id
                FROM tasks t
                LEFT JOIN users u ON t.created_by = u.id
                LEFT JOIN staff st ON t.assignee_id = st.id
                WHERE t.id = ? AND t.school_id = ?";
        [$access,$accessValues]=$this->accessSql($payload);$sql.=$access;
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id,$schoolId,...$accessValues]);
        $task = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$task) {
            return $this->error('Task not found', 404);
        }

        // Parse collaborators
        $task['collaborators'] = !empty($task['collaborators']) 
            ? json_decode($task['collaborators'], true) 
            : [];

        return ApiResponse::wrap($task, 'tasks');
    }

    /**
     * POST /tasks - Create new task
     * RBAC: tasks.create
     */
    public function store($data) {
        $payload = RBACMiddleware::requirePermission('tasks.create');
        if($error=$this->validate($data,true,(int)$payload['school_id']))return $error;
        
        $required = ['title'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        // Validate status and priority
        $validStatuses = ['pending', 'in_progress', 'completed', 'overdue'];
        $validPriorities = ['low', 'medium', 'high'];

        if (isset($data['status']) && !in_array($data['status'], $validStatuses)) {
            return $this->error("Invalid status. Must be one of: " . implode(', ', $validStatuses), 400);
        }

        if (isset($data['priority']) && !in_array($data['priority'], $validPriorities)) {
            return $this->error("Invalid priority. Must be one of: " . implode(', ', $validPriorities), 400);
        }

        $this->db->beginTransaction();
        try{
        // Use school_id from authenticated payload
        $sql = "INSERT INTO tasks (school_id, title, description, assignee_id, status, 
                priority, due_date, due_time, collaborators, created_by, task_code)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $collaborators = isset($data['collaborators']) ? json_encode($data['collaborators']) : null;
        $taskCode = $this->generateCode();
        
        $result = $stmt->execute([
            $payload['school_id'],
            $data['title'],
            $data['description'] ?? null,
            empty($data['assignee_id'])?null:$data['assignee_id'],
            $data['status'] ?? 'pending',
            $data['priority'] ?? 'medium',
            $data['due_date'] ?? null,
            $data['due_time'] ?? null,
            $collaborators,
            $payload['user_id'],
            $taskCode
        ]);

        $taskId = $this->db->lastInsertId();
        $this->event($payload,$taskId,'task.created',['task_id'=>(string)$taskId,'assignee_id'=>isset($data['assignee_id'])?(string)$data['assignee_id']:null,'status'=>(string)($data['status']??'pending')],"task:{$taskId}:created");
        $this->db->commit();

        return ApiResponse::wrap(['id' => $taskId, 'title' => $data['title']],
            'Task created successfully',
            201
        );
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    /**
     * PUT /tasks/{id} - Update task
     * RBAC: tasks.edit
     */
    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('tasks.edit');
        $schoolId = $payload['school_id'];
        if($error=$this->validate($data,false,(int)$schoolId))return $error;

        $this->db->beginTransaction();
        try{
        $sql = "SELECT * FROM tasks WHERE id = ? AND school_id = ?";
        [$access,$accessValues]=$this->accessSql($payload);$sql.=$access.' FOR UPDATE';
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id,$schoolId,...$accessValues]);$before=$stmt->fetch(PDO::FETCH_ASSOC);
        if(!$before){$this->db->rollBack();return $this->error('Task not found',404);}

        $updates = [];
        $params = [];

        // Build dynamic UPDATE query
        if (array_key_exists('title',$data)) {
            $updates[] = "title = ?";
            $params[] = $data['title'];
        }
        if (array_key_exists('description',$data)) {
            $updates[] = "description = ?";
            $params[] = $data['description'];
        }
        if (array_key_exists('status',$data)) {
            $updates[] = "status = ?";
            $params[] = $data['status'];
        }
        if (array_key_exists('priority',$data)) {
            $updates[] = "priority = ?";
            $params[] = $data['priority'];
        }
        if (array_key_exists('assignee_id',$data)) {
            $updates[] = "assignee_id = ?";
            $params[] = empty($data['assignee_id'])?null:$data['assignee_id'];
        }
        if (array_key_exists('due_date',$data)) {
            $updates[] = "due_date = ?";
            $params[] = $data['due_date'] ?? null;
        }
        if (array_key_exists('due_time',$data)) {
            $updates[] = "due_time = ?";
            $params[] = $data['due_time'] ?? null;
        }
        if (array_key_exists('collaborators',$data)) {
            $updates[] = "collaborators = ?";
            $params[] = json_encode($data['collaborators']);
        }

        if (empty($updates)) {
            $this->db->rollBack();return $this->error('No fields to update', 400);
        }

        $updates[] = "updated_at = CURRENT_TIMESTAMP";
        $params[] = $id;
        $params[] = $schoolId;

        $sql = "UPDATE tasks SET " . implode(', ', $updates) . 
               " WHERE id = ? AND school_id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute($params);$changed=array_values(array_intersect(['title','description','status','priority','assignee_id','due_date','due_time','collaborators'],array_keys($data)));$name=($before['status']!=='completed'&&($data['status']??null)==='completed')?'task.completed':'task.updated';
        $this->event($payload,$id,$name,['task_id'=>(string)$id,'changed_fields'=>$changed,'status'=>(string)($data['status']??$before['status'])],"task:{$id}:{$name}:".hash('sha256',json_encode([$changed,array_intersect_key($data,array_flip($changed)),$before['updated_at']??$before['created_at']],JSON_THROW_ON_ERROR)));
        $this->db->commit();return ApiResponse::wrap(['id'=>$id],'Task updated successfully');
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    /**
     * DELETE /tasks/{id} - Delete task
     * RBAC: tasks.delete
     */
    public function destroy($id) {
        $payload = RBACMiddleware::requirePermission('tasks.delete');
        $schoolId = $payload['school_id'];
        $this->db->beginTransaction();
        try{$q=$this->db->prepare('SELECT id FROM tasks WHERE id=? AND school_id=? FOR UPDATE');$q->execute([$id,$schoolId]);if(!$q->fetchColumn()){$this->db->rollBack();return $this->error('Task not found',404);}
        $this->db->prepare('DELETE FROM tasks WHERE id=? AND school_id=?')->execute([$id,$schoolId]);$this->event($payload,$id,'task.deleted',['task_id'=>(string)$id],"task:{$id}:deleted");$this->db->commit();return $this->success(null,'Task deleted successfully');
        }catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    // ==================== HELPER METHODS ====================

    private function success($data = null, $message = 'Success', $status = 200) {
        http_response_code($status);
        return [
            'success' => true,
            'message' => $message,
            'data' => $data
        ];
    }

    private function error($message, $status = 400) {
        http_response_code($status);
        return [
            'success' => false,
            'message' => $message,
            'data' => null
        ];
    }

    private function generateCode() {
        return substr(bin2hex(random_bytes(7)),0,13);
    }
}
