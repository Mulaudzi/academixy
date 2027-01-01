<?php

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class SchoolGroupController {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    public function index($params = []) {
        $actor = RBACMiddleware::requireRole([ROLE_MASTER, ROLE_DEVELOPER]);

        $page = max(1, (int)($params['page'] ?? 1));
        $limit = min(MAX_PAGE_SIZE, max(1, (int)($params['limit'] ?? DEFAULT_PAGE_SIZE)));
        $offset = ($page - 1) * $limit;
        $search = trim((string)($params['search'] ?? ''));
        $status = trim((string)($params['status'] ?? ''));
        $where = [];
        $bindings = [];
        $memberScope = '';
        $memberBindings = [];
        if ($actor['role'] === ROLE_MASTER) {
            // Scope both pagination and the displayed count, including mixed groups.
            $memberScope = " AND s.status='active' AND (s.id=? OR EXISTS (
                SELECT 1 FROM user_school_access m WHERE m.school_id=s.id AND m.user_id=?
                AND m.role_in_school IN ('master','owner','admin')
                AND (m.access_expires_at IS NULL OR m.access_expires_at>NOW())))";
            $memberBindings = [(int)$actor['school_id'], (int)$actor['user_id']];
            $where[] = "EXISTS (SELECT 1 FROM schools s WHERE s.school_group_id=sg.id $memberScope)";
            $bindings = $memberBindings;
        }

        if ($search !== '') {
            $where[] = '(sg.name LIKE ? OR sg.group_code LIKE ? OR sg.code LIKE ? OR sg.city LIKE ? OR sg.province LIKE ?)';
            $term = "%{$search}%";
            array_push($bindings, $term, $term, $term, $term, $term);
        }
        if ($status !== '') {
            $where[] = 'sg.status = ?';
            $bindings[] = $status;
        }
        $whereClause = $where ? 'WHERE ' . implode(' AND ', $where) : '';

        $count = $this->db->prepare("SELECT COUNT(*) FROM school_groups sg {$whereClause}");
        $count->execute($bindings);
        $total = (int)$count->fetchColumn();

        $query = $this->db->prepare("
            SELECT sg.id, sg.name, sg.group_code, sg.code, sg.description,
                   sg.subscription_tier, sg.province, sg.city, sg.address, sg.status,
                   COUNT(DISTINCT s.id) AS member_schools
            FROM school_groups sg
            LEFT JOIN schools s ON s.school_group_id = sg.id {$memberScope}
            {$whereClause}
            GROUP BY sg.id
            ORDER BY sg.name ASC
            LIMIT {$limit} OFFSET {$offset}
        ");
        $query->execute([...$memberBindings, ...$bindings]);
        return ApiResponse::paginated($query->fetchAll(PDO::FETCH_ASSOC), $total, $page, $limit, 'school_groups');
    }

    public function store($params) {
        RBACMiddleware::requireRole(['owner']);
        $name = trim((string)($params['name'] ?? ''));
        if ($name === '') return ApiResponse::error('Group name is required', 422);

        $tier = (string)($params['subscription_tier'] ?? 'legacy');
        $status = (string)($params['status'] ?? 'active');
        if (!in_array($tier, ['essential', 'prestige', 'legacy'], true)) return ApiResponse::error('Invalid subscription tier', 422);
        if (!in_array($status, ['active', 'inactive'], true)) return ApiResponse::error('Invalid status', 422);
        $code = substr(bin2hex(random_bytes(7)), 0, 13);
        $statement = $this->db->prepare('
            INSERT INTO school_groups
                (name, group_code, code, description, subscription_tier, province, city, address, status, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())
        ');
        $statement->execute([
            $name, $code, $code, $this->nullable($params['description'] ?? null), $tier,
            $this->nullable($params['province'] ?? null), $this->nullable($params['city'] ?? null),
            $this->nullable($params['address'] ?? null), $status,
        ]);
        return ApiResponse::wrap($this->find((int)$this->db->lastInsertId()), 'School group created', 201);
    }

    public function update($id, $params) {
        RBACMiddleware::requireRole(['owner']);
        $groupId = $this->numericId($id);
        if (!$this->find($groupId)) return ApiResponse::error('School group not found', 404);

        $allowed = ['name', 'description', 'province', 'city', 'address'];
        $updates = [];
        $bindings = [];
        foreach ($allowed as $field) {
            if (!array_key_exists($field, $params)) continue;
            $value = $field === 'name' ? trim((string)$params[$field]) : $this->nullable($params[$field]);
            if ($field === 'name' && $value === '') return ApiResponse::error('Group name is required', 422);
            $updates[] = "{$field} = ?";
            $bindings[] = $value;
        }
        if (array_key_exists('subscription_tier', $params)) {
            if (!in_array($params['subscription_tier'], ['essential', 'prestige', 'legacy'], true)) return ApiResponse::error('Invalid subscription tier', 422);
            $updates[] = 'subscription_tier = ?';
            $bindings[] = $params['subscription_tier'];
        }
        if (array_key_exists('status', $params)) {
            if (!in_array($params['status'], ['active', 'inactive'], true)) return ApiResponse::error('Invalid status', 422);
            $updates[] = 'status = ?';
            $bindings[] = $params['status'];
        }
        if (!$updates) return ApiResponse::error('No fields to update', 422);
        $bindings[] = $groupId;
        $statement = $this->db->prepare('UPDATE school_groups SET ' . implode(', ', $updates) . ' WHERE id = ?');
        $statement->execute($bindings);
        return ApiResponse::wrap($this->find($groupId), 'School group updated');
    }

    public function destroy($id) {
        RBACMiddleware::requireRole([ROLE_DEVELOPER]);
        $groupId = $this->numericId($id);
        if (!$this->find($groupId)) return ApiResponse::error('School group not found', 404);
        $members = $this->db->prepare('SELECT COUNT(*) FROM schools WHERE school_group_id = ?');
        $members->execute([$groupId]);
        if ((int)$members->fetchColumn() > 0) return ApiResponse::error('Remove member schools before deleting this group', 409);
        $statement = $this->db->prepare('DELETE FROM school_groups WHERE id = ?');
        $statement->execute([$groupId]);
        return ApiResponse::success([], 'School group deleted');
    }

    private function find($id) {
        $statement = $this->db->prepare('
            SELECT sg.id, sg.name, sg.group_code, sg.code, sg.description,
                   sg.subscription_tier, sg.province, sg.city, sg.address, sg.status,
                   COUNT(DISTINCT s.id) AS member_schools
            FROM school_groups sg
            LEFT JOIN schools s ON s.school_group_id = sg.id
            WHERE sg.id = ?
            GROUP BY sg.id
        ');
        $statement->execute([$id]);
        return $statement->fetch(PDO::FETCH_ASSOC) ?: null;
    }

    private function numericId($id) {
        if (!ctype_digit((string)$id) || (int)$id < 1) {
            http_response_code(404);
            return 0;
        }
        return (int)$id;
    }

    private function nullable($value) {
        $value = trim((string)($value ?? ''));
        return $value === '' ? null : $value;
    }
}
