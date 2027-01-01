<?php
declare(strict_types=1);

require_once __DIR__.'/SchoolOperations.php';

final class SchoolOrganisation
{
    public function __construct(private SchoolOperations $ops) {}

    public function delegations(): array
    {
        $o=$this->ops;
        if (!$o->ownSession || $o->member($o->user)['access_level']==='view') return [];
        $rules=$o->rules($o->user);
        return array_values(array_filter(SchoolOperations::DELEGABLE,fn($key)=>
            ($rules['delegate.'.$key]['effect'] ?? '')==='delegate' && !SchoolRolePolicy::blocked($o->actor,'delegate.'.$key) && $o->allows($key)));
    }

    public function employees(bool $onlyReports=false): array
    {
        $o=$this->ops;
        $ids=$onlyReports ? array_column($o->rows('SELECT user_id FROM school_positions WHERE school_id=? AND supervisor_id=?',
            [$o->school,$o->user]),'user_id') : null;
        $list=$o->directory(SchoolOperations::EMPLOYEES,$ids);
        $o->preload(array_column($list,'id'));
        $members=[];
        foreach ($list as $item) {
            $id=(int)$item['id'];
            try { $o->employee($id); } catch (DomainException) { continue; }
            if ($onlyReports && $o->manager($id)!==$o->user) continue;
            $members[]=['id'=>$id,'name'=>trim($item['first_name'].' '.$item['last_name']),'role'=>$o->member($id)['role']];
        }
        return $members;
    }

    private function revision(): int
    {
        return (int)($this->ops->rows('SELECT revision FROM school_operations_versions WHERE school_id=?',[$this->ops->school])[0]['revision'] ?? 0);
    }

    public function overview(): array
    {
        $o=$this->ops;
        $delegated=$this->delegations();
        if (!$o->owner && !$delegated) SchoolOperations::deny();
        $revision=$this->revision();
        $people=$this->employees(!$o->owner);
        $keys=$o->owner ? array_keys(SchoolOperations::ABILITIES) : $delegated;
        $review=[];
        $units=[];
        $titles=SchoolOperations::POSITIONS;
        foreach ($people as $i=>&$person) {
            $id=$person['id'];
            $p=$o->position($id);
            $person['read_only']=$o->member($id)['access_level']==='view';
            if ($p && $o->owner) {
                if ($p['unit']!=='') $units[]=$p['unit'];
                $titles=[...$titles,...$p['titles']];
            }
            $visible=$o->owner?$keys:array_values(array_filter($delegated,fn($key)=>
                $o->inDelegation($id,$o->user,$o->rules($o->user)['delegate.'.$key])));
            if (!$visible) { unset($people[$i]); continue; }
            $person['position']=$p ? array_intersect_key($p,array_flip(['titles','unit','starts_on','ends_on','active','supervisor_id'])) : null;
            $person['decisions']=[];
            $person['unavailable']=in_array($person['role'],['teacher','admin','master','owner'],true) ? [] : array_values(array_intersect($keys,SchoolOperations::ACADEMIC));
            $person['unavailable']=array_values(array_unique([...$person['unavailable'],...array_diff($keys,$visible)]));
            $person['blockedBy']=[];
            foreach ($visible as $key) {
                $person['decisions'][$key]=$o->decision($key,$id,$reason);
                if ($reason!==null) $person['blockedBy'][$key]=$reason;
            }
            if ($o->owner && $person['role']!=='owner') {
                $was=in_array($person['role'],['master','admin'],true);
                $can=$person['decisions']['audit.view']!=='Blocked';
                if ($was || $can) $review[]=['id'=>$id,'previous'=>$was,'view'=>$can,
                    'export'=>$can && $person['decisions']['audit.export']!=='Blocked'];
            }
            $person['rules']=[];
            foreach ($o->rules($id) as $key=>$rule) {
                if (!$o->owner && !in_array($key,$visible,true)) continue;
                $person['rules'][$key]=['effect'=>$rule['effect'],'expires'=>$rule['expires_on'],'unit'=>$rule['unit_scope']??'',
                    'protected'=>!$o->owner && ($rule['parent_ticket']===null || (int)$rule['granted_by']!==$o->user)];

            }
        }
        unset($person);
        $defaults=$o->owner?$o->positionRules():[];
        foreach ($defaults as $default) {
            $titles[]=$default['title'];
            if ($default['unit']!=='') $units[]=$default['unit'];
        }
        $people=array_values($people);
        return ['revision'=>$revision,'owner'=>$o->owner,'today'=>SchoolOperations::today(),'people'=>$people,
            'auditReview'=>$review,'defaults'=>$defaults,'units'=>array_values(array_unique($units)),
            'titles'=>array_values(array_unique($titles)),'abilities'=>array_intersect_key(SchoolOperations::ABILITIES,array_flip($keys)),
            'restrictions'=>$o->owner ? SchoolOperations::RESTRICT : [],'delegable'=>$o->owner ? SchoolOperations::DELEGABLE : []];
    }

    private function checkChange(array $input): int
    {
        $o=$this->ops;
        $o->requireWrite();
        if (!$o->ownSession) SchoolOperations::deny();
        $id=filter_var($input['person'] ?? null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if (!$id || $id===$o->user) SchoolOperations::deny('You cannot change your own authority.');
        $o->employee($id);
        if ($o->member($id)['role']==='owner') SchoolOperations::deny('Owner access is protected.');
        $this->advance($input);
        return $id;
    }

    private function advance(array $input):void
    {
        $o=$this->ops;
        $rev=$this->revision();
        if (($input['revision'] ?? null)!==$rev) throw new DomainException('School access changed. Refresh before saving.',409);
        if ($rev===0) $o->write('INSERT INTO school_operations_versions (school_id,revision) VALUES (?,1)',[$o->school]);
        else $o->write('UPDATE school_operations_versions SET revision=revision+1 WHERE school_id=?',[$o->school]);
    }

    /** Reviewed school defaults apply only to current and future holders of the exact position.
     * Sensitive access stays with named grants and the normal school record rules still apply. */
    public function defaults(array $input,bool $save):array
    {
        $o=$this->ops;
        if (!$o->owner) SchoolOperations::deny();
        $o->requireWrite();
        if (array_diff(array_keys($input),['title','unit','ability','effect','expires','review','revision'])) {
            throw new DomainException('Check the position rule.',422);
        }
        $title=SchoolOperations::text($input,'title',60);
        $unit=SchoolOperations::text($input,'unit',100,false);
        $ability=SchoolOperations::text($input,'ability',64);
        $effect=SchoolOperations::text($input,'effect',12);
        if (!in_array($ability,SchoolOperations::DELEGABLE,true) || in_array(strtolower($title),['owner','school owner'],true)) {
            SchoolOperations::deny('Use individual permissions for this action.');
        }
        if (!in_array($effect,['allow','deny','review','reset'],true)) throw new DomainException('Select a position rule.',422);
        $expires_on=self::date($input['expires']??null);
        if ($expires_on && $expires_on<SchoolOperations::today()) throw new DomainException('Choose today or a future date.',422);
        $revision=$this->revision();
        if (($input['revision']??null)!==$revision) throw new DomainException('Access changed. Refresh and review this rule again.',409);
        $audience=hash('sha256',json_encode([$title,$unit],JSON_THROW_ON_ERROR));
        $rule=compact('title','unit','ability','effect','expires_on','audience');
        $members=$this->employees();
        $preview=$o->projectRule($rule);
        $impact=[];
        foreach ($members as $person) {
            $id=$person['id'];
            if ($person['role']==='owner') continue;
            $matched=SchoolOperations::memberOf($o->position($id),$rule);
            $before=$o->decision($ability,$id);
            $after=$preview->decision($ability,$id);
            // Include indirect changes where the edited manager can no longer delegate.
            if (!$matched && $before===$after) continue;
            $impact[]=['id'=>$id,'name'=>$person['name'],'role'=>$person['role'],'direct'=>$matched,
                'read_only'=>$o->member($id)['access_level']==='view','before'=>$before,'after'=>$after];
        }
        usort($impact,static fn($a,$b)=>$a['id']<=>$b['id']);
        $review=hash('sha256',json_encode([$o->school,$o->user,$revision,$rule,$impact],JSON_THROW_ON_ERROR));
        if (!$save) return compact('impact','review');
        if (!is_string($input['review']??null) || !hash_equals($review,$input['review'])) {
            throw new DomainException('Review everyone affected before saving.',409);
        }
        $this->advance($input);
        $o->write('DELETE FROM school_position_rules WHERE school_id=? AND audience=? AND ability=?',[$o->school,$audience,$ability]);
        if ($effect!=='reset') $o->write('INSERT INTO school_position_rules
            (school_id,audience,ability,title,unit,effect,expires_on,changed_by) VALUES (?,?,?,?,?,?,?,?)',
            [$o->school,$audience,$ability,$title,$unit,$effect,$expires_on,$o->user]);
        $o->event('position.rule.'.$effect,$audience,$rule+['people'=>count($impact)]);
        return ['updated'=>true];
    }

    public static function date(mixed $value): ?string
    {
        if ($value===null || $value==='') return null;
        if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D',$value)
            || !checkdate((int)substr($value,5,2),(int)substr($value,8,2),(int)$value)) throw new DomainException('Choose a valid date.',422);
        return $value;
    }

    public function position(array $input): array
    {
        $o=$this->ops;
        if (!$o->owner) SchoolOperations::deny();
        $id=$this->checkChange($input);
        $titles=$input['titles'] ?? [];
        $unit=$input['unit'] ?? '';
        if (!is_array($titles) || !array_is_list($titles) || count($titles)>8 || !is_string($unit) || mb_strlen($unit)>100) {
            throw new DomainException('Enter up to eight positions and a department.',422);
        }
        foreach ($titles as $title) {
            if (!is_string($title) || trim($title)==='' || mb_strlen($title)>60 || in_array(strtolower(trim($title)),['owner','school owner'],true)) {
                throw new DomainException('Use a non-owner position of up to 60 characters.',422);
            }
        }
        $titles=array_values(array_unique(array_map('trim',$titles)));
        $starts=self::date($input['starts'] ?? null) ?? SchoolOperations::today();
        $ends=self::date($input['ends'] ?? null);
        if ($ends && $ends<$starts) throw new DomainException('End date must follow the start date.',422);
        $manager=$input['supervisor'] ?? null;
        if ($manager!==null && (!is_int($manager) || $manager<1 || !$titles)) throw new DomainException('Select a supervisor and a position.',422);
        $seen=[$id=>true];
        for ($next=$manager;$next;$next=$o->position($next)['supervisor_id'] ?? null) {
            $next=(int)$next;
            if (isset($seen[$next])) throw new DomainException('This would create a reporting loop.',422);
            $seen[$next]=true;
            $o->employee($next);
        }
        $o->write('DELETE FROM school_positions WHERE school_id=? AND user_id=?',[$o->school,$id]);
        if ($titles) $o->write('INSERT INTO school_positions (school_id,user_id,supervisor_id,titles,unit,starts_on,ends_on,changed_by)
            VALUES (?,?,?,?,?,?,?,?)',[$o->school,$id,$manager,json_encode($titles,JSON_THROW_ON_ERROR),trim($unit),$starts,$ends,$o->user]);
        // An old reporting chain must never revive a delegated rule on a future transfer back.
        $o->write('DELETE FROM school_access_rules WHERE school_id=? AND user_id=? AND parent_ticket IS NOT NULL',[$o->school,$id]);
        $o->event('position.changed',(string)$id,['titles'=>$titles,'supervisor'=>$manager,'end'=>$ends]);
        return ['updated'=>true];
    }

    public function rule(array $input): array
    {
        $o=$this->ops;
        $id=$this->checkChange($input);
        $key=$input['ability'] ?? '';
        $effect=$input['effect'] ?? '';
        $delegate=($input['delegation'] ?? false)===true;
        $expiry=self::date($input['expires'] ?? null);
        if ($expiry && $expiry<SchoolOperations::today()) throw new DomainException('Choose today or a future date.',422);
        if (!is_string($key) || !in_array($effect,['allow','deny','reset','delegate'],true)) throw new DomainException('Choose a valid rule.',422);
        $scope=SchoolOperations::text($input,'unit_scope',100,false);
        if ($scope!=='' && (!$delegate || !$o->owner || $effect!=='delegate')) SchoolOperations::deny();
        if ($delegate) {
            if (!$o->owner || !in_array($key,SchoolOperations::DELEGABLE,true) || !in_array($effect,['delegate','reset'],true)) SchoolOperations::deny();
            if ($effect==='delegate' && !$expiry) throw new DomainException('Delegation requires an end date.',422);
            $key='delegate.'.$key;
        } elseif ($effect==='delegate' || (!isset(SchoolOperations::ABILITIES[$key]) &&
            !(in_array($key,SchoolOperations::RESTRICT,true) && in_array($effect,['deny','reset'],true)))) SchoolOperations::deny();
        $parent=null;
        $old=$o->rules($id)[$key] ?? null;
        if (!$o->owner) {
            if (!in_array($key,$this->delegations(),true) || !$o->inDelegation($id,$o->user,$o->rules($o->user)['delegate.'.$key]) ||
                ($old && ($old['parent_ticket']===null || (int)$old['granted_by']!==$o->user))) SchoolOperations::deny();
            $authority=$o->rules($o->user)['delegate.'.$key];
            $parent=$authority['ticket'];
            if (!$expiry || $expiry>$authority['expires_on']) $expiry=$authority['expires_on'];
        }
        if (in_array($effect,['allow','delegate'],true) && in_array($input['ability'],SchoolOperations::ACADEMIC,true)
            && !in_array($o->member($id)['role'],['teacher','admin','master'],true)) SchoolOperations::deny('Academic access requires a teaching or leadership role.');
        $o->write('DELETE FROM school_access_rules WHERE school_id=? AND user_id=? AND ability=?',[$o->school,$id,$key]);
        if ($effect!=='reset') {
            $o->write('INSERT INTO school_access_rules (school_id,user_id,ability,effect,expires_on,granted_by,parent_ticket,ticket,unit_scope)
                VALUES (?,?,?,?,?,?,?,?,?)',[$o->school,$id,$key,$effect,$expiry,$o->user,$parent,bin2hex(random_bytes(16)),$scope===''?null:$scope]);
        }
        $o->event('permission.'.$effect,(string)$id,['ability'=>$key,'expires'=>$expiry,'unit'=>$scope]);
        return ['updated'=>true];
    }

    /** Keep HR separate from the People detail endpoints, which can include payroll,
     * health, family and identity fields. Only the explicitly linked work record is in scope. */
    public function employmentProfile(array $input): array
    {
        $o=$this->ops;
        $o->need('staff.profiles');
        if (!$o->ownSession) SchoolOperations::deny();
        $id=filter_var($input['employee']??null,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
        if (!$id) throw new DomainException('Choose a staff member.',422);
        $o->employee($id);
        if (!SchoolRolePolicy::includes($o,'staff.profiles',$o->user,$id)) SchoolOperations::deny();
        $role=$o->member($id)['role'];
        $source=match($role){
            'teacher'=>"SELECT employee_id,hire_date,qualification,specialization,experience_years FROM teachers WHERE status='active'",
            'staff'=>"SELECT employee_id,hire_date,department,position,contract_type FROM staff WHERE status IN ('active','on_leave')",
            'driver'=>"SELECT employment_date AS hire_date,license_class,license_expiry_date,years_experience AS experience_years
                FROM drivers WHERE employment_status IN ('active','on_leave')",
            default=>null,
        };
        if (!$source) return ['record'=>null];
        $profiles=$o->rows($source.' AND school_id=? AND user_id=? LIMIT 2',[$o->school,$id]);
        if (count($profiles)>1) throw new DomainException('Multiple active records. Ask the owner to review this profile.',409);
        return ['record'=>$profiles[0]??null];
    }

    public function employment(): array
    {
        $o=$this->ops;
        $o->need('staff.profiles');
        $people=array_values(array_filter($this->employees(),fn($p)=>SchoolRolePolicy::includes($o,'staff.profiles',$o->user,(int)$p['id'])));
        foreach ($people as &$person) {
            $position=$o->position($person['id']);
            $person['titles']=$position['titles'] ?? [];
            $person['unit']=$position['unit'] ?? '';
            $person['active']=$position['active'] ?? true;
            $person['supervisor']=$o->manager($person['id']);
        }
        return ['people'=>$people,'documents'=>$o->ownSession && $o->allows('staff.documents')];
    }
}
