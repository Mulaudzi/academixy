<?php
declare(strict_types=1);

final class FamilyChatAccess
{
    private const SUPPORT=['owner','admin','master'];

    public function __construct(private PDO $db) {}

    public function peers(array $actor, ?int $learner=null, ?int $peer=null): array
    {
        $school=(int)$actor['school_id'];
        $user=(int)$actor['user_id'];
        if ($actor['role']==='student') {
            return $this->studentContacts($school,$user,$peer);
        }
        if ($actor['role']==='parent') {
            $q=$this->db->prepare("SELECT DISTINCT u.id,u.first_name,u.last_name,'teacher' AS role
                FROM parents p JOIN student_parents sp ON sp.parent_id=p.id
                JOIN students s ON s.id=sp.student_id AND s.school_id=p.school_id AND s.status='active'
                JOIN classes c ON c.id=s.class_id AND c.school_id=s.school_id AND c.status='active'
                JOIN teachers t ON t.school_id=c.school_id AND t.status='active'
                LEFT JOIN teacher_classes tc ON tc.teacher_id=t.id AND tc.class_id=c.id
                JOIN users u ON u.id=t.user_id AND u.school_id=s.school_id AND u.status='active'
                WHERE p.user_id=? AND p.school_id=? AND p.status='active' AND (tc.class_id IS NOT NULL OR c.class_teacher_id=t.id)
                  AND (? IS NULL OR s.id=?) AND (? IS NULL OR u.id=?)
                  AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.role_name='teacher')
                ORDER BY u.first_name,u.last_name");
            $q->execute([$user,$school,$learner,$learner,$peer,$peer]);
            $teachers=$q->fetchAll(PDO::FETCH_ASSOC);
            $q=$this->db->prepare("SELECT DISTINCT u.id,u.first_name,u.last_name,'School support' AS role
                FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
                WHERE u.school_id=? AND u.id<>? AND u.status='active' AND r.role_name IN ('owner','admin','master') AND (? IS NULL OR u.id=?)
                ORDER BY u.first_name,u.last_name LIMIT 30");
            $q->execute([$school,$user,$peer,$peer]);
            return array_merge($teachers,$q->fetchAll(PDO::FETCH_ASSOC));
        }

        if ($actor['role']!=='teacher' && !in_array($actor['role'],self::SUPPORT,true)) return [];
        $sql="SELECT DISTINCT u.id,u.first_name,u.last_name,'parent' AS role
            FROM students s JOIN student_parents sp ON sp.student_id=s.id
            JOIN parents p ON p.id=sp.parent_id AND p.school_id=s.school_id AND p.status='active'
            JOIN users u ON u.id=p.user_id AND u.school_id=s.school_id AND u.status='active'
            WHERE s.school_id=? AND s.status='active' AND u.id<>? AND (? IS NULL OR s.id=?) AND (? IS NULL OR u.id=?)
            AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.role_name='parent')";
        $params=[$school,$user,$learner,$learner,$peer,$peer];
        if ($actor['role']==='teacher') {
            $sql.=" AND EXISTS (SELECT 1 FROM classes c JOIN teachers t ON t.school_id=c.school_id
                LEFT JOIN teacher_classes tc ON tc.teacher_id=t.id AND tc.class_id=c.id
                WHERE c.id=s.class_id AND c.school_id=s.school_id AND c.status='active'
                AND t.user_id=? AND t.status='active' AND (tc.class_id IS NOT NULL OR c.class_teacher_id=t.id))";
            $params[]=$user;
        }
        $q=$this->db->prepare($sql.' ORDER BY u.first_name,u.last_name LIMIT 200');
        $q->execute($params);
        return $q->fetchAll(PDO::FETCH_ASSOC);
    }

    private function studentContacts(int $school,int $user,?int $peer): array
    {
        $q=$this->db->prepare("SELECT DISTINCT u.id,u.first_name,u.last_name,r.role_name AS role
            FROM students s JOIN users u ON u.school_id=s.school_id AND u.status='active' AND u.id<>s.user_id
            JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
            WHERE s.school_id=? AND s.user_id=? AND s.status='active' AND (? IS NULL OR u.id=?)
            AND NOT EXISTS(SELECT 1 FROM students other WHERE other.user_id=u.id AND other.school_id=s.school_id AND other.status='active')
            AND (r.role_name='admin' OR (r.role_name='teacher' AND EXISTS(
                SELECT 1 FROM teachers t JOIN classes c ON c.school_id=t.school_id AND c.status='active'
                LEFT JOIN teacher_classes tc ON tc.class_id=c.id AND tc.teacher_id=t.id
                WHERE c.id=s.class_id AND c.school_id=s.school_id AND t.user_id=u.id AND t.status='active'
                AND (t.id=c.class_teacher_id OR tc.class_id IS NOT NULL)))) ORDER BY u.last_name,u.id");
        $q->execute([$school,$user,$peer,$peer]);
        $contacts=$q->fetchAll(PDO::FETCH_ASSOC);
        $card=$this->db->prepare("SELECT c.office_hours, (BINARY c.shared_avatar=BINARY u.avatar AND u.avatar IS NOT NULL) AS visible
            FROM teacher_contact_cards c JOIN users u ON u.school_id=c.school_id AND u.id=c.user_id
            WHERE c.school_id=? AND c.user_id=?");
        foreach ($contacts as &$contact) {
            if ($contact['role']!=='teacher') continue;
            $card->execute([$school,$contact['id']]);
            $row=$card->fetch(PDO::FETCH_ASSOC);
            $contact['hours']=$row['office_hours']??'';
            $contact['photo']=(bool)($row['visible']??false);
        }
        return $contacts;
    }

    /** A staff directory must not double as a list of all learners. */
    public function staffRecipients(array $actor, ?array $ids=null): array
    {
        $sql="SELECT DISTINCT u.id,u.first_name,u.last_name,r.role_name AS role FROM users u
            JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
            WHERE u.school_id=? AND u.id<>? AND u.status='active'
            AND r.role_name IN ('admin','teacher','staff','student')";
        $params=[$actor['school_id'],$actor['user_id']];
        if (!in_array($actor['role'],['admin','master'],true)) {
            $sql.=" AND ((r.role_name<>'student' AND NOT EXISTS(SELECT 1 FROM students s WHERE s.school_id=u.school_id AND s.user_id=u.id))";
            if ($actor['role']==='teacher') {
                $sql.=" OR (r.role_name='student' AND EXISTS (
                    SELECT 1 FROM students s JOIN classes c ON c.id=s.class_id AND c.school_id=s.school_id AND c.status='active'
                    JOIN teachers t ON t.school_id=c.school_id AND t.status='active' AND t.user_id=?
                    WHERE s.user_id=u.id AND s.school_id=u.school_id AND s.status='active'
                    AND (c.class_teacher_id=t.id OR EXISTS (SELECT 1 FROM teacher_classes tc WHERE tc.teacher_id=t.id AND tc.class_id=c.id))))";
                $params[]=$actor['user_id'];
            }
            $sql.=")";
        }
        if ($ids!==null) {
            if (!$ids) return [];
            $sql.=" AND u.id IN (".implode(',',array_fill(0,count($ids),'?')).")";
            array_push($params,...$ids);
        }
        $q=$this->db->prepare($sql." ORDER BY u.first_name,u.last_name LIMIT 200");
        $q->execute($params);
        return $q->fetchAll(PDO::FETCH_ASSOC);
    }

    public function staffAllowed(array $actor,array $ids): bool
    {
        return $ids && !array_diff($ids,array_column($this->staffRecipients($actor,$ids),'id'));
    }

    public function involvesFamily(array $actor, array $participants): bool
    {
        if (in_array($actor['role'],['student','parent'],true)) return true;
        $ids=array_values(array_unique(array_map('intval',$participants)));
        if (!$ids) return false;
        $placeholders=implode(',',array_fill(0,count($ids),'?'));
        $q=$this->db->prepare("SELECT 1 FROM users u WHERE u.school_id=? AND u.id IN ($placeholders)
            AND (EXISTS (SELECT 1 FROM parents p WHERE p.school_id=u.school_id AND p.user_id=u.id)
                OR EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.role_name='parent'))
            LIMIT 1");
        $q->execute([(int)$actor['school_id'],...$ids]);
        return (bool)$q->fetchColumn();
    }

    public function allowed(array $actor, array $participants, ?int $learner=null): bool
    {
        if (count($participants)!==1) return false;
        return (bool)$this->peers($actor,$learner,(int)$participants[0]);
    }

    public function threadAllowed(array $actor, int $thread): bool
    {
        $q=$this->db->prepare("SELECT cp.user_id FROM chat_participants cp JOIN chat_threads ct ON ct.id=cp.thread_id
            WHERE cp.thread_id=? AND ct.school_id=? AND cp.user_id<>?");
        $q->execute([$thread,$actor['school_id'],$actor['user_id']]);
        $other=$q->fetchAll(PDO::FETCH_COLUMN);
        if ($this->involvesFamily($actor,$other)) return $this->allowed($actor,$other);
        return $this->staffAllowed($actor,$other);
    }
}

