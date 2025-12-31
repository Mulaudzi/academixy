<?php
/**
 * Chat Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';

class ChatController {
    private $db;
    private $auth;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    public function getThreads() {
        $user = $this->auth->authenticate();
        
        $sql = "SELECT ct.*, 
                (SELECT COUNT(*) FROM chat_messages cm WHERE cm.thread_id = ct.id AND cm.created_at > IFNULL(cp.last_read_at, '1970-01-01')) as unread_count,
                (SELECT cm.message FROM chat_messages cm WHERE cm.thread_id = ct.id ORDER BY cm.created_at DESC LIMIT 1) as last_message,
                (SELECT cm.created_at FROM chat_messages cm WHERE cm.thread_id = ct.id ORDER BY cm.created_at DESC LIMIT 1) as last_message_at
                FROM chat_threads ct
                INNER JOIN chat_participants cp ON ct.id = cp.thread_id
                WHERE cp.user_id = ? AND ct.is_active = TRUE
                ORDER BY last_message_at DESC";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $user['user_id']);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $threads = [];
        while ($row = $result->fetch_assoc()) {
            // Get participants
            $pStmt = $this->db->prepare("SELECT u.id, u.first_name, u.last_name, u.avatar FROM users u INNER JOIN chat_participants cp ON u.id = cp.user_id WHERE cp.thread_id = ?");
            $pStmt->bind_param("i", $row['id']);
            $pStmt->execute();
            $pResult = $pStmt->get_result();
            
            $participants = [];
            while ($p = $pResult->fetch_assoc()) {
                $participants[] = $p;
            }
            $row['participants'] = $participants;
            $threads[] = $row;
        }

        return $this->success($threads);
    }

    public function getMessages($threadId, $params = []) {
        $user = $this->auth->authenticate();
        
        // Verify user is participant
        $stmt = $this->db->prepare("SELECT id FROM chat_participants WHERE thread_id = ? AND user_id = ?");
        $stmt->bind_param("ii", $threadId, $user['user_id']);
        $stmt->execute();
        if (!$stmt->get_result()->fetch_assoc()) {
            return $this->error('Access denied', 403);
        }

        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 50;
        $before = isset($params['before']) ? (int)$params['before'] : null;

        $where = "WHERE thread_id = ? AND is_deleted = FALSE";
        $bindParams = [$threadId];
        $types = "i";

        if ($before) {
            $where .= " AND id < ?";
            $bindParams[] = $before;
            $types .= "i";
        }

        $sql = "SELECT cm.*, u.first_name, u.last_name, u.avatar
                FROM chat_messages cm
                LEFT JOIN users u ON cm.sender_id = u.id
                {$where}
                ORDER BY cm.created_at DESC
                LIMIT ?";
        
        $bindParams[] = $limit;
        $types .= "i";

        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$bindParams);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $messages = [];
        while ($row = $result->fetch_assoc()) {
            $messages[] = $row;
        }

        // Mark as read
        $stmt = $this->db->prepare("UPDATE chat_participants SET last_read_at = NOW() WHERE thread_id = ? AND user_id = ?");
        $stmt->bind_param("ii", $threadId, $user['user_id']);
        $stmt->execute();

        return $this->success(array_reverse($messages));
    }

    public function sendMessage($threadId, $data) {
        $user = $this->auth->authenticate();
        
        // Verify user is participant
        $stmt = $this->db->prepare("SELECT id FROM chat_participants WHERE thread_id = ? AND user_id = ?");
        $stmt->bind_param("ii", $threadId, $user['user_id']);
        $stmt->execute();
        if (!$stmt->get_result()->fetch_assoc()) {
            return $this->error('Access denied', 403);
        }

        if (empty($data['message']) && empty($data['attachment'])) {
            return $this->error('Message or attachment required', 400);
        }

        $sql = "INSERT INTO chat_messages (thread_id, sender_id, message, attachment, attachment_type, reply_to_id)
                VALUES (?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("iisssi",
            $threadId,
            $user['user_id'],
            $data['message'] ?? null,
            $data['attachment'] ?? null,
            $data['attachment_type'] ?? null,
            $data['reply_to_id'] ?? null
        );

        if ($stmt->execute()) {
            $messageId = $this->db->insert_id;
            
            // Update thread
            $stmt = $this->db->prepare("UPDATE chat_threads SET updated_at = NOW() WHERE id = ?");
            $stmt->bind_param("i", $threadId);
            $stmt->execute();

            // Get the message
            $stmt = $this->db->prepare("SELECT cm.*, u.first_name, u.last_name, u.avatar FROM chat_messages cm LEFT JOIN users u ON cm.sender_id = u.id WHERE cm.id = ?");
            $stmt->bind_param("i", $messageId);
            $stmt->execute();
            $message = $stmt->get_result()->fetch_assoc();

            return $this->success($message, 'Message sent');
        }

        return $this->error('Failed to send message', 500);
    }

    public function createThread($data) {
        $user = $this->auth->authenticate();
        
        if (empty($data['participant_ids']) || !is_array($data['participant_ids'])) {
            return $this->error('participant_ids required', 400);
        }

        $this->db->begin_transaction();

        try {
            $type = count($data['participant_ids']) > 1 ? 'group' : 'direct';
            
            $sql = "INSERT INTO chat_threads (school_id, type, name, created_by) VALUES (?, ?, ?, ?)";
            $stmt = $this->db->prepare($sql);
            $stmt->bind_param("issi",
                $data['school_id'],
                $type,
                $data['name'] ?? null,
                $user['user_id']
            );
            $stmt->execute();
            $threadId = $this->db->insert_id;

            // Add creator as participant
            $stmt = $this->db->prepare("INSERT INTO chat_participants (thread_id, user_id, role) VALUES (?, ?, 'admin')");
            $stmt->bind_param("ii", $threadId, $user['user_id']);
            $stmt->execute();

            // Add other participants
            foreach ($data['participant_ids'] as $participantId) {
                if ($participantId != $user['user_id']) {
                    $stmt = $this->db->prepare("INSERT INTO chat_participants (thread_id, user_id) VALUES (?, ?)");
                    $stmt->bind_param("ii", $threadId, $participantId);
                    $stmt->execute();
                }
            }

            $this->db->commit();
            return $this->success(['thread_id' => $threadId], 'Thread created');

        } catch (Exception $e) {
            $this->db->rollback();
            return $this->error($e->getMessage(), 500);
        }
    }

    public function deleteMessage($messageId) {
        $user = $this->auth->authenticate();
        
        $stmt = $this->db->prepare("UPDATE chat_messages SET is_deleted = TRUE WHERE id = ? AND sender_id = ?");
        $stmt->bind_param("ii", $messageId, $user['user_id']);

        if ($stmt->execute() && $stmt->affected_rows > 0) {
            return $this->success(null, 'Message deleted');
        }

        return $this->error('Cannot delete this message', 400);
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
