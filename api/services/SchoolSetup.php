<?php
declare(strict_types=1);
require_once __DIR__.'/SchoolInvitations.php';
require_once __DIR__.'/SchoolInviteRoles.php';
require_once __DIR__.'/SchoolSender.php';
require_once __DIR__.'/SchoolGovernanceStore.php';
require_once __DIR__.'/SchoolOrganisation.php';
require_once __DIR__.'/CoreAccount.php';
require_once __DIR__.'/ContactSyncService.php';

final class SchoolSetup
{
    public const LINKABLE=CoreAccount::RECORDS;

    public function __construct(private SchoolOperations $ops) {}

    public function progress(): array
    {
        $o=$this->ops;
        if (!$o->owner && (!$o->ownSession || !in_array($o->role,['admin','master'],true))) SchoolOperations::deny();
        $s=$o->school;
        $school=$o->rows('SELECT name,school_type,phone,email,address,city,province FROM schools WHERE id=?',[$s])[0];
        $policy=SchoolGovernanceStore::config($s);
        $count=fn(string $sql)=> (int)$o->rows('SELECT COUNT(*) AS n FROM '.$sql,[$s])[0]['n'];
        $teachers=$count("teachers WHERE school_id=? AND status='active'");
        $classes=$count("classes WHERE school_id=? AND status='active'");
        $subjects=$count('subjects WHERE school_id=?');
        $linked=$count("students s JOIN classes c ON c.id=s.class_id AND c.school_id=s.school_id AND c.status='active'
            WHERE s.school_id=? AND s.status='active'");
        $learners=$count("students WHERE school_id=? AND status='active'");
        $covered=$count("classes c WHERE c.school_id=? AND c.status='active' AND EXISTS
            (SELECT 1 FROM teachers t WHERE t.school_id=c.school_id AND t.status='active' AND
            (t.id=c.class_teacher_id OR EXISTS (SELECT 1 FROM teacher_classes tc WHERE tc.class_id=c.id AND tc.teacher_id=t.id)))");
        $families=$count("students s WHERE s.school_id=? AND s.status='active' AND EXISTS
            (SELECT 1 FROM student_parents sp JOIN parents p ON p.id=sp.parent_id WHERE p.school_id=s.school_id
            AND p.status='active' AND sp.student_id=s.id)");
        $scheduled=$count('timetables WHERE school_id=?');
        $today=SchoolOperations::today();
        $year=(int)substr($today,0,4)+(int)(substr($today,5,2)==='12');
        $periods=(int)$o->rows('SELECT COUNT(*) n FROM academic_periods WHERE school_id=? AND academic_year=?',[$s,$year])[0]['n'];
        $expected=in_array($school['school_type'],['university','college'],true)?2:4;
        $employees=$o->directory(SchoolOperations::EMPLOYEES);
        $reports=array_column(array_filter($employees,static fn($p)=>$p['role']!=='owner'),'id');
        $o->preload(array_column($employees,'id'));
        $supervised=count(array_filter($reports,fn($id)=>$o->manager((int)$id)!==null));
        $total=count($reports);
        $steps=[];
        $add=static function(string $label,string $detail,bool $done,string $path,bool $optional=false) use (&$steps): void {
            $steps[]=compact('label','detail','done','path','optional');
        };
        $add('Confirm school details','School type, address and contact information',count(array_filter($school,fn($v)=>trim((string)$v)!==''))===count($school),'/settings?tab=school');
        $add('Confirm the academic calendar',"$periods of $expected periods saved for $year",$periods===$expected,'/settings?tab=school&focus=calendar');
        $add('Review permissions and deletion approvals','Keep existing approval safeguards',!empty($policy['permissions_reviewed_at']) && !empty($policy['deletion_approver_role']),'/settings?tab=approvals');
        $add('Add teachers',"$teachers active teachers",$teachers>0,'/teachers');
        $add('Set reporting lines',"$supervised of $total staff linked to a supervisor",$supervised===$total,'/organisation',$total===0);
        $add('Set up classes and grades',"$classes active classes",$classes>0,'/classes');
        $add('Add subjects',"$subjects subjects",$subjects>0,'/subjects');
        $add('Assign teachers',"$covered of $classes classes covered",$classes>0 && $classes===$covered,'/classes');
        $add('Import or enrol learners',"$linked of $learners placed in an active class",$learners>0 && $linked===$learners,'/students');
        $add('Link parents and guardians',"$families of $learners learners linked",$learners>0 && $families===$learners,'/parents',true);
        $add('Schedule classes',"$scheduled timetable entries",$scheduled>0,'/timetable');
        $reviewed=$o->rows('SELECT 1 FROM school_contact_choices WHERE school_id=? AND user_id=?',[$o->school,$o->user]);
        $add('Review communication preferences','Review your contact choices. External delivery stays disabled.',(bool)$reviewed,'/communications-centre',true);
        $ready=!array_filter($steps,fn($row)=>!$row['done']&&!$row['optional']);
        $result=['school'=>$school['name'],'steps'=>$steps,'ready'=>$ready];
        if ($o->owner) {
            $sender=SchoolSender::choice($o);
            $result['sender']=$sender;
            $result['sender_status']=!$sender?'choose':($ready?'awaiting_provider':'awaiting_setup');
        }
        return $result;
    }

    private function roles(): array
    {
        $this->ops->need('people.create');
        $this->ops->requireWrite();
        return $this->ops->owner?['teacher','staff','parent','student','driver','admin']:['teacher','staff','parent','student','driver'];
    }

    public function directory(): array
    {
        $o=$this->ops;
        $roles=$this->roles();
        $where=$o->owner ? '' : ' AND i.inviter_id=?';
        $args=$o->owner ? [$o->school] : [$o->school,$o->user];
        $pending=$o->rows("SELECT l.request_key,l.confirmation_name,l.appointment_title,l.appointment_unit,i.role_name,i.email,i.expires_at FROM school_join_links l
            JOIN school_invitations i ON i.token_hash=l.token_hash AND i.school_id=l.school_id
            WHERE l.school_id=? AND i.accepted_at IS NULL AND i.expires_at>NOW() $where ORDER BY i.created_at DESC",$args);
        $staff=$o->owner ? (new SchoolOrganisation($o))->employees() : [];
        return compact('roles','pending','staff')+['extras'=>SchoolInviteRoles::available($o),'owner'=>$o->owner,'titles'=>$o->owner?SchoolOperations::POSITIONS:[]];
    }

    /** Re-evaluate the exact school defaults both before issuing and before accepting an appointment. */
    private function appointment(array $input,string $role,string $email):array
    {
        $o=$this->ops;
        $title=SchoolOperations::text($input,'title',60,false);
        $unit=SchoolOperations::text($input,'unit',100,false);
        $supervisor=$input['supervisor']??null;
        $assigned=$title!=='' || $unit!=='' || $supervisor!==null;
        if ($assigned && (!$o->owner || !in_array($role,SchoolOperations::EMPLOYEES,true))) SchoolOperations::deny();
        if ($title!=='' && !in_array($title,SchoolOperations::POSITIONS,true)) {
            throw new DomainException('Select an available position. Additional titles can be assigned after joining.',422);
        }
        if ($title==='' && $assigned) throw new DomainException('Select a position when assigning a department or supervisor.',422);
        $manager=null;
        if ($supervisor!==null) {
            if (!is_int($supervisor) || $supervisor<=0) SchoolOperations::deny();
            $o->employee($supervisor);
            $p=$o->position($supervisor);
            $entry=$o->directory(SchoolOperations::EMPLOYEES,[$supervisor])[0]??null;
            if (!$entry || ($p && !$p['active'])) throw new DomainException('Choose a current supervisor.',409);
            $manager=trim($entry['first_name'].' '.$entry['last_name']);
        }
        $defaults=$o->prospectiveAccess($role,$title,$unit);
        $review=$assigned ? hash('sha256',json_encode([$o->school,$o->user,$email,$role,$title,$unit,$supervisor,
            $manager,array_keys($defaults)],JSON_THROW_ON_ERROR)):null;
        return compact('title','unit','supervisor','manager','review')+['defaults'=>array_values($defaults)];
    }

    public function prepare(array $input): array
    {
        $o=$this->ops;
        $role=$input['role'] ?? null;
        if (!in_array($role,$this->roles(),true) || empty($o->actor['central_login']['sub'])) SchoolOperations::deny('Use your verified school account and an authorised role.');
        $email=is_string($input['email'] ?? null) ? strtolower(trim($input['email'])) : '';
        if (!filter_var($email,FILTER_VALIDATE_EMAIL) || strlen($email)>254) throw new DomainException('Enter a valid email address.',422);
        $extras=SchoolInviteRoles::select($o,$role,$input['extra_roles']??[]);
        $matches=$o->rows('SELECT u.id FROM users u WHERE u.email=? AND (u.school_id=? OR EXISTS
            (SELECT 1 FROM user_school_access a WHERE a.user_id=u.id AND a.school_id=?))',[$email,$o->school,$o->school]);
        $existing=null;
        if ($matches) {
            $existing=(int)$matches[0]['id'];
            $authority=AuthMiddleware::schoolAuthority($existing,$o->school,true,true);
            if (!$extras || count($matches)!==1 || $existing===$o->user || !$authority || $authority['role']!==$role || $authority['access_level']==='view'
                || !empty($input['title']) || !empty($input['supervisor']) || !empty($input['unit']))
                throw new DomainException('This person already belongs to the school. Review their existing membership.',409);
            $assigned=array_column($o->rows('SELECT r.role_code FROM user_school_custom_roles a JOIN school_custom_roles r ON r.id=a.role_id WHERE a.user_id=? AND a.school_id=?',[$existing,$o->school]),'role_code');
            if (array_intersect($assigned,array_column($extras,'code'))) throw new DomainException('Remove roles already assigned to this person.',409);
        }
        $choices=[];
        if (!$existing && $o->owner && isset(self::LINKABLE[$role])) {
            $table=self::LINKABLE[$role];
            $state=CoreAccount::stateColumn($role);
            $choices=$o->rows("SELECT id,first_name,last_name FROM $table WHERE school_id=? AND email=? AND user_id IS NULL AND $state='active'",[$o->school,$email]);
        }
        $roles_review=$extras?hash('sha256',json_encode([$o->school,$email,$role,$existing,$extras],JSON_THROW_ON_ERROR)):null;
        return compact('email','role','choices','extras','roles_review')+['extension'=>$existing!==null]+['appointment'=>$this->appointment($input,$role,$email)];
    }

    public function invite(array $input): array
    {
        $o=$this->ops;
        $preview=$this->prepare($input);
        ['email'=>$email,'role'=>$role,'choices'=>$choices,'appointment'=>$offer]=$preview;
        if (($input['roles_review']??null)!==$preview['roles_review']) throw new DomainException('Roles changed. Review the invitation again.',409);
        $name=trim(is_string($input['name'] ?? null)?$input['name']:'');
        if ($name==='' || mb_strlen($name)>120 || ($input['reviewed'] ?? false)!==true) throw new DomainException('Check the name and confirm the invitation.',422);
        $record=$input['record'] ?? null;
        if ($record!==null && (!is_int($record) || !in_array($record,array_map('intval',array_column($choices,'id')),true))) SchoolOperations::deny();
        if (($input['appointment_review']??null)!==$offer['review']) {
            throw new DomainException('The appointment or its permissions changed. Review it again before inviting.',409);
        }
        if ($o->rows('SELECT 1 FROM school_invitations WHERE school_id=? AND email=? AND expires_at>NOW() AND accepted_at IS NULL',[$o->school,$email])) {
            throw new DomainException('A pending invitation already exists. Cancel it or wait for expiry.',409);
        }
        $invite=SchoolInvitations::issue($o->db,$o->school,$o->user,$email,$role,true);
        $key=bin2hex(random_bytes(16));
        $o->write('INSERT INTO school_join_links (request_key,token_hash,school_id,school_record,supervisor_id,confirmation_name,
            appointment_title,appointment_unit,appointment_review) VALUES (?,?,?,?,?,?,?,?,?)',
            [$key,hash('sha256',$invite['token']),$o->school,$record,$offer['supervisor'],$name,
            $offer['title']===''?null:$offer['title'],$offer['unit'],$offer['review']]);
        $existing=null;
        if ($preview['extension']) {
            $accounts=$o->rows('SELECT id FROM users WHERE email=? FOR UPDATE',[$email]);
            if (count($accounts)!==1) throw new DomainException('Review the account again.',409);
            $existing=(int)$accounts[0]['id'];
            if ($preview['roles_review']!==hash('sha256',json_encode([$o->school,$email,$role,$existing,$preview['extras']],JSON_THROW_ON_ERROR)))
                throw new DomainException('Review the account again.',409);
        }
        $o->write("INSERT INTO school_invite_options(token_hash,school_id,role_snapshot,existing_user,delivery_state) VALUES(?,?,?,?,'held')",
            [hash('sha256',$invite['token']),$o->school,json_encode($preview['extras'],JSON_THROW_ON_ERROR),$existing]);
        $o->event('membership.invited',$key,['role'=>$role]);
        return ['fragment'=>$invite['token'],'request_key'=>$key];
    }

    public function cancel(array $input): array
    {
        $o=$this->ops;
        $this->roles();
        $key=$input['request_key'] ?? '';
        if (!is_string($key) || !preg_match('/^[a-f0-9]{32}$/D',$key)) SchoolOperations::deny();
        $changed=$o->write('UPDATE school_invitations SET expires_at=NOW() WHERE school_id=? AND (inviter_id=? OR ?=1)
            AND token_hash IN (SELECT token_hash FROM school_join_links WHERE school_id=? AND request_key=?)
            AND accepted_at IS NULL AND expires_at>NOW()',[$o->school,$o->user,(int)$o->owner,$o->school,$key]);
        if (!$changed) throw new DomainException('The invitation is no longer pending.',409);
        $o->event('membership.invitation_cancelled',$key);
        return ['cancelled'=>true];
    }

    public static function bind(PDO $db,int $user,int $school,array $invite,array $link): void
    {
        $role=$invite['role_name'];
        if ($link['school_record']!==null) {
            $table=self::LINKABLE[$role] ?? throw new DomainException('invitation_invalid');
            $state=CoreAccount::stateColumn($role);
            $update=$db->prepare("UPDATE $table SET user_id=? WHERE id=? AND school_id=? AND user_id IS NULL AND $state='active' AND email=?");
            $update->execute([$user,$link['school_record'],$school,$invite['email']]);
            if ($update->rowCount()!==1) throw new DomainException('invitation_membership_requires_review');
            (new ContactSyncService($db))->syncSourceRecord($school,(int)$invite['inviter_id'],$role,(int)$link['school_record']);
        }
        if ($link['appointment_title']!==null || $link['supervisor_id']!==null) {
            $inviter=(int)$invite['inviter_id'];
            $owner=SchoolOperations::forActor(['school_id'=>$school,'user_id'=>$inviter,'role'=>'owner']);
            if (!$owner?->owner || $user===(int)$link['supervisor_id'] || !$link['appointment_review']) {
                throw new DomainException('invitation_membership_requires_review');
            }
            try {
                $appointment=(new self($owner))->appointment(['title'=>$link['appointment_title'],'unit'=>$link['appointment_unit'],
                    'supervisor'=>$link['supervisor_id']===null?null:(int)$link['supervisor_id']],$role,$invite['email']);
            } catch (DomainException) {
                throw new DomainException('invitation_membership_requires_review');
            }
            if ($appointment['review']!==$link['appointment_review']) throw new DomainException('invitation_membership_requires_review');
            $owner->write("INSERT INTO school_positions(school_id,user_id,supervisor_id,titles,unit,starts_on,changed_by) VALUES (?,?,?,?,?,?,?)",
                [$school,$user,$link['supervisor_id'],json_encode([$appointment['title']],JSON_THROW_ON_ERROR),$appointment['unit'],
                SchoolOperations::today(),$inviter]);
            $owner->event('position.joined',(string)$user,['title'=>$appointment['title'],'supervisor'=>$link['supervisor_id']]);
        }
    }
}
