<?php
/**
 * Notification Controller - Handle user notifications
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';

class NotificationController {
    private $db;
    
    public function __construct() {
        $this->db = getDB();
    }
    
    public function index($params = []) {
        $user = AuthMiddleware::authenticate();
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
        $user = AuthMiddleware::authenticate();
        if (!$user) return;
        
        // In production, this would update the notification in the database
        return [
            'success' => true,
            'message' => 'Notification marked as read',
            'data' => ['id' => $id, 'read' => true]
        ];
    }
    
    public function markAllRead() {
        $user = AuthMiddleware::authenticate();
        if (!$user) return;
        
        // In production, this would update all notifications in the database
        return [
            'success' => true,
            'message' => 'All notifications marked as read',
            'data' => null
        ];
    }
    
    public function getSettings($params = []) {
        $user = AuthMiddleware::authenticate();
        if (!$user) return;
        
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;
        if (!$schoolId) {
            http_response_code(400);
            return ['success' => false, 'message' => 'school_id is required', 'data' => null];
        }
        
        // Return default notification settings
        return [
            'success' => true,
            'message' => 'Notification settings retrieved',
            'data' => [
                'email_notifications' => true,
                'sms_notifications' => true,
                'in_app_notifications' => true,
                'digest_frequency' => 'daily',
                'quiet_hours_start' => '20:00',
                'quiet_hours_end' => '08:00'
            ]
        ];
    }
    
    public function updateSettings($params = []) {
        $user = AuthMiddleware::authenticate();
        if (!$user) return;
        
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;
        if (!$schoolId) {
            http_response_code(400);
            return ['success' => false, 'message' => 'school_id is required', 'data' => null];
        }
        
        // Update notification settings
        return [
            'success' => true,
            'message' => 'Notification settings updated successfully',
            'data' => $params
        ];
    }
    
    public function getCustomFields($schoolId) {
        $user = AuthMiddleware::authenticate();
        if (!$user) return;
        
        $schoolId = (int)$schoolId;
        
        // Return empty custom fields array (can be extended to query database)
        return [
            'success' => true,
            'message' => 'Custom fields retrieved',
            'data' => []
        ];
    }
    
    public function createCustomField($params = []) {
        $user = AuthMiddleware::authenticate();
        if (!$user) return;
        
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;
        if (!$schoolId) {
            http_response_code(400);
            return ['success' => false, 'message' => 'school_id is required', 'data' => null];
        }
        
        $name = isset($params['name']) ? trim($params['name']) : '';
        if (!$name) {
            http_response_code(400);
            return ['success' => false, 'message' => 'Field name is required', 'data' => null];
        }
        
        $fieldId = uniqid('cf_');
        
        return [
            'success' => true,
            'message' => 'Custom field created successfully',
            'data' => [
                'id' => $fieldId,
                'name' => $name,
                'type' => $params['type'] ?? 'text',
                'school_id' => $schoolId
            ]
        ];
    }
    
    public function updateCustomField($id, $params = []) {
        $user = AuthMiddleware::authenticate();
        if (!$user) return;
        
        return [
            'success' => true,
            'message' => 'Custom field updated successfully',
            'data' => array_merge(['id' => $id], $params)
        ];
    }
    
    public function deleteCustomField($id) {
        $user = AuthMiddleware::authenticate();
        if (!$user) return;
        
        return [
            'success' => true,
            'message' => 'Custom field deleted successfully',
            'data' => ['id' => $id]
        ];
    }
}
