<?php

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/WorkspaceReportsController.php';

class SubscriptionController {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    public function index($params = []) {
        $actor = RBACMiddleware::requireRole([ROLE_MASTER, ROLE_DEVELOPER]);
        if (array_key_exists('school_role_test',$actor) || isset($actor['impersonated_by']) || isset($actor['impersonation'])) {
            return ApiResponse::error('Open subscriptions with your own school role.',403);
        }
        $schools = array_column((new WorkspaceReportsController())->schools($this->db,(int)$actor['user_id'],'plans'),'id');
        if (!$schools) return ApiResponse::error('No accessible school subscriptions.',403);

        $page = max(1, (int)($params['page'] ?? 1));
        $limit = min(MAX_PAGE_SIZE, max(1, (int)($params['limit'] ?? DEFAULT_PAGE_SIZE)));
        $offset = ($page - 1) * $limit;
        $search = trim((string)($params['search'] ?? ''));
        $placeholders = implode(',',array_fill(0,count($schools),'?'));
        $where = ["sb.status IN ('trial', 'active')", "s.id IN ({$placeholders})"];
        $bindings = $schools;

        if ($search !== '') {
            $where[] = '(s.name LIKE ? OR s.school_code LIKE ? OR sb.tier LIKE ? OR sb.status LIKE ? OR sb.billing_email LIKE ?)';
            $term = "%{$search}%";
            array_push($bindings,$term,$term,$term,$term,$term);
        }
        $whereClause = 'WHERE ' . implode(' AND ', $where);

        $count = $this->db->prepare("SELECT COUNT(*) FROM subscriptions sb JOIN schools s ON s.id = sb.school_id {$whereClause}");
        $count->execute($bindings);
        $total = (int)$count->fetchColumn();

        $query = $this->db->prepare("
            SELECT sb.id, s.name AS school_name, s.school_code, sb.tier, sb.status,
                   sb.trial_ends_at, sb.subscription_starts_at, sb.billing_email, sb.created_at
            FROM subscriptions sb
            JOIN schools s ON s.id = sb.school_id
            {$whereClause}
            ORDER BY FIELD(sb.status, 'active', 'trial'), s.name ASC
            LIMIT {$limit} OFFSET {$offset}
        ");
        $query->execute($bindings);
        return ApiResponse::paginated($query->fetchAll(PDO::FETCH_ASSOC), $total, $page, $limit, 'subscriptions');
    }
}
