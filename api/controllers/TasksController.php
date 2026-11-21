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

class TasksController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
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

        // Role-based filtering: Students/Teachers can only see assigned tasks or tasks they created
        if ($userRole == ROLE_STUDENT || $userRole == ROLE_TEACHER || $userRole == ROLE_STAFF) {
            $where .= " AND (t.created_by = ? OR t.assignee_id = (SELECT id FROM staff WHERE user_id = ? LIMIT 1))";
            $bindParams[] = $userId;
            $bindParams[] = $userId;
        }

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
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id, $schoolId]);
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
            $data['assignee_id'] ?? null,
            $data['status'] ?? 'pending',
            $data['priority'] ?? 'medium',
            $data['due_date'] ?? null,
            $data['due_time'] ?? null,
            $collaborators,
            $payload['user_id'],
            $taskCode
        ]);

        if (!$result) {
            return $this->error('Failed to create task', 400);
        }

        $taskId = $this->db->lastInsertId();

        return ApiResponse::wrap(['id' => $taskId, 'title' => $data['title']],
            'Task created successfully',
            201
        );
    }

    /**
     * PUT /tasks/{id} - Update task
     * RBAC: tasks.edit
     */
    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('tasks.edit');
        $schoolId = $payload['school_id'];

        // Verify task exists and belongs to this school
        $sql = "SELECT id FROM tasks WHERE id = ? AND school_id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id, $schoolId]);
        
        if (!$stmt->fetch()) {
            return $this->error('Task not found', 404);
        }

        $updates = [];
        $params = [];

        // Build dynamic UPDATE query
        if (isset($data['title'])) {
            $updates[] = "title = ?";
            $params[] = $data['title'];
        }
        if (isset($data['description'])) {
            $updates[] = "description = ?";
            $params[] = $data['description'];
        }
        if (isset($data['status'])) {
            $validStatuses = ['pending', 'in_progress', 'completed', 'overdue'];
            if (!in_array($data['status'], $validStatuses)) {
                return $this->error("Invalid status. Must be one of: " . implode(', ', $validStatuses), 400);
            }
            $updates[] = "status = ?";
            $params[] = $data['status'];
        }
        if (isset($data['priority'])) {
            $validPriorities = ['low', 'medium', 'high'];
            if (!in_array($data['priority'], $validPriorities)) {
                return $this->error("Invalid priority. Must be one of: " . implode(', ', $validPriorities), 400);
            }
            $updates[] = "priority = ?";
            $params[] = $data['priority'];
        }
        if (isset($data['assignee_id'])) {
            $updates[] = "assignee_id = ?";
            $params[] = $data['assignee_id'] ?? null;
        }
        if (isset($data['due_date'])) {
            $updates[] = "due_date = ?";
            $params[] = $data['due_date'] ?? null;
        }
        if (isset($data['due_time'])) {
            $updates[] = "due_time = ?";
            $params[] = $data['due_time'] ?? null;
        }
        if (isset($data['collaborators'])) {
            $updates[] = "collaborators = ?";
            $params[] = json_encode($data['collaborators']);
        }

        if (empty($updates)) {
            return $this->error('No fields to update', 400);
        }

        $updates[] = "updated_at = CURRENT_TIMESTAMP";
        $params[] = $id;
        $params[] = $schoolId;

        $sql = "UPDATE tasks SET " . implode(', ', $updates) . 
               " WHERE id = ? AND school_id = ?";
        
        $stmt = $this->db->prepare($sql);
        $result = $stmt->execute($params);

        if (!$result) {
            return $this->error('Failed to update task', 400);
        }

        return ApiResponse::wrap(['id' => $id], 'Task updated successfully');
    }

    /**
     * DELETE /tasks/{id} - Delete task
     * RBAC: tasks.delete
     */
    public function destroy($id) {
        $payload = RBACMiddleware::requirePermission('tasks.delete');
        $schoolId = $payload['school_id'];

        $sql = "DELETE FROM tasks WHERE id = ? AND school_id = ?";
        $stmt = $this->db->prepare($sql);
        $result = $stmt->execute([$id, $schoolId]);

        if ($stmt->rowCount() === 0) {
            return $this->error('Task not found', 404);
        }

        return $this->success(null, 'Task deleted successfully');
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
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
    }
}
