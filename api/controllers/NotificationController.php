<?php
/**
 * Notification Controller - Handle user notifications
 */

require_once __DIR__ . '/../config/database.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';

class NotificationController {
    private $conn;
    private $auth;
    
    public function __construct() {
        $this->conn = getDBConnection();
        $this->auth = new AuthMiddleware();
    }
    
    public function index($params = []) {
        $user = $this->auth->authenticate();
        if (!$user) return;
        
        $limit = isset($params['limit']) ? (int)$params['limit'] : 20;
        
        // For now, return sample notifications since we may not have a notifications table
        // In production, this would query the notifications table
        $notifications = [
            [
                'id' => 1,
                'title' => 'New Student Enrolled',
                'message' => 'A new student has been enrolled in Grade 1A.',
                'type' => 'info',
                'read' => false,
                'created_at' => date('Y-m-d H:i:s', strtotime('-1 hour'))
            ],
            [
                'id' => 2,
                'title' => 'Fee Payment Received',
                'message' => 'Payment of R5,000 received from John Smith.',
                'type' => 'success',
                'read' => false,
                'created_at' => date('Y-m-d H:i:s', strtotime('-3 hours'))
            ],
            [
                'id' => 3,
                'title' => 'Attendance Alert',
                'message' => 'Attendance below 80% for 5 students in Grade 2B.',
                'type' => 'warning',
                'read' => true,
                'created_at' => date('Y-m-d H:i:s', strtotime('-1 day'))
            ],
            [
                'id' => 4,
                'title' => 'System Update',
                'message' => 'The system will undergo maintenance tonight at 10 PM.',
                'type' => 'info',
                'read' => true,
                'created_at' => date('Y-m-d H:i:s', strtotime('-2 days'))
            ]
        ];
        
        return [
            'success' => true,
            'message' => 'Notifications retrieved',
            'data' => array_slice($notifications, 0, $limit)
        ];
    }
    
    public function markRead($id) {
        $user = $this->auth->authenticate();
        if (!$user) return;
        
        // In production, this would update the notification in the database
        return [
            'success' => true,
            'message' => 'Notification marked as read',
            'data' => ['id' => $id, 'read' => true]
        ];
    }
    
    public function markAllRead() {
        $user = $this->auth->authenticate();
        if (!$user) return;
        
        // In production, this would update all notifications in the database
        return [
            'success' => true,
            'message' => 'All notifications marked as read',
            'data' => null
        ];
    }
}
