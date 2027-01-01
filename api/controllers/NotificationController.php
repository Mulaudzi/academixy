<?php
require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../middleware/AuthMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';

class NotificationController {
    private PDO $db;
    public function __construct(){ $this->db=getDB(); }
    public function getSettings(array $params = []): array {
        $user = AuthMiddleware::authenticate();
        if (isset($params['school_id']) && (int)$params['school_id'] !== (int)$user['school_id']) {
            return ApiResponse::error('Select your active school.',403);
        }
        return ApiResponse::success([
            'email_notifications'=>false, 'sms_notifications'=>false,
            'in_app_notifications'=>true, 'digest_frequency'=>'daily',
            'quiet_hours_start'=>'20:00', 'quiet_hours_end'=>'08:00',
        ],'Current notification defaults');
    }

    public function updateSettings(array $params = []): array {
        // The hosted implementation echoes preferences without persisting them.
        // Do not report delivery enabled or imply that a channel was activated.
        $defaults = $this->getSettings($params);
        if (!$defaults['success']) return $defaults;
        return ApiResponse::success(array_replace($defaults['data'],
            array_intersect_key($params,array_flip(['in_app_notifications','digest_frequency','quiet_hours_start','quiet_hours_end']))),
            'Preferences preview only. Delivery settings have not changed.');
    }

    public function sync(array $params): array {
        require_once __DIR__.'/../services/TimetableDigest.php';
        TimetableDigest::sync($this->db,AuthMiddleware::authenticate());
        return $this->index($params);
    }
    public function index(array $params=[]): array {
        $actor=AuthMiddleware::authenticate();$limit=max(1,min((int)($params['limit']??20),100));
        $offset=(max(1,min(1000000,(int)($params['history_page']??1)))-1)*$limit;
        $stmt=$this->db->prepare("SELECT id,title,message,type,read_at IS NOT NULL AS `read`,created_at FROM notifications WHERE user_id=? AND school_id=? ORDER BY created_at DESC,id DESC LIMIT $limit OFFSET $offset");
        $stmt->execute([$actor['user_id'],$actor['school_id']]);$rows=$stmt->fetchAll(PDO::FETCH_ASSOC);foreach($rows as &$row)$row['read']=(bool)$row['read'];
        return ApiResponse::success($rows,'Notifications retrieved');
    }
    public function markRead($id): array {
        $actor=AuthMiddleware::authenticate();if(!ctype_digit((string)$id))return ApiResponse::error('Access denied',403);
        $stmt=$this->db->prepare('UPDATE notifications SET read_at=COALESCE(read_at,NOW()) WHERE id=? AND user_id=? AND school_id=?');$stmt->execute([$id,$actor['user_id'],$actor['school_id']]);
        return $stmt->rowCount()?ApiResponse::success(['id'=>(int)$id,'read'=>true],'Notification marked as read'):ApiResponse::error('Access denied',403);
    }
    public function markAllRead(): array {
        $actor=AuthMiddleware::authenticate();$stmt=$this->db->prepare('UPDATE notifications SET read_at=NOW() WHERE user_id=? AND school_id=? AND read_at IS NULL');$stmt->execute([$actor['user_id'],$actor['school_id']]);
        return ApiResponse::success(['updated'=>$stmt->rowCount()],'All notifications marked as read');
    }
    public function destroy($id): array {
        $actor=AuthMiddleware::authenticate();if(!ctype_digit((string)$id))return ApiResponse::error('Access denied',403);
        $stmt=$this->db->prepare('DELETE FROM notifications WHERE id=? AND user_id=? AND school_id=?');$stmt->execute([$id,$actor['user_id'],$actor['school_id']]);
        return $stmt->rowCount()?ApiResponse::success(null,'Notification deleted'):ApiResponse::error('Access denied',403);
    }
    public function clearAll(): array {
        $actor=AuthMiddleware::authenticate();$stmt=$this->db->prepare('DELETE FROM notifications WHERE user_id=? AND school_id=?');$stmt->execute([$actor['user_id'],$actor['school_id']]);
        return ApiResponse::success(['deleted'=>$stmt->rowCount()],'Notifications cleared');
    }
}
