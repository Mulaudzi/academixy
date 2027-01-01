<?php
declare(strict_types=1);

/** School-scoped capabilities supplement the existing subject/class and record checks.
 * One instance per operation. No access decisions are stored in the session. */
final class SchoolOperations
{
    public const EMPLOYEES = ['owner','master','admin','teacher','staff','driver'];
    public const POSITIONS = ['Principal','Deputy principal','Department head','Grade head','Teacher','Assistant teacher',
        'HR manager','HR officer','Administration manager','Receptionist','Operations manager','Driver','Support staff'];
    public const ABILITIES = [
        'attendance.create'=>'Record attendance for authorised classes',
        'attendance.update'=>'Correct attendance for authorised classes',
        'people.create'=>'Create school users',
        'people.restore'=>'Restore inactive directory records within existing edit permissions',
        'staff.profiles'=>'Read employment profiles',
        'staff.documents'=>'Manage shared employment PDFs with profile access',
        'audit.view'=>'Read the school audit trail',
        'audit.export'=>'Export the school audit trail',
        'work.assign'=>'Assign work to direct reports',
        'work.request'=>'Make requests to a supervisor',
        'work.report'=>'Report on direct reports',
        'meeting.organise'=>'Schedule meetings',
        'messages.internal'=>'Compose internal notices',
        'messages.bulk'=>'Address the whole school',
        'messages.external'=>'Prepare SMS and email drafts',
        'messages.approve'=>'Approve external drafts',
        'messages.send'=>'Release an approved message when delivery is enabled',
        'messages.report'=>'See school delivery summaries',
        'operations.report'=>'Read the school operations summary',
        'assessment.evidence'=>'Review learner responses in reports',
        'assessment.keys'=>'Include answer keys in private marking copies',
        'credits.purchase'=>'Buy communication credits',
        'materials.share'=>'Share classroom materials',
        'assessment.draft'=>'Prepare assessments with AI',
        'assessment.mark'=>'Suggest marks with AI',
        'academic.export'=>'Export academic evidence',
    ];
    // Never let a delegate create other delegates, financial buyers or audit viewers.
    public const DELEGABLE = ['attendance.create','attendance.update','work.assign','work.request','work.report','meeting.organise','messages.internal',
        'messages.external','materials.share','assessment.draft','assessment.mark','academic.export'];
    /** Existing school actions may be narrowed by the owner. They cannot be
     * granted here, and checking them cannot widen a relationship or a role.
     * Task updates have a legacy "edit" spelling, normalised in restricted(). */
    public const RESTRICT = [
        'admissions.create','admissions.update','admissions.delete','admissions.enroll',
        'students.view','students.create','students.update','students.delete',
        'teachers.create','teachers.update','teachers.delete',
        'parents.create','parents.update','parents.delete',
        'drivers.create','drivers.update','drivers.delete',
        'staff.create','staff.update','staff.delete',
        'classes.create','classes.update','classes.delete',
        'subjects.create','subjects.update','subjects.delete',
        'timetable.create','timetable.update','timetable.delete',
        'attendance.delete','exams.create','exams.update','exams.delete',
        'grades.create','grades.update','grades.delete',
        'assignments.create','assignments.update','assignments.delete','assignments.grade',
        'library.create','library.update','library.delete','library.issue','library.return',
        'rooms.create','rooms.update','rooms.delete',
        'events.create','events.update','events.delete',
        'discipline.create','discipline.update','discipline.delete','discipline.resolve','discipline.notify',
        'health.create','health.update','health.delete',
        'alumni.create','alumni.update','alumni.delete',
        'transport.create','transport.update','transport.delete','transport.assign',
        'uploads.create','uploads.delete','users.edit','users.delete','settings.update',
        'tasks.create','tasks.update','tasks.delete','chat.send','assist.suggest',
        'templates.create','templates.update','templates.delete',
    ];
    public const ACADEMIC = ['attendance.create','attendance.update','assessment.keys','assessment.evidence','materials.share','assessment.draft','assessment.mark','academic.export'];
    private const SENSITIVE = ['people.create','people.restore','staff.profiles','staff.documents','audit.view','audit.export','credits.purchase',
        'messages.approve','messages.bulk','messages.report','messages.send','operations.report','assessment.keys','assessment.evidence'];
    public readonly int $school;
    public readonly int $user;
    public readonly bool $owner;
    public readonly bool $ownSession;
    public readonly string $role;
    private array $rules = [];
    private array $members = [];
    private array $positions = [];
    private ?array $schoolPolicy = null;
    private ?array $defaults = null;

    public function __construct(public readonly PDO $db, public readonly array $actor)
    {
        $this->school = (int)($actor['school_id'] ?? 0);
        $this->user = (int)($actor['user_id'] ?? 0);
        $this->ownSession = !isset($actor['school_role_test']) && !isset($actor['impersonated_by']) && !isset($actor['impersonation']);
        if (!$this->school || !$this->user || isset($actor['impersonated_by']) || isset($actor['impersonation'])) self::deny();
        $actual = $this->member($this->user);
        $this->role = $actual['role'];
        if (isset($actor['owner_school_workspace'])) {
            if (!in_array($this->role,['owner','admin'],true) || $actor['role']!=='admin') self::deny();
        } elseif ($this->role !== ($actor['role'] ?? null)) self::deny();
        $this->owner = $this->ownSession && $this->role==='owner' && $actual['access_level']!=='view';
    }

    /** Only configured schools get the new workspace. Membership, release and
     * other protective checks remain in force even if the pilot is paused. */
    public static function workspaceEnabled(PDO $db,int $school):bool
    {
        $list=getenv('ACADEMIXY_SCHOOL_OPERATIONS_CODES');
        if ($school<1 || !is_string($list) || $list==='' || strlen($list)>16384) return false;
        $codes=array_map('trim',explode(',',$list));
        foreach ($codes as $code) if (!preg_match('/\A[a-zA-Z0-9]{13}\z/',$code)) return false;
        $query=$db->prepare("SELECT school_code FROM schools WHERE id=? AND status='active'");
        $query->execute([$school]);
        return in_array($query->fetchColumn(),$codes,true);
    }

    public static function deny(string $message='You do not have access to this action.'): never
    {
        throw new DomainException($message,403);
    }

    public function rows(string $sql, array $args=[]): array
    {
        $stmt=$this->db->prepare($sql);
        $stmt->execute($args);
        return $stmt->fetchAll(PDO::FETCH_ASSOC);
    }

    public function write(string $sql,array $args): int
    {
        $stmt=$this->db->prepare($sql);
        $stmt->execute($args);
        return $stmt->rowCount();
    }

    public function member(int $id): array
    {
        if (isset($this->members[$id])) return $this->members[$id];
        $member=AuthMiddleware::schoolAuthority($id,$this->school,false,true);
        if (!$member || $member['role']==='developer') self::deny('Active school membership required.');
        return $this->members[$id]=$member;
    }

    public function directory(array $roles,?array $ids=null): array
    {
        $list=AuthMiddleware::activeDirectory($this->school,$roles,$ids);
        foreach ($list as $person) {
            $this->members[$person['id']] ??= ['role'=>$person['role'],'access_level'=>$person['access_level']];
        }
        return $list;
    }

    public function requireWrite(): void
    {
        if (($this->actor['school_access_level'] ?? 'view')==='view' || $this->member($this->user)['access_level']==='view') self::deny('This membership is read only.');
    }

    public function employee(int $id): void
    {
        if (!in_array($this->member($id)['role'],self::EMPLOYEES,true)) self::deny('An active staff member is required.');
    }

    public static function today(): string
    {
        return (new DateTimeImmutable('now',new DateTimeZone('Africa/Johannesburg')))->format('Y-m-d');
    }

    public function position(int $id): array
    {
        if (array_key_exists($id,$this->positions)) return $this->positions[$id];
        $p=$this->rows('SELECT * FROM school_positions WHERE school_id=? AND user_id=?',[$this->school,$id])[0] ?? [];
        if ($p) {
            $p['titles']=json_decode($p['titles'],true,8,JSON_THROW_ON_ERROR);
            $p['active']=$p['starts_on']<=self::today() && (!$p['ends_on'] || $p['ends_on']>=self::today());
        }
        return $this->positions[$id]=$p;
    }

    public function manager(int $id): ?int
    {
        $p=$this->position($id);
        if (empty($p['active']) || !$p['supervisor_id']) return null;
        $manager=(int)$p['supervisor_id'];
        try { $this->employee($manager); } catch (DomainException) { return null; }
        $parent=$this->position($manager);
        return $parent && !$parent['active'] ? null : $manager;
    }

    public function rules(int $id): array
    {
        return $this->rules[$id] ??= array_column($this->rows(
            'SELECT * FROM school_access_rules WHERE school_id=? AND user_id=? AND (expires_on IS NULL OR expires_on>=?)',
            [$this->school,$id,self::today()]),null,'ability');
    }

    /** Only used for already-authorised staff directories, never to expand membership. */
    public function preload(array $ids): void
    {
        foreach (array_chunk($ids,250) as $batch) {
            $in=implode(',',array_fill(0,count($batch),'?'));
            foreach ($batch as $id) {
                $this->positions[$id]=[];
                $this->rules[$id]=[];
            }
            foreach ($this->rows("SELECT * FROM school_positions WHERE school_id=? AND user_id IN ($in)",[$this->school,...$batch]) as $p) {
                $p['titles']=json_decode($p['titles'],true,8,JSON_THROW_ON_ERROR);
                $p['active']=$p['starts_on']<=self::today() && (!$p['ends_on'] || $p['ends_on']>=self::today());
                $this->positions[$p['user_id']]=$p;
            }
            foreach ($this->rows("SELECT * FROM school_access_rules WHERE school_id=? AND user_id IN ($in)
                AND (expires_on IS NULL OR expires_on>=?)",[$this->school,...$batch,self::today()]) as $row) {
                $this->rules[$row['user_id']][$row['ability']]=$row;
            }
        }
    }

    /** Match the exact title and unit of one active appointment. This never changes the record query. */
    public function positionRules():array
    {
        return $this->defaults ??= $this->rows('SELECT audience,title,unit,ability,effect,expires_on FROM school_position_rules
            WHERE school_id=? AND (expires_on IS NULL OR expires_on>=?) ORDER BY title,unit,ability',[$this->school,self::today()]);
    }

    /** Predict without writes. The school and the member directory are immutable for this comparison. */
    public function projectRule(array $rule):self
    {
        $other=clone $this;
        $other->defaults=array_values(array_filter($this->positionRules(),static fn($row)=>
            $row['audience']!==$rule['audience'] || $row['ability']!==$rule['ability']));
        if ($rule['effect']!=='reset') $other->defaults[]=$rule;
        return $other;
    }

    public static function memberOf(array $position,array $rule):bool
    {
        return !empty($position['active']) && in_array($rule['title'],$position['titles'],true)
            && ($rule['unit']==='' || $position['unit']===$rule['unit']);
    }

    public function inDelegation(int $id,int $manager,array $permission):bool
    {
        return $this->manager($id)===$manager && (($permission['unit_scope']??'')===''
            || $this->position($id)['unit']===$permission['unit_scope']);
    }

    /** Project a new member's school defaults on a copy. ID zero exists only
     * inside this calculation. No existing member or personal grant is reused. */
    public function prospectiveAccess(string $role,string $title,string $unit):array
    {
        if (!in_array($role,['teacher','admin','staff','driver'],true)) return [];
        $candidate=clone $this;
        $candidate->members[0]=['role'=>$role,'access_level'=>'edit'];
        $candidate->rules[0]=[];
        $candidate->positions[0]=['active'=>$title!=='','titles'=>[$title],'unit'=>$unit];
        $enabled=[];
        foreach (self::ABILITIES as $ability=>$label) {
            if ($candidate->decision($ability,0)!=='Blocked') $enabled[$ability]=$label;
        }
        return $enabled;
    }

    /** Supply a short explanation to the access checker from the same decision
     * that enforces the rule. Do not return another person's private details. */
    public function decision(string $key, ?int $id=null, ?string &$reason=null): string
    {
        $reason=null;
        $id ??= $this->user;
        $role=$this->member($id)['role'];
        if (!isset(self::ABILITIES[$key]) || !in_array($role,self::EMPLOYEES,true)) {
            $reason='This action requires a current staff membership.';
            return 'Blocked';
        }
        if (in_array($key,self::ACADEMIC,true) && !in_array($role,['owner','admin','master','teacher'],true)) {
            $reason='A teaching or academic leadership role is required.';
            return 'Blocked';
        }
        if (!$this->ownSession && in_array($key,self::SENSITIVE,true)) {
            $reason='This action requires a personal session.';
            return 'Blocked';
        }
        if ($role==='owner' && $this->ownSession && $this->member($id)['access_level']!=='view') return 'School owner';
        $limit=SchoolRolePolicy::mode(['role'=>$role,'school_id'=>$this->school],$key);
        if ($limit==='deny') {
            $reason='The school owner blocked this action for this role.';
            return 'Blocked';
        }
        $category=match(explode('.',$key)[0]) {
            'assessment','academic','materials'=>'academics','operations','work','meeting','attendance'=>'operations',
            'messages','credits'=>'communications','people','staff'=>'people',default=>null,
        };
        if ($category!==null && in_array($role,['master','admin','teacher','staff'],true)) {
            require_once __DIR__.'/SchoolGovernanceStore.php';
            $this->schoolPolicy ??= SchoolGovernanceStore::config($this->school);
            if ($this->schoolPolicy['policy_revision'] && !($this->schoolPolicy['role_permissions'][$role][$category] ?? true)) {
                $reason='School governance has disabled '.$category.' for this role.';
                return 'Blocked';
            }
        }
        $p=$this->position($id);
        $grant=false;
        $review=false;
        if (!empty($p['active']) && in_array($key,self::DELEGABLE,true)) {
            foreach ($this->positionRules() as $default) {
                if ($default['ability']!==$key || !self::memberOf($p,$default)) continue;
                if ($default['effect']==='deny') {
                    $reason='An active position rule blocks this action.';
                    return 'Blocked';
                }
                if ($default['effect']==='review') $review=true;
                if ($default['effect']==='allow') $grant=true;
            }
        }
        $rule=$this->rules($id)[$key] ?? null;
        if ($rule && $rule['parent_ticket']!==null) {
            $giver=(int)$rule['granted_by'];
            $delegation=$this->rules($giver)['delegate.'.$key] ?? null;
            try {
                $valid=$delegation && !SchoolRolePolicy::blocked(['school_id'=>$this->school,'role'=>$this->member($giver)['role']],'delegate.'.$key) && hash_equals($delegation['ticket'],$rule['parent_ticket'])
                    && $this->inDelegation($id,$giver,$delegation) && $this->member($giver)['access_level']!=='view'
                    && $this->decision($key,$giver)!=='Blocked';
            } catch (DomainException) { $valid=false; }
            if (!$valid) $rule=null;
        }
        if ($rule) {
            if ($rule['effect']==='deny') {
                $reason=$rule['parent_ticket']===null?'The owner has blocked this action for this person.':'The supervisor has blocked this action under a delegation.';
                return 'Blocked';
            }
            return 'Individual grant';
        }
        if ($review) {
            $reason='A position rule requires individual approval.';
            return 'Blocked';
        }
        if ($grant) return 'Position rule';
        if ($limit==='allow' && in_array($key,self::DELEGABLE,true)) return 'Role rule';
        $titles=!empty($p['active']) ? $p['titles'] : [];
        $leader=(bool)array_intersect($titles,['Principal','Deputy principal','Department head','Grade head','HR manager','Operations manager','Administration manager']);
        $allowed=match($key) {
            'work.assign','work.request','messages.internal'=>true,
            'meeting.organise','messages.external','work.report'=>$leader || in_array($role,['master','admin','teacher'],true),
            'staff.documents'=>in_array('HR manager',$titles,true),
            'staff.profiles'=>(bool)array_intersect($titles,['HR manager','HR officer']),
            'assessment.evidence'=>$role==='teacher',
            'messages.report','messages.bulk','operations.report'=>in_array('Principal',$titles,true),
            'attendance.create','attendance.update','materials.share','assessment.draft','assessment.mark','academic.export'=>true,
            default=>false,
        };
        if (!$allowed) $reason='No current position or individual permission allows this action.';
        return $allowed ? 'School default' : 'Blocked';
    }

    public function allows(string $key): bool { return $this->decision($key)!=='Blocked'; }
    public function need(string $key): void { if (!$this->allows($key)) self::deny(); }

    /** Existing lower-role approval requests remain available when the owner has
     * configured an approver. This never grants role editing or assignment. */
    public function roleArchiveAvailable(): bool
    {
        if ($this->owner) return true;
        if (!$this->ownSession || !in_array($this->role,['admin','master'],true)
            || $this->member($this->user)['access_level']==='view') return false;
        require_once __DIR__.'/SchoolGovernanceStore.php';
        $config=SchoolGovernanceStore::config($this->school);
        if ($config['policy_revision']) {
            return $config['deletion_approver_role']===$this->role
                || SchoolGovernanceStore::roleCategoryEnabled($this->school,$this->role,'deletion_requests');
        }
        $lock=$this->db->inTransaction()?' FOR UPDATE':'';
        return (bool)$this->rows("SELECT 1 FROM school_governance_rules WHERE school_id=? AND action_key='roles.archive'
            AND minimum_role IS NOT NULL".$lock,[$this->school]);
    }

    public static function forActor(array $actor): ?self
    {
        if (!in_array($actor['role'] ?? '',self::EMPLOYEES,true) || empty($actor['school_id']) || empty($actor['user_id'])) return null;
        try { return new self(getDB(),$actor); }
        catch (DomainException) { return null; }
    }

    /** Apply owner restrictions as an additional check, never a grant of existing CRUD access. */
    public static function restricted(array $actor,string $permission): bool
    {
        if (empty($actor['school_id']) || empty($actor['user_id'])) return false;
        if ($permission==='tasks.edit') $permission='tasks.update';
        if (SchoolRolePolicy::blocked($actor,$permission)) return true;
        if (in_array($permission,['attendance.create','attendance.update'],true) && in_array($actor['role']??'',self::EMPLOYEES,true)) {
            // The original RBAC and live class assignment checks are also mandatory.
            return !self::forActor($actor)?->allows($permission);
        }
        if (!in_array($permission,self::RESTRICT,true)) return false;
        static $cache=[];
        $key=$actor['school_id'].'/'.$actor['user_id'];
        if (PHP_SAPI==='cli' || !isset($cache[$key])) {
            $q=getDB()->prepare("SELECT ability FROM school_access_rules WHERE school_id=? AND user_id=? AND effect='deny'
                AND parent_ticket IS NULL AND (expires_on IS NULL OR expires_on>=?)");
            $q->execute([$actor['school_id'],$actor['user_id'],self::today()]);
            $cache[$key]=$q->fetchAll(PDO::FETCH_COLUMN);
        }
        return in_array($permission,$cache[$key],true);
    }

    public static function text(array $input,string $field,int $limit,bool $required=true): string
    {
        $value=$input[$field] ?? '';
        if (!is_string($value) || ($required && trim($value)==='') || mb_strlen($value)>$limit ||
            preg_match('/[\x00-\x08\x0b\x0c\x0e-\x1f]/',$value)) {
            throw new DomainException('Check '.str_replace('_',' ',$field).' (up to '.$limit.' characters).',422);
        }
        return trim($value);
    }

    public function notify(int $user,string $title,string $message): void
    {
        if ($user===$this->user) return;
        try { $this->member($user); } catch (DomainException) { return; }
        $this->write("INSERT INTO notifications (school_id,user_id,type,title,message) VALUES (?,?,'school',?,?)",
            [$this->school,$user,$title,$message]);
    }

    public function event(string $name,string $target,array $context=[]): void
    {
        $this->write('INSERT INTO school_operations_history (event_key,school_id,actor_id,event_name,target,context,created_at) VALUES (?,?,?,?,?,?,?)',
            [bin2hex(random_bytes(16)),$this->school,$this->user,$name,$target,json_encode($context,JSON_THROW_ON_ERROR),gmdate('Y-m-d H:i:s')]);
    }
}

// Additional per-school ceilings. No setting can replace membership, ownership,
// consent, custom grants, provider gates or the deletion approval chain.
final class SchoolRolePolicy
{
    private const KEY='school_role_limits_v1';
    private const ROLES=['master','admin','teacher','staff','driver','parent','student'];
    private static array $cache=[];

    private static function state(int $school):array
    {
        if (!isset(self::$cache[$school])) {
            $q=getDB()->prepare("SELECT setting_value FROM system_settings WHERE school_id=? AND setting_key=?");
            $q->execute([$school,self::KEY]);
            $raw=$q->fetchColumn();
            $value=$raw===false ? ['revision'=>'initial','rules'=>[]] : json_decode($raw,true,32,JSON_THROW_ON_ERROR);
            if (!is_string($value['revision']??null)||!is_array($value['rules']??null)) throw new RuntimeException('Invalid school access settings');
            self::$cache[$school]=$value;
        }
        return self::$cache[$school];
    }

    public static function mode(array $actor,string $key):string
    {
        $role=$actor['role']??'';
        $school=(int)($actor['school_id']??0);
        if (!$school || !in_array($role,self::ROLES,true)) return 'default';
        return self::state($school)['rules'][$role][$key]??'default';
    }

    public static function blocked(array $actor,string $key):bool
    {
        return self::mode($actor,$key)==='deny';
    }

    public static function includes(SchoolOperations $o,string $key,int $from,int $to):bool
    {
        $scope=self::mode(['school_id'=>$o->school,'role'=>$o->member($from)['role']],$key);
        if ($scope==='deny') return false;
        if ($from===$to || $scope==='default' || $scope==='allow') return true;
        if ($scope==='reports') return $o->manager($to)===$from;
        if ($scope==='department') {
            $a=$o->position($from);
            $b=$o->position($to);
            return !empty($a['active']) && !empty($b['active']) && trim($a['unit'])!=='' && $a['unit']===$b['unit'];
        }
        return false;
    }

    private static function catalog():array
    {
        $list=[];
        foreach (RBACMiddleware::permissionCatalog() as $item) {
            $key=$item['key'];
            if ($key==='tasks.edit'||str_starts_with($key,'schools.')) continue;
            $list[$key]=ucfirst(str_replace(['.','_'],' ',$key));
        }
        foreach (SchoolOperations::ABILITIES as $key=>$label) $list[$key]=$label;
        foreach (SchoolOperations::DELEGABLE as $key) $list['delegate.'.$key]='Delegate · '.SchoolOperations::ABILITIES[$key];
        foreach (explode(' ','students teachers parents staff drivers classes subjects admissions') as $name) $list['import.'.$name]='Import '.$name;
        foreach (explode(' ','grades attendance students teachers parents staff classes subjects exams assignments library events transport health-records discipline alumni invoices') as $name) $list['download.'.$name]='Download '.$name.' directory';
        foreach (explode(' ','work team results attendance class communication statement school audit') as $kind) {
            foreach (['view','download'] as $action) $list["report.$kind.$action"]=ucfirst($action).' · '.$kind.' report';
        }
        $list['transcript.download']='Download report cards and transcripts';
        $list['summary.view']='View school summary';
        $list['summary.download']='Download school summary';
        $list['deletion.approve']='Decide deletion requests as the designated approver';
        ksort($list);
        return $list;
    }

    private static function choices(string $key,string $role):array
    {
        $choices=['default','deny'];
        if (in_array($key,SchoolOperations::DELEGABLE,true) && in_array($role,SchoolOperations::EMPLOYEES,true)
            && (!in_array($key,SchoolOperations::ACADEMIC,true) || in_array($role,['admin','master','teacher'],true))) $choices[]='allow';
        if (in_array($key,['staff.profiles','staff.documents'],true)) array_push($choices,'own','reports','department');
        if (in_array($key,['work.assign','work.report','work.request'],true)) $choices[]='department';
        if (in_array($key,['summary.view','summary.download'],true)) $choices[]='campus';
        if (in_array($key,['report.class.view','report.class.download'],true)) $choices[]='assigned';
        return $choices;
    }

    public static function manage(SchoolOperations $o,?array $input=null):array
    {
        if (!$o->owner) SchoolOperations::deny();
        $state=self::state($o->school);
        $catalog=self::catalog();
        if ($input===null) {
            $items=[];
            foreach (self::ROLES as $role) foreach ($catalog as $key=>$label) {
                $base=isset(SchoolOperations::ABILITIES[$key])?'Position and individual rules':
                    (RBACMiddleware::hasPermission($role,$key)?'Standard role access':'Requires existing authorisation');
                $items[$role][]=['key'=>$key,'label'=>$label,'base'=>$base,'choices'=>self::choices($key,$role),'mode'=>$state['rules'][$role][$key]??'default'];
            }
            return ['revision'=>$state['revision'],'items'=>$items];
        }
        $o->requireWrite();
        if (($input['revision']??null)!==$state['revision']) throw new DomainException('Access changed. Refresh before saving.',409);
        $role=$input['role']??null;
        $key=$input['key']??null;
        $mode=$input['mode']??null;
        if (!in_array($role,self::ROLES,true)||!is_string($key)||!isset($catalog[$key])||!in_array($mode,self::choices($key,$role),true))
            throw new DomainException('Choose a valid role, action and scope.',422);
        $before=$state['rules'][$role][$key]??'default';
        if ($mode==='default') unset($state['rules'][$role][$key]);
        else $state['rules'][$role][$key]=$mode;
        $state['revision']=bin2hex(random_bytes(16));
        $o->write("INSERT INTO system_settings(school_id,setting_key,setting_value,setting_type,is_public) VALUES(?,?,?,'json',0)
            ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value),setting_type='json',is_public=0",
            [$o->school,self::KEY,json_encode($state,JSON_THROW_ON_ERROR)]);
        $o->event('access.role_changed',$role,compact('key','before','mode'));
        unset(self::$cache[$o->school]);
        return ['revision'=>$state['revision']];
    }
}
