<?php
declare(strict_types=1);
require_once __DIR__.'/SchoolOrganisation.php';

final class SchoolWork
{
    public function __construct(private SchoolOperations $o) {}

    private function permission(string $op): bool
    {
        $o=$this->o;
        if (!in_array($o->role,SchoolOperations::EMPLOYEES,true)) return false;
        if ($op!=='view' && (($o->actor['school_access_level'] ?? '')==='view' || SchoolOperations::restricted($o->actor,'tasks.'.$op))) return false;
        if ($o->role==='driver') return true;
        return RBACMiddleware::allowsPermission($o->actor,'tasks.'.$op);
    }

    public function due(): ?array
    {
        $o=$this->o;
        if (!$this->permission('view')) return null;
        return $o->rows("SELECT t.title,t.due_date,w.stage FROM tasks t
            JOIN school_work_links w ON w.school_id=t.school_id AND w.task_id=t.id
            WHERE t.school_id=? AND ((w.recipient=? AND w.stage NOT IN ('declined','completed','withdrawn','review','clarify'))
              OR (t.created_by=? AND w.stage IN ('review','clarify')))
            ORDER BY t.due_date,t.id LIMIT 5",[$o->school,$o->user,$o->user]);
    }

    public function recipients(): array
    {
        $o=$this->o;
        if (!$this->permission('create')) return [];
        $manager=$o->manager($o->user);
        $list=[];
        foreach ((new SchoolOrganisation($o))->employees() as $person) {
            $id=$person['id'];
            if ($id===$o->user || $o->member($id)['access_level']==='view') continue;
            if ($manager===$id && $o->allows('work.request') && SchoolRolePolicy::includes($o,'work.request',$o->user,$id)) $list[]=$person+['direction'=>'request'];
            elseif ($o->manager($id)===$o->user && $o->allows('work.assign') && SchoolRolePolicy::includes($o,'work.assign',$o->user,$id)) $list[]=$person+['direction'=>'assignment'];
            elseif ($manager && $manager===$o->manager($id) && $o->allows('work.request') && SchoolRolePolicy::includes($o,'work.request',$o->user,$id)) $list[]=$person+['direction'=>'collaboration'];
        }
        return $list;
    }

    public function board(): array
    {
        $o=$this->o;
        if (!$this->permission('view')) SchoolOperations::deny();
        $rows=$o->rows("SELECT t.id,t.title,t.description,t.created_by,t.priority,t.due_date,t.created_at,
            w.recipient,w.direction,w.stage,w.parent_task,w.meeting_key,w.revision,w.updated_on,
            a.first_name AS sender_first,a.last_name AS sender_last,b.first_name AS recipient_first,b.last_name AS recipient_last
            FROM tasks t JOIN school_work_links w ON w.school_id=t.school_id AND w.task_id=t.id
            JOIN users a ON a.id=t.created_by JOIN users b ON b.id=w.recipient
            WHERE t.school_id=? AND (t.created_by=? OR w.recipient=?) ORDER BY w.updated_on DESC,t.id DESC",
            [$o->school,$o->user,$o->user]);
        $notes=$o->rows('SELECT n.task_id,n.author,n.action_name,n.comment,n.created_on FROM school_work_notes n
            JOIN school_work_links w ON n.task_id=w.task_id AND w.school_id=n.school_id
            JOIN tasks t ON t.id=w.task_id AND t.school_id=w.school_id
            WHERE t.school_id=? AND (t.created_by=? OR w.recipient=?) ORDER BY n.created_on,n.note_key',[$o->school,$o->user,$o->user]);
        $evidence=[];
        foreach ($o->rows("SELECT f.task_id,f.file_key,f.author,f.label,f.bytes,f.created_on FROM school_task_evidence f
            JOIN school_work_links w ON w.task_id=f.task_id AND w.school_id=f.school_id
            JOIN tasks t ON t.id=w.task_id AND t.school_id=w.school_id WHERE f.school_id=? AND (t.created_by=? OR w.recipient=?)
            ORDER BY f.created_on,f.file_key",[$o->school,$o->user,$o->user]) as $file) $evidence[$file['task_id']][]=$file;
        $timeline=[];
        foreach ($notes as $note) $timeline[$note['task_id']][]=$note;
        $canUpdate=$this->permission('update');
        foreach ($rows as &$row) {
            $current=$this->related($row);
            $row['frozen']=!$current;
            $row['files']=$current?($evidence[$row['id']] ?? []):[];
            $row['notes']=$current?($timeline[$row['id']] ?? []):[];
            if (!$current) $row['description']='';
            $row['can_attach']=$current && $canUpdate && $o->ownSession && in_array('comment',$this->actions($row),true);
            $row['actions']=$canUpdate ? $this->actions($row) : [];
            $row['overdue']=$row['due_date'] && $row['due_date']<SchoolOperations::today()
                && !in_array($row['stage'],['declined','completed','withdrawn'],true);
        }
        unset($row);
        return ['items'=>$rows,'recipients'=>$this->recipients(),'me'=>$o->user,'create'=>$this->permission('create')];
    }

    public function create(array $input): array
    {
        $o=$this->o;
        if (!$this->permission('view') || !$this->permission('create')) SchoolOperations::deny();
        $id=$input['recipient'] ?? null;
        $direction=$id===$o->user?'personal':null;
        if (!$direction) foreach ($this->recipients() as $person) if ($person['id']===$id) $direction=$person['direction'];
        if (!$direction || $direction!==($input['direction'] ?? null)) SchoolOperations::deny('Pick a direct report, a supervisor, or a colleague with the same supervisor.');
        $title=SchoolOperations::text($input,'title',160);
        $description=SchoolOperations::text($input,'description',5000,false);
        $priority=$input['priority'] ?? 'medium';
        $due=SchoolOrganisation::date($input['due_date'] ?? null);
        if (!in_array($priority,['low','medium','high'],true) || !$due) throw new DomainException('Select a priority and a due date.',422);
        $parent=$input['parent_task'] ?? null;
        if ($parent!==null) {
            $source=$this->item($parent);
            if (!$this->related($source) || (int)$source['recipient']!==$o->user || !in_array($source['stage'],['open','in_progress'],true)
                || !in_array($direction,['request','assignment'],true)) SchoolOperations::deny();
        }
        $meeting=$input['meeting_key'] ?? null;
        if ($meeting!==null && (!is_string($meeting) || !$o->rows(
            'SELECT 1 FROM school_meetings WHERE school_id=? AND meeting_key=? AND creator=? AND cancelled=0',[$o->school,$meeting,$o->user]))) SchoolOperations::deny();
        $stage=in_array($direction,['request','collaboration'],true)?'requested':'open';
        $o->write("INSERT INTO tasks (school_id,task_code,title,description,priority,due_date,status,created_by)
            VALUES (?,?,?,?,?,?,'pending',?)",[$o->school,substr(bin2hex(random_bytes(7)),0,13),$title,$description,$priority,$due,$o->user]);
        $task=(int)$o->db->lastInsertId();
        $o->write('INSERT INTO school_work_links (task_id,school_id,recipient,direction,stage,parent_task,meeting_key,revision,updated_on)
            VALUES (?,?,?,?,?,?,?,1,?)',[$task,$o->school,$id,$direction,$stage,$parent,$meeting,gmdate('Y-m-d H:i:s')]);
        $o->notify($id,'New '.$direction,'Open Tasks to review the details and due date.');
        $o->event('work.'.$direction,(string)$task,['recipient'=>$id]);
        return ['id'=>$task,'stage'=>$stage];
    }

    public function item(mixed $id): array
    {
        $o=$this->o;
        if (!is_int($id) || !$this->permission('view')) SchoolOperations::deny();
        $row=$o->rows('SELECT t.created_by,w.* FROM tasks t JOIN school_work_links w ON t.id=w.task_id AND t.school_id=w.school_id
            WHERE t.school_id=? AND t.id=? AND (t.created_by=? OR w.recipient=?)',[$o->school,$id,$o->user,$o->user]);
        return $row[0] ?? throw new DomainException('Task unavailable.',404);
    }

    /** Assignment authority is re-evaluated even after the task has been accepted. */
    private function related(array $row): bool
    {
        $o=$this->o;
        $creator=(int)$row['created_by'];
        $to=(int)$row['recipient'];
        try {
            $o->employee($creator);
            $o->employee($to);
            if ($row['direction']!=='personal' && !SchoolRolePolicy::includes($o,$row['direction']==='assignment'?'work.assign':'work.request',$creator,$to)) return false;
            $head=$o->manager($creator);
            return match($row['direction']) {
                'assignment'=>$o->manager($to)===$creator && $o->decision('work.assign',$creator)!=='Blocked',
                'request'=>$head===$to && $o->decision('work.request',$creator)!=='Blocked',
                'personal'=>$creator===$to,
                'collaboration'=>$head && $head===$o->manager($to) && $o->decision('work.request',$creator)!=='Blocked',
                default=>false,
            };
        } catch (DomainException) { return false; }
    }

    public function attach(array $data): array
    {
        $o=$this->o;
        if (!$o->ownSession || !$this->permission('update')) SchoolOperations::deny();
        $task=filter_var($data['task'] ?? null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        $item=$this->item($task);
        if (!$this->related($item)) SchoolOperations::deny();
        require_once __DIR__.'/LearningPdf.php';
        require_once __DIR__.'/ModuleScanner.php';
        [$bytes,$label,$digest]=LearningPdf::document();
        $previous=$o->rows('SELECT file_key FROM school_task_evidence WHERE school_id=? AND task_id=? AND author=? AND content_digest=?',
            [$o->school,$task,$o->user,$digest]);
        if ($previous) return $previous[0]+['replayed'=>true];
        if (!in_array('comment',$this->actions($item),true)) SchoolOperations::deny();
        if ((int)$item['revision']!==filter_var($data['revision'] ?? null,FILTER_VALIDATE_INT)) {
            throw new DomainException('Task changed. Refresh before attaching evidence.',409);
        }
        $used=$o->rows('SELECT SUM(bytes) AS total,SUM(CASE WHEN task_id=? THEN 1 ELSE 0 END) AS files FROM school_task_evidence WHERE school_id=?',
            [$task,$o->school])[0];
        if ((int)$used['files']>=10 || ((int)$used['total']+strlen($bytes))>5368709120) {
            throw new DomainException('Task evidence is full. Each task allows ten PDFs and each school has 5 GB for task evidence.',413);
        }
        ModuleScanner::verify($_FILES['file']['tmp_name']);
        $key=bin2hex(random_bytes(16));
        $o->write("INSERT INTO school_task_evidence(file_key,school_id,task_id,author,content_digest,label,bytes,body,created_on)
            VALUES (?,?,?,?,?,?,?,?,?)",[$key,$o->school,$task,$o->user,$digest,$label,strlen($bytes),$bytes,gmdate('Y-m-d H:i:s')]);
        $this->update(['task'=>$task,'revision'=>(int)$item['revision'],'action'=>'comment','comment'=>'Attached '.$label]);
        $o->event('work.attachment',(string)$task,['file'=>$key]);
        return ['file_key'=>$key,'replayed'=>false];
    }

    public function download(array $input): never
    {
        $o=$this->o;
        if (!$o->ownSession) SchoolOperations::deny();
        $key=SchoolOperations::text($input,'file',32);
        if (!preg_match('/\A[a-f0-9]{32}\z/',$key)) SchoolOperations::deny();
        $target=$o->rows('SELECT task_id FROM school_task_evidence WHERE file_key=? AND school_id=?',[$key,$o->school]);
        if (!$target) throw new DomainException('Document unavailable.',404);
        $task=$this->item((int)$target[0]['task_id']);
        if (!$this->related($task)) SchoolOperations::deny();
        $file=$o->rows('SELECT body,label,content_digest FROM school_task_evidence WHERE file_key=? AND school_id=? AND task_id=?',
            [$key,$o->school,$task['task_id']])[0] ?? null;
        if (!$file || !hash_equals($file['content_digest'],hash('sha256',$file['body']))) throw new DomainException('Document unavailable.',404);
        require_once __DIR__.'/LearningPdf.php';
        LearningPdf::download($file['body'],$file['label']);
    }

    private function actions(array $row): array
    {
        $responsible=(int)$row['recipient']===$this->o->user;
        $creator=(int)$row['created_by']===$this->o->user;
        $stage=$row['stage'];
        if (in_array($stage,['completed','declined','withdrawn'],true)) return [];
        if (!$this->related($row)) return $creator ? ['withdraw'] : [];
        $actions=['comment'];
        if ($creator && in_array($stage,['requested','clarify','open'],true)) $actions[]='withdraw';
        if ($creator && $stage==='clarify') $actions[]='resubmit';
        if ($responsible && $stage==='requested') {
            // Only the current supervisor or peer may accept a pending handoff.
            $manager=$this->o->manager((int)$row['created_by']);
            if ($row['direction']==='request' ? $manager===$this->o->user : ($manager && $manager===$this->o->manager($this->o->user))) {
                array_push($actions,'accept','clarify','decline');
            }
        }
        if ($responsible && $stage==='open') $actions[]='start';
        if ($responsible && in_array($stage,['open','in_progress'],true)) $actions[]='submit';
        if ($creator && $stage==='review') array_push($actions,'approve','return');
        return $actions;
    }

    public function update(array $input): array
    {
        $o=$this->o;
        if (!$this->permission('update')) SchoolOperations::deny();
        $task=$input['task'] ?? null;
        $row=$this->item($task);
        if (($input['revision'] ?? null)!==(int)$row['revision']) throw new DomainException('Task changed. Refresh and review the latest version.',409);
        $action=$input['action'] ?? null;
        if (!in_array($action,$this->actions($row),true)) SchoolOperations::deny();
        $comment=SchoolOperations::text($input,'comment',2000,in_array($action,['submit','decline','return','comment','clarify','resubmit'],true));
        $stage=match($action) {
            'accept'=>'open','start','return'=>'in_progress','withdraw'=>'withdrawn','resubmit'=>'requested',
            'submit'=>$row['direction']==='personal'?'completed':'review','approve'=>'completed',
            'decline'=>'declined','clarify'=>'clarify','comment'=>$row['stage']
        };
        $status=match($stage){'completed','declined','withdrawn'=>'completed','in_progress','review'=>'in_progress',default=>'pending'};
        $now=gmdate('Y-m-d H:i:s');
        $changed=$o->write('UPDATE school_work_links SET stage=?,revision=revision+1,updated_on=? WHERE school_id=? AND task_id=? AND revision=?',
            [$stage,$now,$o->school,$task,$row['revision']]);
        if (!$changed) throw new DomainException('Task changed. Refresh the page.',409);
        $o->write('UPDATE tasks SET status=? WHERE school_id=? AND id=?',[$status,$o->school,$task]);
        $o->write('INSERT INTO school_work_notes (note_key,school_id,task_id,author,action_name,comment,created_on) VALUES (?,?,?,?,?,?,?)',
            [bin2hex(random_bytes(16)),$o->school,$task,$o->user,$action,$comment,$now]);
        $peer=(int)$row['created_by']===$o->user?(int)$row['recipient']:(int)$row['created_by'];
        $o->notify($peer,'Task updated','Open Tasks to review new activity.');
        $o->event('work.'.$action,(string)$task);
        return ['stage'=>$stage];
    }
}
