<?php
require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../middleware/AuthMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';

class NotificationController {
    private PDO $db;
    public function __construct(){ $this->db=getDB(); }
    public function index(array $params=[]): array {
        $actor=AuthMiddleware::authenticate();$limit=max(1,min((int)($params['limit']??20),100));
        $stmt=$this->db->prepare("SELECT id,title,message,type,read_at IS NOT NULL AS `read`,created_at FROM notifications WHERE user_id=? AND school_id=? ORDER BY created_at DESC,id DESC LIMIT $limit");
        $stmt->execute([$actor['user_id'],$actor['school_id']]);$rows=$stmt->fetchAll(PDO::FETCH_ASSOC);foreach($rows as &$row)$row['read']=(bool)$row['read'];
        return ApiResponse::success($rows,'Notifications retrieved');
    }
    public function markRead($id): array {
        $actor=AuthMiddleware::authenticate();if(!ctype_digit((string)$id))return ApiResponse::error('Notification not found',404);
        $stmt=$this->db->prepare('UPDATE notifications SET read_at=COALESCE(read_at,NOW()) WHERE id=? AND user_id=? AND school_id=?');$stmt->execute([$id,$actor['user_id'],$actor['school_id']]);
        return $stmt->rowCount()?ApiResponse::success(['id'=>(int)$id,'read'=>true],'Notification marked as read'):ApiResponse::error('Notification not found',404);
    }
    public function markAllRead(): array {
        $actor=AuthMiddleware::authenticate();$stmt=$this->db->prepare('UPDATE notifications SET read_at=NOW() WHERE user_id=? AND school_id=? AND read_at IS NULL');$stmt->execute([$actor['user_id'],$actor['school_id']]);
        return ApiResponse::success(['updated'=>$stmt->rowCount()],'All notifications marked as read');
    }
    public function destroy($id): array {
        $actor=AuthMiddleware::authenticate();if(!ctype_digit((string)$id))return ApiResponse::error('Notification not found',404);
        $stmt=$this->db->prepare('DELETE FROM notifications WHERE id=? AND user_id=? AND school_id=?');$stmt->execute([$id,$actor['user_id'],$actor['school_id']]);
        return $stmt->rowCount()?ApiResponse::success(null,'Notification deleted'):ApiResponse::error('Notification not found',404);
    }
    public function clearAll(): array {
        $actor=AuthMiddleware::authenticate();$stmt=$this->db->prepare('DELETE FROM notifications WHERE user_id=? AND school_id=?');$stmt->execute([$actor['user_id'],$actor['school_id']]);
        return ApiResponse::success(['deleted'=>$stmt->rowCount()],'Notifications cleared');
    }
}
