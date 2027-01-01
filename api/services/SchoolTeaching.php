<?php
declare(strict_types=1);
require_once __DIR__.'/SchoolMeetings.php';
require_once __DIR__.'/AcademicWorkspaceAccess.php';

final class SchoolTeaching
{
    public function __construct(private SchoolOperations $o) {}

    public function roster(array $filter): array
    {
        $o=$this->o;
        $access=new AcademicWorkspaceAccess($o->db);
        $a=$o->actor;
        if (!in_array($o->role,['owner','admin','master','teacher'],true)) SchoolOperations::deny();
        $access->requirePermission($a,'classes.view');
        $access->requirePermission($a,'students.view');
        $group=$access->group($a,$filter['class_code']??null);
        $subject=$access->subject($a,$group['id'],$filter['subject_code']??null);
        if (!$access->canManage($a,$group,$subject)) SchoolOperations::deny();
        $members=(new SchoolMeetings($o))->contacts();
        $rows=$o->rows("SELECT s.id,s.student_code,s.first_name,s.last_name,s.user_id,p.user_id AS guardian
            FROM students s JOIN classes c ON c.id=s.class_id AND c.school_id=s.school_id AND c.status='active'
            LEFT JOIN student_parents sp ON sp.student_id=s.id
            LEFT JOIN parents p ON p.id=sp.parent_id AND p.school_id=s.school_id AND p.status='active'
            WHERE s.school_id=? AND s.class_id=? AND s.status='active' ORDER BY s.last_name,s.first_name,s.id,p.id",
            [$o->school,$group['id']]);
        $people=[];
        foreach ($rows as $row) {
            $id=(int)$row['id'];
            $people[$id]??=['id'=>$id,'student_code'=>$row['student_code'],
                'name'=>trim($row['first_name'].' '.$row['last_name']),'guardians'=>[],
                'account'=>$members[$row['user_id']]??null];
            $guardian=$members[$row['guardian']]??null;
            if ($guardian && !in_array($guardian,$people[$id]['guardians'],true)) $people[$id]['guardians'][]=$guardian;
        }
        $writable=$o->ownSession && ($a['school_access_level']??'view')!=='view';
        return ['items'=>array_values($people),'school'=>$o->school,
            'can_meet'=>$writable && $o->allows('meeting.organise'),
            'can_write'=>$writable && $o->allows('messages.internal')];
    }
}
