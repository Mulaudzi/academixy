<?php
declare(strict_types=1);
final class NoticeAudience
{
    public function __construct(private PDO $db,private array $actor) {}

    private function rows(string $sql,array $params=[]):array
    {
        $q=$this->db->prepare($sql);
        $q->execute($params);
        return $q->fetchAll(PDO::FETCH_ASSOC);
    }

    public function choices():array
    {
        $school=(int)$this->actor['school_id'];
        $teacher=$this->actor['role']==='teacher';
        $classes=$this->rows("SELECT c.id,c.name FROM classes c WHERE c.status='active' AND c.school_id=? AND
            (?=0 OR EXISTS(SELECT 1 FROM teachers t LEFT JOIN teacher_classes tc ON tc.teacher_id=t.id AND tc.class_id=c.id
              WHERE t.user_id=? AND t.status='active' AND t.school_id=c.school_id AND (t.id=c.class_teacher_id OR tc.class_id IS NOT NULL)))
            ORDER BY c.name",[$school,(int)$teacher,$this->actor['user_id']]);
        $options=['class'=>$classes];
        if (!$teacher) {
            $options['role']=$this->rows("SELECT DISTINCT r.role_name id,r.role_name name FROM users u JOIN user_roles ur ON ur.user_id=u.id
                JOIN roles r ON r.id=ur.role_id WHERE u.school_id=? AND u.status='active' ORDER BY name",[$school]);
            $options['people']=$this->rows("SELECT id,CONCAT(first_name,' ',last_name) name FROM users
                WHERE school_id=? AND status='active' ORDER BY last_name,id",[$school]);
        }
        $options['module']=[];
        if ($classes) {
            $ids=implode(',',array_map('intval',array_column($classes,'id')));
            $options['module']=$this->rows("SELECT DISTINCT CONCAT(c.id,'/',s.id) id,CONCAT(c.name,' · ',s.name) name
                FROM classes c JOIN subjects s ON s.school_id=c.school_id
                WHERE c.id IN ($ids) AND (EXISTS(SELECT 1 FROM academic_course_subjects m WHERE m.class_id=c.id AND m.subject_id=s.id)
                OR EXISTS(SELECT 1 FROM timetables tt WHERE tt.class_id=c.id AND tt.subject_id=s.id AND tt.school_id=c.school_id)
                OR EXISTS(SELECT 1 FROM teacher_classes tc WHERE tc.class_id=c.id AND tc.subject_id=s.id))
                AND (?=0 OR EXISTS(SELECT 1 FROM teachers t JOIN teacher_classes tc ON tc.teacher_id=t.id
                  WHERE t.user_id=? AND t.school_id=c.school_id AND t.status='active' AND tc.class_id=c.id AND (tc.subject_id IS NULL OR tc.subject_id=s.id)))
                ORDER BY name",[(int)$teacher,$this->actor['user_id']]);
        }
        return $options;
    }

    public function resolve(array $p):array
    {
        $type=$p['audience']??'';
        $school=(int)$this->actor['school_id'];
        $teacher=$this->actor['role']==='teacher';
        if ($teacher && !in_array($type,['class','module'],true)) throw new DomainException('Select an assigned class or module.',403);
        $target=$p['target']??null;
        $label='';
        $args=[$school];
        $sql="SELECT DISTINCT u.id FROM users u WHERE u.school_id=? AND u.status='active'";
        if (in_array($type,['class','module','people','role'],true)) {
            $valid=array_column($this->choices()[$type],'name','id');
            $keys=$type==='people'?$target:[$target];
            if (!is_array($keys) || !$keys || count($keys)>200) throw new DomainException('Choose recipients.',422);
            foreach ($keys as $key) if (!is_string($key) || !isset($valid[$key])) throw new DomainException('Recipient unavailable.',403);
            $label=$type==='people'?'Named recipients':$valid[$target];
        }
        if ($type==='people') $sql.=' AND u.id IN ('.implode(',',array_map('intval',$keys)).')';
        elseif ($type==='role') {
            $sql.=" AND EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.role_name=?)";
            $args[]=$target;
        } elseif ($type==='class' || $type==='module') {
            $sql.=" AND EXISTS(SELECT 1 FROM students s WHERE s.school_id=u.school_id AND s.user_id=u.id AND s.status='active' AND s.class_id=?)";
            $args[]=(int)explode('/',$target)[0];
        } elseif ($type==='grade') {
            $sql.=" AND EXISTS(SELECT 1 FROM students s LEFT JOIN student_parents sp ON sp.student_id=s.id AND sp.relation IN ('father','mother','guardian')
                LEFT JOIN parents p ON p.id=sp.parent_id AND p.school_id=s.school_id AND p.status='active'
                WHERE s.school_id=u.school_id AND s.status='active' AND BINARY s.grade=? AND (u.id=s.user_id OR u.id=p.user_id))";
            $args[]=$p['grade']??'';
        } elseif ($type==='group') {
            $sql.=" AND EXISTS(SELECT 1 FROM contact_group_members m JOIN contacts c ON c.id=m.contact_id AND c.source_active=1
                JOIN contact_groups g ON g.id=m.group_id AND g.school_id=c.school_id
                LEFT JOIN students s ON c.source_type='student' AND s.id=c.source_id AND s.school_id=c.school_id AND s.status='active'
                LEFT JOIN student_parents sp ON sp.student_id=s.id AND sp.relation IN ('father','mother','guardian')
                LEFT JOIN parents p ON p.school_id=c.school_id AND p.status='active' AND (p.id=sp.parent_id OR (c.source_type='parent' AND p.id=c.source_id))
                LEFT JOIN teachers t ON c.source_type='teacher' AND t.id=c.source_id AND t.school_id=c.school_id AND t.status='active'
                LEFT JOIN staff f ON c.source_type='staff' AND f.id=c.source_id AND f.school_id=c.school_id AND f.status='active'
                LEFT JOIN drivers d ON c.source_type='driver' AND d.id=c.source_id AND d.school_id=c.school_id AND d.employment_status='active'
                WHERE c.school_id=u.school_id AND m.group_id=? AND u.id IN (s.user_id,p.user_id,t.user_id,f.user_id,d.user_id))";
            $args[]=$p['group_id']??0;
        } elseif ($type!=='school') throw new DomainException('Choose an audience.',422);
        return [$label,array_map('intval',array_column($this->rows($sql,$args),'id'))];
    }
}
