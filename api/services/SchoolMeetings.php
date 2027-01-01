<?php
declare(strict_types=1);

require_once __DIR__.'/SchoolOrganisation.php';

final class SchoolMeetings
{
    public function __construct(private SchoolOperations $o) {}

    /** A family appointment is a one-to-one invitation for one linked child. */
    private function familyChoices(): array
    {
        $o=$this->o;
        if (!$o->ownSession || !in_array($o->role,['owner','admin','master','teacher'],true)
            || !RBACMiddleware::allowsPermission($o->actor,'students.view')) return [];
        $filter='';
        $args=[$o->school];
        if ($o->role==='teacher') {
            $filter=" AND EXISTS(SELECT 1 FROM teachers t WHERE t.school_id=c.school_id AND t.status='active' AND t.user_id=?
                AND (t.id=c.class_teacher_id OR EXISTS(SELECT 1 FROM teacher_classes tc WHERE tc.teacher_id=t.id AND tc.class_id=c.id)))";
            $args[]=$o->user;
        }
        return $o->rows("SELECT DISTINCT s.id student_id,c.id class_id,p.id guardian_id,p.user_id guest,
            s.student_code code,CONCAT(s.first_name,' ',s.last_name) name
            FROM students s JOIN classes c ON c.id=s.class_id AND c.school_id=s.school_id AND c.status='active'
            JOIN student_parents sp ON sp.student_id=s.id JOIN parents p ON p.id=sp.parent_id AND p.school_id=s.school_id AND p.status='active'
            JOIN users u ON u.id=p.user_id AND u.status='active'
            WHERE s.school_id=? AND s.status='active' AND s.student_code IS NOT NULL $filter
            AND (EXISTS(SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=u.id AND r.role_name='parent')
                OR EXISTS(SELECT 1 FROM school_family_links f WHERE f.user_id=p.user_id AND f.guardian_id=p.id AND f.school_id=p.school_id AND f.accepted=1))",$args);
    }

    private function familyFor(string $code,int $guest): array
    {
        foreach ($this->familyChoices() as $item) if ($item['code']===$code && (int)$item['guest']===$guest) return $item;
        SchoolOperations::deny('Choose an active guardian and a learner from your assigned class.');
    }

    private function familyRecord(string $key): ?array
    {
        return $this->o->rows("SELECT f.*,s.student_code code FROM school_family_meetings f
            LEFT JOIN students s ON s.school_id=f.school_id AND s.id=f.student_id
            WHERE f.school_id=? AND f.meeting_key=?",[$this->o->school,$key])[0]??null;
    }

    private function checkAppointment(array $link,int $guest): void
    {
        $current=$this->familyFor((string)$link['code'],$guest);
        foreach (['student_id','class_id','guardian_id'] as $field) if ((int)$current[$field]!== (int)$link[$field]) SchoolOperations::deny();
    }

    public function contacts(): array
    {
        $o=$this->o;
        if (!in_array($o->role,SchoolOperations::EMPLOYEES,true)) return [];
        $people=[];
        foreach ((new SchoolOrganisation($o))->employees() as $person) {
            if ($person['id']!==$o->user) $people[$person['id']]=$person;
        }
        if (!in_array($o->role,['owner','admin','master','teacher'],true) || !RBACMiddleware::allowsPermission($o->actor,'students.view')) return $people;
        $classFilter='';
        $args=[$o->school];
        if ($o->role==='teacher') {
            $classFilter=" AND EXISTS(SELECT 1 FROM teachers t WHERE t.school_id=c.school_id AND t.user_id=? AND t.status='active'
                AND (t.id=c.class_teacher_id OR EXISTS(SELECT 1 FROM teacher_classes tc WHERE tc.teacher_id=t.id AND tc.class_id=c.id)))";
            $args[]=$o->user;
        }
        $rows=$o->rows("SELECT DISTINCT s.user_id AS learner,p.user_id AS guardian FROM students s
            JOIN classes c ON c.school_id=s.school_id AND c.id=s.class_id AND c.status='active'
            LEFT JOIN student_parents sp ON sp.student_id=s.id
            LEFT JOIN parents p ON p.id=sp.parent_id AND p.school_id=s.school_id AND p.status='active'
            WHERE s.school_id=? AND s.status='active' $classFilter",$args);
        $roles=[];
        foreach ($rows as $row) {
            if ($row['learner']) $roles[(int)$row['learner']]='student';
            if ($row['guardian']) $roles[(int)$row['guardian']]='parent';
        }
        foreach (array_chunk(array_keys($roles),250) as $ids) {
            $users=$o->directory(['parent','student'],$ids);
            foreach ($users as $u) {
                $id=(int)$u['id'];
                if ($id===$o->user || $roles[$id]!==$u['role']) continue;
                $people[$id]=['id'=>$id,'name'=>trim($u['first_name'].' '.$u['last_name']),'role'=>$u['role']];
            }
        }
        return $people;
    }

    private function canHost(): bool
    {
        return ($this->o->actor['school_access_level'] ?? 'view')!=='view' && $this->o->allows('meeting.organise');
    }

    public function upcoming(): array
    {
        $o=$this->o;
        $rows=$o->rows("SELECT m.meeting_key,m.title,m.starts_at,m.creator FROM school_meetings m LEFT JOIN school_attendees a
            ON m.meeting_key=a.meeting_key AND m.school_id=a.school_id AND a.user_id=?
            WHERE m.school_id=? AND (m.creator=? OR a.response IN ('invited','accept','maybe'))
                AND m.cancelled=0 AND m.starts_at>=? ORDER BY m.starts_at LIMIT 12",
            [$o->user,$o->school,$o->user,(new DateTimeImmutable('now',new DateTimeZone('Africa/Johannesburg')))->format('Y-m-d H:i:s')]);
        $items=[];
        foreach ($rows as $row) {
            if ((int)$row['creator']===$o->user || $this->eligible($row)) $items[]=['title'=>$row['title'],'start'=>substr($row['starts_at'],0,16)];
            if (count($items)===3) break;
        }
        return $items;
    }

    public function calendar(): array
    {
        $o=$this->o;
        $all=$o->rows("SELECT m.*,a.response,u.first_name,u.last_name FROM school_meetings m
            JOIN users u ON u.id=m.creator LEFT JOIN school_attendees a ON m.meeting_key=a.meeting_key AND m.school_id=a.school_id AND a.user_id=?
            WHERE m.school_id=? AND (m.creator=? OR a.user_id IS NOT NULL) ORDER BY m.starts_at",[$o->user,$o->school,$o->user]);
        $items=[];
        foreach ($all as $row) {
            $row['mine']=(int)$row['creator']===$o->user;
            if ($row['mine']) {
                $row['people']=$o->rows("SELECT u.first_name,u.last_name,a.response FROM school_attendees a JOIN users u ON u.id=a.user_id
                    WHERE a.school_id=? AND a.meeting_key=? ORDER BY u.last_name,u.first_name",[$o->school,$row['meeting_key']]);
            } elseif (!$this->eligible($row)) continue;
            $row['cancelled']=(bool)$row['cancelled'];
            $items[]=$row;
        }
        $contacts=$this->canHost()?$this->contacts():[];
        if ($contacts) foreach ($this->familyChoices() as $item) if (isset($contacts[$item['guest']])) {
            $contacts[$item['guest']]['children'][]=['code'=>$item['code'],'name'=>$item['name']];
        }
        return ['items'=>$items,'contacts'=>array_values($contacts),
            'host'=>$this->canHost(),'respond'=>($o->actor['school_access_level'] ?? 'view')!=='view'];
    }

    public function eligible(array $row): bool
    {
        $o=$this->o;
        $owner=(int)$row['creator'];
        try {
            $actor=$o->member($owner);
            $staff=new SchoolOperations($o->db,['school_id'=>$o->school,'user_id'=>$owner,'role'=>$actor['role'],'school_access_level'=>$actor['access_level']]);
            if (!$staff->allows('meeting.organise') || $actor['access_level']==='view') return false;
            $link=$this->familyRecord($row['meeting_key']);
            if ($link) {
                require_once __DIR__.'/SchoolFamilyLinks.php';
                [, $family]=(new SchoolFamilyLinks($o))->view();
                if (!$family || (isset($family['family_record']) && $family['family_record']!==(int)$link['guardian_id'])) return false;
                (new self($staff))->checkAppointment($link,$o->user);
                return true;
            }
            if (in_array($o->role,SchoolOperations::EMPLOYEES,true)) return true;
            return isset((new self($staff))->contacts()[$o->user]);
        } catch (DomainException) { return false; }
    }

    private function schedule(array $input): array
    {
        $when=SchoolOperations::text($input,'starts_at',16);
        $zone=new DateTimeZone('Africa/Johannesburg');
        $start=DateTimeImmutable::createFromFormat('!Y-m-d\TH:i',$when,$zone);
        $minutes=$input['duration'] ?? 0;
        if (!$start || $start->format('Y-m-d\TH:i')!==$when || $start<=new DateTimeImmutable('now',$zone)
            || !is_int($minutes) || $minutes<5 || $minutes>480) throw new DomainException('Select a future time and 5 to 480 minutes.',422);
        return [$start->format('Y-m-d H:i:s'),$minutes,SchoolOperations::text($input,'venue',300)];
    }

    public function save(array $input): array
    {
        $o=$this->o;
        $action=$input['action'] ?? '';
        if ($action==='create') {
            if (!$this->canHost()) SchoolOperations::deny();
            [$start,$minutes,$venue]=$this->schedule($input);
            $title=SchoolOperations::text($input,'title',140);
            $agenda=SchoolOperations::text($input,'agenda',4000,false);
            $ids=$input['participants'] ?? [];
            if (!is_array($ids) || !array_is_list($ids) || !$ids || count($ids)>100) throw new DomainException('Select 1 to 100 people.',422);
            $people=$this->contacts();
            foreach ($ids as $id) if (!is_int($id) || !isset($people[$id])) SchoolOperations::deny('An invitee is outside your current school or classes.');
            $code=SchoolOperations::text($input,'child',13,false);
            if ($code!=='' && count($ids)!==1) throw new DomainException('Invite one family at a time for a private learner meeting.',422);
            $appointment=$code!==''?$this->familyFor($code,$ids[0]):null;
            $key=bin2hex(random_bytes(16));
            $o->write('INSERT INTO school_meetings(meeting_key,school_id,creator,title,agenda,venue,starts_at,duration,revision)
                VALUES (?,?,?,?,?,?,?,?,1)',[$key,$o->school,$o->user,$title,$agenda,$venue,$start,$minutes]);
            if ($appointment) $o->write('INSERT INTO school_family_meetings(school_id,meeting_key,student_id,class_id,guardian_id)
                VALUES (?,?,?,?,?)',[$o->school,$key,$appointment['student_id'],$appointment['class_id'],$appointment['guardian_id']]);
            foreach (array_unique($ids) as $id) {
                $o->write("INSERT INTO school_attendees(meeting_key,school_id,user_id,response) VALUES (?,?,?,'invited')",[$key,$o->school,$id]);
                $o->notify($id,'Meeting invitation','Open Meetings to review your invitation.');
            }
        } else {
            $key=SchoolOperations::text($input,'meeting_key',32);
            $row=$o->rows('SELECT * FROM school_meetings WHERE school_id=? AND meeting_key=?',[$o->school,$key])[0] ?? null;
            if (!$row) SchoolOperations::deny();
            if ((int)$row['revision']!==($input['revision'] ?? null) || $row['cancelled']) throw new DomainException('This meeting changed. Refresh the calendar.',409);
            if (in_array($action,['accept','decline','maybe'],true)) {
                $participant=$o->rows('SELECT response FROM school_attendees WHERE meeting_key=? AND school_id=? AND user_id=?',[$key,$o->school,$o->user]);
                if (!$participant || !$this->eligible($row)) SchoolOperations::deny();
                if ($row['starts_at']<=(new DateTimeImmutable('now',new DateTimeZone('Africa/Johannesburg')))->format('Y-m-d H:i:s')) throw new DomainException('This meeting has started.',409);
                $o->write('UPDATE school_attendees SET response=? WHERE meeting_key=? AND school_id=? AND user_id=?',[$action,$key,$o->school,$o->user]);
            } elseif (in_array($action,['cancel','reschedule'],true)) {
                if (!$this->canHost() || (int)$row['creator']!==$o->user) SchoolOperations::deny();
                if ($action==='cancel') {
                    $o->write('UPDATE school_meetings SET cancelled=1, revision=revision+1 WHERE meeting_key=? AND school_id=?',[$key,$o->school]);
                } else {
                    $link=$this->familyRecord($key);
                    if ($link) {
                        $guest=$o->rows('SELECT user_id FROM school_attendees WHERE school_id=? AND meeting_key=?',[$o->school,$key])[0]??null;
                        if (!$guest) SchoolOperations::deny();
                        $this->checkAppointment($link,(int)$guest['user_id']);
                    }
                    [$start,$minutes,$venue]=$this->schedule($input);
                    $o->write('UPDATE school_meetings SET starts_at=?,duration=?,venue=?,revision=revision+1 WHERE meeting_key=? AND school_id=?',[$start,$minutes,$venue,$key,$o->school]);
                    $o->write("UPDATE school_attendees SET response='invited' WHERE meeting_key=? AND school_id=?",[$key,$o->school]);
                }
                $contacts=$this->contacts();
                foreach ($o->rows('SELECT user_id FROM school_attendees WHERE meeting_key=? AND school_id=?',[$key,$o->school]) as $item) {
                    if (isset($contacts[$item['user_id']])) $o->notify((int)$item['user_id'],'Meeting changed','Check your meeting calendar.');
                }
            } else throw new DomainException('Choose a meeting action.',422);
        }
        $o->event('meeting.'.$action,$key);
        return ['meeting_key'=>$key];
    }
}
