<?php
/**
 * Chat Controller - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../middleware/CoreScope.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';
require_once __DIR__ . '/../services/FamilyChatAccess.php';

class ChatController {
    private $db;
    private const STARTER_ROLES=['admin','master','developer','owner','teacher','staff'];
    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
    }

    public function getThreads() {
        $user = RBACMiddleware::requirePermission('chat.view');
        $schoolId = $user['school_id'] ?? null;
        
        if (!$schoolId) {
            return $this->error('School ID required', 400);
        }
        
        // MANDATORY: Filter by school_id for multi-tenant data isolation
        $sql = "SELECT ct.*, 
                (SELECT COUNT(*) FROM chat_messages cm WHERE cm.thread_id = ct.id AND cm.is_deleted=FALSE AND cm.sender_id<>cp.user_id AND cm.created_at > IFNULL(cp.last_read_at, '1970-01-01')) as unread_count,
                (SELECT cm.message FROM chat_messages cm WHERE cm.thread_id = ct.id AND cm.is_deleted=FALSE ORDER BY cm.id DESC LIMIT 1) as last_message,
                (SELECT cm.created_at FROM chat_messages cm WHERE cm.thread_id = ct.id AND cm.is_deleted=FALSE ORDER BY cm.id DESC LIMIT 1) as last_message_at
                FROM chat_threads ct
                INNER JOIN chat_participants cp ON ct.id = cp.thread_id
                WHERE cp.user_id = ? AND ct.school_id = ? AND ct.is_active = TRUE
                ORDER BY last_message_at DESC";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$user['user_id'], $schoolId]);
        $family = new FamilyChatAccess($this->db);
        $threads = array_values(array_filter($stmt->fetchAll(PDO::FETCH_ASSOC),
            static fn(array $thread)=>$family->threadAllowed($user,(int)$thread['id'])));
        
        // Get participants for each thread
        foreach ($threads as &$thread) {
            $pStmt = $this->db->prepare("SELECT u.id, u.first_name, u.last_name, NULL AS avatar FROM users u INNER JOIN chat_participants cp ON u.id = cp.user_id WHERE cp.thread_id = ? AND u.school_id=?");
            $pStmt->execute([$thread['id'],$schoolId]);
            $thread['participants'] = $pStmt->fetchAll(PDO::FETCH_ASSOC);
            $thread['id'] = (int)$thread['id'];
            $thread['unread_count'] = (int)$thread['unread_count'];
            $thread['participants_count'] = count($thread['participants']);
            if (trim((string)($thread['name'] ?? '')) === '') {
                $otherNames = [];
                foreach ($thread['participants'] as $participant) {
                    if ((int)$participant['id'] === (int)$user['user_id']) continue;
                    $otherNames[] = trim($participant['first_name'] . ' ' . $participant['last_name']);
                }
                $thread['name'] = $otherNames ? implode(', ', $otherNames) : 'Conversation';
            }
        }

        return ApiResponse::wrap($threads, 'chats');
    }

    public function getMessages($threadId, $params = []) {
        $user = RBACMiddleware::requirePermission('chat.view');
        
        // Verify user is participant
        $stmt = $this->db->prepare("SELECT cp.id FROM chat_participants cp JOIN chat_threads ct ON ct.id=cp.thread_id WHERE cp.thread_id = ? AND cp.user_id = ? AND ct.school_id=? AND ct.is_active=TRUE");
        $stmt->execute([$threadId, $user['user_id'],$user['school_id']]);
        if (!$stmt->fetch() || !(new FamilyChatAccess($this->db))->threadAllowed($user,(int)$threadId)) {
            return $this->error('Access denied', 403);
        }

        $limit = isset($params['limit']) ? max(1, min((int)$params['limit'], 100)) : 50;
        $before = isset($params['before']) ? (int)$params['before'] : null;

        $where = "WHERE cm.thread_id = ? AND cm.is_deleted = FALSE";
        $bindParams = [$threadId];

        if ($before) {
            $where .= " AND cm.id < ?";
            $bindParams[] = $before;
        }

        $sql = "SELECT cm.id,cm.thread_id,cm.sender_id,cm.message AS content,cm.attachment,cm.attachment_type,cm.reply_to_id,cm.created_at,
                       TRIM(CONCAT(u.first_name,' ',u.last_name)) AS sender_name,NULL AS avatar,
                       COALESCE((SELECT r.role_name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=cm.sender_id ORDER BY r.id LIMIT 1),'user') AS sender_role,
                       EXISTS(SELECT 1 FROM chat_participants seen WHERE seen.thread_id=cm.thread_id AND seen.user_id<>cm.sender_id AND seen.last_read_at>=cm.created_at) AS `read`
                FROM chat_messages cm
                LEFT JOIN users u ON cm.sender_id = u.id AND u.school_id = ?
                {$where}
                ORDER BY cm.id DESC
                LIMIT {$limit}";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute(array_merge([$user['school_id']],$bindParams));
        $messages = $stmt->fetchAll(PDO::FETCH_ASSOC);
        foreach ($messages as &$message) {
            $message['id'] = (int)$message['id'];
            $message['thread_id'] = (int)$message['thread_id'];
            $message['sender_id'] = (int)$message['sender_id'];
            $message['read'] = (bool)$message['read'];
        }

        // Mark as read
        $stmt = $this->db->prepare("UPDATE chat_participants SET last_read_at = NOW() WHERE thread_id = ? AND user_id = ?");
        $stmt->execute([$threadId, $user['user_id']]);

        return $this->success(array_reverse($messages));
    }

    public function sendMessage($threadId, $data) {
        $user = RBACMiddleware::requirePermission('chat.send');
        if (($user['school_access_level']??'view')==='view') return $this->error('This school session is read-only',403);
        // Verify user is participant
        $stmt = $this->db->prepare("SELECT cp.id FROM chat_participants cp JOIN chat_threads ct ON ct.id=cp.thread_id WHERE cp.thread_id = ? AND cp.user_id = ? AND ct.school_id=? AND ct.is_active=TRUE");
        $stmt->execute([$threadId, $user['user_id'],$user['school_id']]);
        if (!$stmt->fetch() || !(new FamilyChatAccess($this->db))->threadAllowed($user,(int)$threadId)) {
            return $this->error('Access denied', 403);
        }

        $message=$data['message']??null;$attachment=$data['attachment']??null;$attachmentType=$data['attachment_type']??null;$reply=$data['reply_to_id']??null;
        if($message!==null&&(!is_string($message)||mb_strlen(trim($message))>10000))return $this->error('Message must be text of at most 10000 characters',422);
        if($attachment!==null&&(!is_string($attachment)||strlen($attachment)>255||!preg_match('#^/(?:api/)?uploads/[A-Za-z0-9/_-]+(?:\.[A-Za-z0-9]+)?$#D',$attachment)||str_contains($attachment,'..')))return $this->error('Attachment must reference a saved school upload',422);
        if($attachmentType!==null&&(!is_string($attachmentType)||!preg_match('/^[a-z0-9.+-]{1,50}$/i',$attachmentType)))return $this->error('Invalid attachment type',422);
        if (($message===null||trim($message)==='') && ($attachment===null||$attachment==='')) {
            return $this->error('Message or attachment required', 400);
        }
        if($reply!==null){if(!is_int($reply)&&(!is_string($reply)||!ctype_digit($reply)))return $this->error('Invalid reply target',422);$q=$this->db->prepare('SELECT id FROM chat_messages WHERE id=? AND thread_id=? AND is_deleted=FALSE');$q->execute([$reply,$threadId]);if(!$q->fetchColumn())return $this->error('Reply target is not available in this thread',422);}

        $this->db->beginTransaction();
        try{
        $sql = "INSERT INTO chat_messages (thread_id, sender_id, message, attachment, attachment_type, reply_to_id)
                VALUES (?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $threadId,
            $user['user_id'],
            $message!==null?trim($message):null,
            $attachment,
            $attachmentType,
            $data['reply_to_id'] ?? null
        ]);

        $messageId = $this->db->lastInsertId();
        if ($messageId) {
            // Update thread
            $stmt = $this->db->prepare("UPDATE chat_threads SET updated_at = NOW() WHERE id = ?");
            $stmt->execute([$threadId]);
            (new DomainEventService($this->db))->append((int)$user['school_id'],(int)$user['user_id'],'chat_message',(string)$messageId,'chat.message_sent',['message_id'=>(string)$messageId,'thread_id'=>(string)$threadId],"chat-message:{$messageId}:sent");

            // Get the message
            $stmt = $this->db->prepare("SELECT cm.id,cm.thread_id,cm.sender_id,cm.message AS content,cm.attachment,cm.attachment_type,cm.reply_to_id,cm.created_at,
                TRIM(CONCAT(u.first_name,' ',u.last_name)) AS sender_name,NULL AS avatar,
                COALESCE((SELECT r.role_name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=cm.sender_id ORDER BY r.id LIMIT 1),'user') AS sender_role,
                FALSE AS `read` FROM chat_messages cm LEFT JOIN users u ON cm.sender_id=u.id AND u.school_id=? WHERE cm.id=?");
            $stmt->execute([$user['school_id'],$messageId]);
            $message = $stmt->fetch(PDO::FETCH_ASSOC);
            if ($message) {
                $message['id'] = (int)$message['id'];
                $message['thread_id'] = (int)$message['thread_id'];
                $message['sender_id'] = (int)$message['sender_id'];
                $message['read'] = false;
            }

            $this->db->commit();return ApiResponse::wrap($message, 'chats');
        }

        return $this->error('Failed to send message', 500);
        }finally{if($this->db->inTransaction())$this->db->rollBack();}
    }

    public function createThread($data) {
        $user = RBACMiddleware::requirePermission('chat.send');
        if(!in_array($user['role']??'', [...self::STARTER_ROLES,'parent','student'],true))return $this->error('Your role cannot start conversations',403);
        
        if (empty($data['participant_ids']) || !is_array($data['participant_ids'])) {
            return $this->error('participant_ids required', 400);
        }

        $participants=array_values(array_unique(array_map('intval',$data['participant_ids'])));
        $participants=array_values(array_filter($participants,fn($id)=>$id>0&&$id!==(int)$user['user_id']));
        if(!$participants||count($participants)>50)return $this->error('Choose between 1 and 50 participants',422);
        if (($user['school_access_level']??'view')==='view') return $this->error('This school session is read-only',403);
        $value=$data['learner_id']??null;
        $learner=$value===null?null:$this->schoolLearnerId($user,$value);
        if ($value!==null && $learner===null) return $this->error('Learner not found',404);
        $family=new FamilyChatAccess($this->db);
        $isFamily=$family->involvesFamily($user,$participants);
        if ($isFamily) {
            if (!$family->allowed($user,$participants,$learner)) return $this->error('This family contact is not available',403);
        } else {
            if ($learner!==null) return $this->error('Use a linked family contact',422);
            if (!$family->staffAllowed($user,$participants)) return $this->error('Contact access denied',403);
        }

        $this->db->beginTransaction();

        try {
            $type = count($participants) > 1 ? 'group' : 'direct';
            if($type==='direct'){
                $pair=[(int)$user['user_id'],(int)$participants[0]];sort($pair);
                $lock=$this->db->prepare("SELECT id FROM users WHERE school_id=? AND status='active' AND id IN (?,?) ORDER BY id FOR UPDATE");
                $lock->execute([(int)$user['school_id'],$pair[0],$pair[1]]);
                if(count($lock->fetchAll(PDO::FETCH_COLUMN))!==2)throw new RuntimeException('Conversation participants changed');
                if ($isFamily ? !$family->allowed($user,$participants,$learner) : !$family->staffAllowed($user,$participants)) {
                    $this->db->rollBack();
                    return $this->error('This family contact is no longer available',403);
                }
                $existing=$this->db->prepare("SELECT ct.id FROM chat_threads ct
                    JOIN chat_participants first_participant ON first_participant.thread_id=ct.id AND first_participant.user_id=?
                    JOIN chat_participants second_participant ON second_participant.thread_id=ct.id AND second_participant.user_id=?
                    WHERE ct.school_id=? AND ct.type='direct' AND ct.is_active=TRUE
                      AND (SELECT COUNT(*) FROM chat_participants participants WHERE participants.thread_id=ct.id)=2
                    ORDER BY ct.id LIMIT 1");
                $existing->execute([$pair[0],$pair[1],(int)$user['school_id']]);
                $existingThread=$existing->fetchColumn();
                if($existingThread){$this->db->commit();return ApiResponse::wrap(['thread_id'=>(int)$existingThread,'reused'=>true], 'Conversation already available');}
            }
            
            $sql = "INSERT INTO chat_threads (school_id, type, name, created_by) VALUES (?, ?, ?, ?)";
            $stmt = $this->db->prepare($sql);
            $stmt->execute([
                $user['school_id'],
                $type,
                $data['name'] ?? null,
                $user['user_id']
            ]);
            $threadId = $this->db->lastInsertId();

            // Add creator as participant
            $stmt = $this->db->prepare("INSERT INTO chat_participants (thread_id, user_id, role) VALUES (?, ?, 'admin')");
            $stmt->execute([$threadId, $user['user_id']]);

            // Add other participants
            foreach ($participants as $participantId) {
                if ($participantId != $user['user_id']) {
                    $stmt = $this->db->prepare("INSERT INTO chat_participants (thread_id, user_id) VALUES (?, ?)");
                    $stmt->execute([$threadId, $participantId]);
                }
            }

            (new DomainEventService($this->db))->append((int)$user['school_id'],(int)$user['user_id'],'chat_thread',(string)$threadId,'chat.thread_created',['thread_id'=>(string)$threadId,'type'=>$type,'participant_count'=>count($participants)+1],"chat-thread:{$threadId}:created");

            $this->db->commit();
            return ApiResponse::wrap(['thread_id' => $threadId, 'reused' => false], 'Thread created');

        } catch (Throwable $e) {
            if($this->db->inTransaction())$this->db->rollBack();
            return $this->error('Unable to create conversation', 500);
        }
    }

    public function shareAcademicReport(int $threadId, array $input): array
    {
        $actor=RBACMiddleware::requirePermission('grades.view');
        if (!in_array($actor['role'],['owner','admin','master','teacher'],true) || ($actor['school_access_level']??'view')==='view') {
            return $this->error('You do not have permission to share academic records',403);
        }
        $learner=$this->schoolLearnerId($actor,$input['learner_id']??null);
        if ($learner===null) return $this->error('Learner not found',404);
        $db=$this->db;
        $q=$db->prepare("SELECT s.id,sch.school_type FROM students s JOIN schools sch ON sch.id=s.school_id
            WHERE s.id=? AND s.school_id=? AND s.status='active'");
        $q->execute([$learner,$actor['school_id']]);
        $record=$q->fetch(PDO::FETCH_ASSOC);
        if (!$record) return $this->error('Learner not found',404);
        CoreScope::studentScope($db,$actor,$learner);
        $q=$db->prepare("SELECT cp.user_id FROM chat_participants cp JOIN chat_threads ct ON ct.id=cp.thread_id
            WHERE ct.school_id=? AND ct.id=? AND ct.type='direct' AND ct.is_active=TRUE
            AND EXISTS(SELECT 1 FROM chat_participants me WHERE me.thread_id=ct.id AND me.user_id=?) AND cp.user_id<>?");
        $q->execute([$actor['school_id'],$threadId,$actor['user_id'],$actor['user_id']]);
        if (!(new FamilyChatAccess($db))->allowed($actor,$q->fetchAll(PDO::FETCH_COLUMN),$learner)) {
            return $this->error('Share only in a direct conversation with this learnerâ€™s linked parent',403);
        }
        $tertiary=in_array($record['school_type'],['college','university'],true);
        if ($tertiary) $message='[Academixy academic transcript:'.$learner.']';
        else {
            $term=filter_var($input['term']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>4]]);
            $year=filter_var($input['year']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1900,'max_range'=>(int)date('Y')+1]]);
            if ($term===false || $year===false) return $this->error('Choose a valid term and year',422);
            $message='[Academixy academic report:'.$learner.':'.$term.':'.$year.']';
        }
        return $this->sendMessage($threadId,['message'=>$message]);
    }

    public function teacherCard(?array $input=null): array
    {
        $actor=RBACMiddleware::requirePermission('chat.view');
        if ($actor['role']!=='teacher' || ($input!==null && ($actor['school_access_level']??'view')==='view'))
            return $this->error('Teacher access required',403);
        $key=[$actor['school_id'],$actor['user_id']];
        $q=$this->db->prepare("SELECT u.avatar,c.office_hours,c.shared_avatar FROM users u
            JOIN teachers t ON t.user_id=u.id AND t.school_id=u.school_id AND t.status='active'
            LEFT JOIN teacher_contact_cards c ON c.school_id=u.school_id AND c.user_id=u.id
            WHERE u.school_id=? AND u.id=? AND u.status='active'");
        $q->execute($key);
        $row=$q->fetch(PDO::FETCH_ASSOC);
        if (!$row) return $this->error('Teacher access required',403);
        $photo=preg_match('#^/api/users/'.(int)$key[1].'/avatar/([1-9]\d*)$#D',(string)$row['avatar'],$match)?$match[1]:null;
        $hours=$row['office_hours']??'';
        $share=$photo!==null && $row['avatar']===$row['shared_avatar'];
        if ($input!==null) {
            if (array_diff(array_keys($input),['hours','share','photo']) || !is_string($input['hours']??null)
                || mb_strlen($input['hours'])>120 || !is_bool($input['share']??null))
                return $this->error('Check the office hours and sharing choice',422);
            $hours=trim($input['hours']);
            $share=$input['share'];
            if ($share && (!$photo || ($input['photo']??null)!==$photo))
                return $this->error('Reload to confirm the current photo',409);
            $this->db->prepare('INSERT INTO teacher_contact_cards(school_id,user_id,office_hours,shared_avatar)
                VALUES(?,?,?,?) ON DUPLICATE KEY UPDATE office_hours=VALUES(office_hours),shared_avatar=VALUES(shared_avatar)')
                ->execute([...$key,$hours,$share?$row['avatar']:null]);
        }
        return ApiResponse::success(compact('hours','photo','share'));
    }

    public function familyParticipants(array $input): array
    {
        $actor=RBACMiddleware::requirePermission('chat.view');
        $value=$input['learner_id']??null;
        $learner=$value===null?null:$this->schoolLearnerId($actor,$value);
        if ($value!==null && $learner===null) return $this->error('Learner not found',404);
        if (!in_array($actor['role'],['parent','owner','admin','master','teacher'],true)) {
            return $this->error('Family conversations are unavailable for this role',403);
        }
        return ApiResponse::success((new FamilyChatAccess($this->db))->peers($actor,$learner));
    }

    private function schoolLearnerId(array $actor, mixed $reference): ?int
    {
        if ((!is_string($reference) && !is_int($reference))
            || !preg_match('/^[a-z0-9-]{1,36}$/iD',(string)$reference)) return null;
        $learner = CoreScope::record($this->db,'students','student_code',$reference);
        return $learner && (int)$learner['school_id']===(int)$actor['school_id']
            && $learner['status']==='active' ? (int)$learner['id'] : null;
    }

    public function eligibleParticipants() {
        $user=RBACMiddleware::requirePermission('chat.send');
        if (in_array($user['role'],['parent','student'],true)) return ApiResponse::success((new FamilyChatAccess($this->db))->peers($user));
        if(!in_array($user['role']??'', self::STARTER_ROLES,true))return $this->error('Your role cannot start conversations',403);
        return ApiResponse::success((new FamilyChatAccess($this->db))->staffRecipients($user));
    }

    public function deleteMessage($messageId) {
        $user = RBACMiddleware::requirePermission('chat.send');
        $this->db->beginTransaction();
        try{$stmt=$this->db->prepare('SELECT cm.id,cm.thread_id FROM chat_messages cm JOIN chat_threads ct ON ct.id=cm.thread_id WHERE cm.id=? AND cm.sender_id=? AND ct.school_id=? FOR UPDATE');$stmt->execute([$messageId,$user['user_id'],$user['school_id']]);$message=$stmt->fetch(PDO::FETCH_ASSOC);if(!$message)return $this->error('Cannot delete this message',404);
        $stmt = $this->db->prepare("UPDATE chat_messages SET is_deleted = TRUE WHERE id = ? AND sender_id = ?");
        $stmt->execute([$messageId, $user['user_id']]);

        if ($stmt->rowCount() > 0) {
            (new DomainEventService($this->db))->append((int)$user['school_id'],(int)$user['user_id'],'chat_message',(string)$messageId,'chat.message_deleted',['message_id'=>(string)$messageId,'thread_id'=>(string)$message['thread_id']],"chat-message:{$messageId}:deleted");
            $this->db->commit();return $this->success(null, 'Message deleted');
        }

        return $this->error('Cannot delete this message', 400);
        }finally{if($this->db->inTransaction())$this->db->rollBack();}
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
