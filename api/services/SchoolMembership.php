<?php
declare(strict_types=1);

require_once __DIR__.'/SchoolOperations.php';
require_once __DIR__.'/CoreAccount.php';
require_once __DIR__.'/CentralIdentityService.php';
require_once __DIR__.'/ContactSyncService.php';

/** A pause is scoped to one school. No global user status, role or record is restored here. */
final class SchoolMembership
{
    public function __construct(private SchoolOperations $o)
    {
        if (!$o->owner) SchoolOperations::deny();
        $o->requireWrite();
    }

    private static function fingerprint(array $row):string
    {
        return hash('sha256',json_encode([$row['id'],$row['school_id'],$row['role'],$row['access_level'],
            $row['expires'],$row['identity_issuer'],$row['identity_subject']],JSON_THROW_ON_ERROR));
    }

    private static function roster(SchoolOperations $o,?int $id=null,string $query=''):array
    {
        $bind=[$o->school,$o->user];
        $where='';
        if ($id!==null) {
            $where=' AND u.id=?';
            $bind[]=$id;
        } elseif ($query!=='') {
            $where=" AND (LOCATE(?,CONCAT(u.first_name,' ',u.last_name))>0 OR u.user_code=?)";
            array_push($bind,$query,$query);
        }
        // Resolve the underlying membership even during a pause. Expired grants, independent
        // deactivations and protected roles are deliberately absent.
        $profileFilters=[];
        foreach (CoreAccount::RECORDS as $kind=>$table) {
            $profileFilters[]="(r.role_name='$kind' AND NOT EXISTS (SELECT 1 FROM $table p WHERE p.school_id=s.id AND p.user_id=u.id))";
        }
        $unlinked=implode(' OR ',$profileFilters);
        array_unshift($bind,CentralIdentityService::issuer());
        $rows=$o->rows("SELECT (u.email_verified_at IS NOT NULL AND u.identity_issuer=? AND u.identity_subject<>'' AND ($unlinked)) AS unlinked,
            u.id,u.first_name,u.last_name,u.user_code,u.school_id,u.identity_issuer,u.identity_subject,
            r.role_name role,IF(u.school_id=s.id,'full',m.access_level) access_level,m.access_expires_at expires,
            COALESCE(h.generation,0) generation,COALESCE(h.paused,0) paused,h.member_ref,h.held_profile,h.held_record
            FROM users u JOIN schools s ON s.id=? AND s.status='active'
            LEFT JOIN user_school_access m ON m.school_id=s.id AND m.user_id=u.id AND NOT (u.school_id <=> s.id)
                AND m.access_level IN ('view','edit','full') AND (m.access_expires_at IS NULL OR m.access_expires_at>NOW())
            JOIN roles r ON ((u.school_id=s.id AND r.id=(SELECT MIN(ur.role_id) FROM user_roles ur WHERE ur.user_id=u.id))
                OR BINARY r.role_name=BINARY m.role_in_school)
            LEFT JOIN school_access_states h ON h.school_id=s.id AND h.user_id=u.id
            WHERE u.id<>? AND u.status='active' AND r.role_name IN ('staff','teacher','admin','master','parent','student','driver')
              AND (NOT (u.school_id <=> s.id) OR NOT EXISTS (
                SELECT 1 FROM user_roles ur JOIN roles x ON x.id=ur.role_id WHERE ur.user_id=u.id AND x.role_name IN ('owner','developer')))
            $where ORDER BY paused DESC,u.last_name,u.first_name,u.id LIMIT 51".($id!==null?' FOR UPDATE':''),$bind);
        return array_map(static function(array $row) use ($o,$id):array {
            $ref=self::fingerprint($row);
            $paused=(bool)$row['paused'];
            $restored=true;
            if ($paused && $row['held_profile']!==null) {
                $kind=$row['held_profile'];
                $table=CoreAccount::RECORDS[$kind]??null;
                $field=CoreAccount::stateColumn($kind);
                $restored=$table && $row['role']===$kind && $o->rows(
                    "SELECT 1 FROM $table WHERE school_id=? AND user_id=? AND id=? AND $field='active'".($id!==null?' FOR UPDATE':''),
                    [$o->school,$row['id'],$row['held_record']]);
            }
            if ($paused && $row['held_profile']===null && isset(CoreAccount::RECORDS[$row['role']])) {
                // A manual pause can precede archiving the linked record. Never let that
                // earlier pause become a way to restore access to an inactive learner.
                $table=CoreAccount::RECORDS[$row['role']];
                $field=CoreAccount::stateColumn($row['role']);
                $profiles=$o->rows("SELECT $field AS profile_state FROM $table WHERE school_id=? AND user_id=?".($id!==null?' FOR UPDATE':''),
                    [$o->school,$row['id']]);
                $restored=!$profiles || (bool)array_intersect(['active','on_leave'],array_column($profiles,'profile_state'));
            }
            return ['id'=>(int)$row['id'],'code'=>$row['user_code'],'role'=>$row['role'],'name'=>trim($row['first_name'].' '.$row['last_name']),
                'level'=>$row['access_level'],'paused'=>$paused,'can_link'=>!$paused && (bool)$row['unlinked'],'needs_record'=>!$restored,'can_resume'=>!$paused || ($restored && hash_equals((string)$row['member_ref'],$ref)),
                'revision'=>hash('sha256',implode('|',[$ref,$row['generation'],$row['held_profile'],$row['held_record'],(int)$restored])),'version'=>(int)$row['generation'],'ref'=>$ref];
        },$rows);
    }

    public function directory(array $input):array
    {
        $term=$input['search']??'';
        if (!is_string($term) || mb_strlen($term)>100) throw new DomainException('Use a shorter search.',422);
        $rows=self::roster($this->o,null,trim($term));
        return ['more'=>count($rows)>50,'people'=>array_map(static fn($row)=>array_diff_key($row,['ref'=>true,'version'=>true]),array_slice($rows,0,50))];
    }

    /** Owner links an already verified school member to one specifically reviewed profile. */
    public function profile(array $input,bool $save):array
    {
        $o=$this->o;
        $id=$input['person']??null;
        if (!is_int($id) || $id<=0) SchoolOperations::deny();
        $person=self::roster($o,$id)[0]??null;
        $table=CoreAccount::RECORDS[$person['role']??'']??null;
        if (!$person || !$table || $person['paused']) SchoolOperations::deny();
        if ($person['revision']!==($input['revision']??null)) throw new DomainException('Review the current membership first.',409);
        $kind=$person['role'];
        $field=CoreAccount::stateColumn($kind);
        $who=$o->rows("SELECT email,identity_subject FROM users WHERE id=? AND status='active' AND email_verified_at IS NOT NULL
            AND identity_issuer=? AND identity_subject IS NOT NULL AND identity_subject<>'' FOR UPDATE",[$id,CentralIdentityService::issuer()])[0]??null;
        if (!$who) throw new DomainException('The member needs a verified IEOSUIA login first.',409);
        if ($o->rows("SELECT 1 FROM $table WHERE school_id=? AND user_id=? FOR UPDATE",[$o->school,$id]))
            throw new DomainException('This member already has a profile. Review the current record before changing access.',409);
        $choices=$o->rows("SELECT id,first_name,last_name FROM $table WHERE school_id=? AND user_id IS NULL
            AND $field='active' AND email=? ORDER BY id LIMIT 20 FOR UPDATE",[$o->school,$who['email']]);
        $review=hash('sha256',json_encode([$person['revision'],$who,$choices],JSON_THROW_ON_ERROR));
        if (!$save) return ['choices'=>$choices,'review'=>$review,'email'=>$who['email']];
        $record=$input['record']??null;
        if (($input['reviewed']??false)!==true || !is_int($record) || !in_array($record,array_map('intval',array_column($choices,'id')),true)
            || ($input['review']??null)!==$review) throw new DomainException('Review the exact profile and account again.',409);
        if ($o->write("UPDATE $table SET user_id=? WHERE id=? AND school_id=? AND email=? AND user_id IS NULL AND $field='active'",
            [$id,$record,$o->school,$who['email']])!==1) throw new DomainException('That profile changed. Review again.',409);
        (new ContactSyncService($o->db))->syncSourceRecord($o->school,$o->user,$kind,$record);
        $o->event('membership.profile_linked',(string)$id,['kind'=>$kind,'record'=>$record]);
        return ['linked'=>true];
    }

    public function archive(int $id):void
    {
        $row=self::roster($this->o,$id)[0]??null;
        if (!$row) SchoolOperations::deny();
        if (!$row['paused']) $this->change(['person'=>$id,'pause'=>true,'reviewed'=>true,'revision'=>$row['revision']]);
    }

    public function change(array $input):array
    {
        $o=$this->o;
        $id=$input['person']??null;
        $pause=$input['pause']??null;
        if (!is_int($id)||$id<1||!is_bool($pause)||($input['reviewed']??null)!==true) {
            throw new DomainException('Review this change first.',422);
        }
        $row=self::roster($this->o,$id)[0]??null;
        if (!$row) SchoolOperations::deny('This membership cannot be changed.');
        if (!$row['can_resume'] || $row['revision']!==($input['revision']??null) || $row['paused']===$pause) {
            throw new DomainException('Membership changed. Review the current appointment and refresh.',409);
        }
        return self::apply($o,$row,$pause);
    }

    /** Validate state changes while holding the record lock. Updating a profile
     * must never provide an alternative to the school deletion approval queue.
     * Restoring a directory record leaves account status and pauses untouched. */
    public static function checkTransition(PDO $db,array $actor,string $kind,int $record,array $data): ?array
    {
        $field=CoreAccount::stateColumn($kind);
        if (!array_key_exists($field,$data)) return null;
        if (!$db->inTransaction()) throw new LogicException('Directory state requires a transaction.');
        $table=CoreAccount::RECORDS[$kind]??throw new LogicException('Unexpected directory.');
        $states=match($kind) {
            'teacher','staff'=>['active','inactive','on_leave'],
            'driver'=>['active','inactive','suspended','terminated'],
            'student'=>['active','inactive','suspended','graduated','transferred'],
            default=>['active','inactive']
        };
        $next=$data[$field];
        if (!in_array($next,$states,true)) return ApiResponse::error('Choose a valid record status.',422);
        $q=$db->prepare("SELECT $field FROM $table WHERE id=? AND school_id=? FOR UPDATE");
        $q->execute([$record,$actor['school_id']]);
        $old=$q->fetchColumn();
        if ($old===false) return ApiResponse::error('Record unavailable.',404);
        if (array_key_exists('expected_status',$data) && $old!==$data['expected_status']) {
            return ApiResponse::error('The record status changed. Refresh and review it again.',409);
        }
        if ($old===$next) return null;
        $active=['active','on_leave'];
        if (!in_array($next,$active,true)) {
            require_once __DIR__.'/DeletionApprovalService.php';
            $role=AuthMiddleware::governanceActor($actor)['role'];
            if (!RBACMiddleware::allowsPermission($actor,$table.'.delete')
                || !DeletionApprovalService::canDeleteDirectly($role,SchoolGovernanceStore::config((int)$actor['school_id']))) {
                return ApiResponse::error('Use the deactivation action to request approval.',403);
            }
        } elseif (!in_array($old,$active,true)) {
            $o=SchoolOperations::forActor($actor);
            if (!$o?->allows('people.restore') || !$o->ownSession || ($actor['school_access_level']??'view')==='view'
                || $o->member($o->user)['access_level']==='view') return ApiResponse::error('You need permission to restore directory records.',403);
            $o->event('directory.restored',(string)$record,['type'=>$kind,'from'=>$old,'to'=>$next]);
        }
        return null;
    }

    /** The last active profile of the same school role was archived. Keep any independent
     * hold intact. Reactivating a profile never restores school access automatically. */
    public static function holdInactive(PDO $db,array $actor,string $kind,int $record):void
    {
        if (!$db->inTransaction()) throw new LogicException('Directory state requires a transaction.');
        $table=CoreAccount::RECORDS[$kind]??throw new LogicException('Unexpected directory.');
        $field=CoreAccount::stateColumn($kind);
        $school=(int)$actor['school_id'];
        $q=$db->prepare("SELECT user_id,$field AS state FROM $table WHERE id=? AND school_id=? FOR UPDATE");
        $q->execute([$record,$school]);
        $profile=$q->fetch(PDO::FETCH_ASSOC);
        if (!$profile || !$profile['user_id'] || in_array($profile['state'],['active','on_leave'],true)) return;
        $user=(int)$profile['user_id'];
        $authority=AuthMiddleware::schoolAuthority($user,$school,true,true);
        if (($authority['role']??null)!==$kind) return;
        $q=$db->prepare("SELECT 1 FROM $table WHERE school_id=? AND user_id=? AND id<>? AND $field='active' FOR UPDATE");
        $q->execute([$school,$user,$record]);
        if ($q->fetchColumn()) return;
        if ($user===(int)$actor['user_id']) SchoolOperations::deny('Ask another administrator to archive your linked record.');
        $o=new SchoolOperations($db,$actor);
        $row=self::roster($o,$user)[0]??null;
        if ($row && !$row['paused'] && $row['role']===$kind) self::apply($o,$row,true,$kind,$record);
    }

    private static function apply(SchoolOperations $o,array $row,bool $pause,?string $kind=null,?int $record=null):array
    {
        $id=$row['id'];
        $o->write('INSERT INTO school_access_states(school_id,user_id,generation,paused,member_ref,changed_by,changed_on,held_profile,held_record)
            VALUES (?,?,?,?,?,?,?,?,?) ON DUPLICATE KEY UPDATE held_profile=VALUES(held_profile),held_record=VALUES(held_record),generation=VALUES(generation),paused=VALUES(paused),
            member_ref=VALUES(member_ref),changed_by=VALUES(changed_by),changed_on=VALUES(changed_on)',
            [$o->school,$id,$row['version']+1,(int)$pause,$row['ref'],$o->user,gmdate('Y-m-d H:i:s'),$kind,$record]);
        if ($pause) {
            // Preserve owner restrictions. Remove optional grants and any authority this member delegated.
            $o->write("DELETE FROM school_access_rules WHERE school_id=? AND
                ((user_id=? AND (effect<>'deny' OR parent_ticket IS NOT NULL)) OR (granted_by=? AND parent_ticket IS NOT NULL))",
                [$o->school,$id,$id]);
            $o->write("UPDATE school_invitations SET expires_at=NOW() WHERE school_id=? AND inviter_id=?
                AND accepted_at IS NULL AND expires_at>NOW()",[$o->school,$id]);
        }
        $o->write('INSERT INTO school_operations_versions(school_id,revision) VALUES(?,1)
            ON DUPLICATE KEY UPDATE revision=revision+1',[$o->school]);
        $o->event($pause?'membership.paused':'membership.resumed',(string)$id,['role'=>$row['role'],'source'=>$kind??'membership','record'=>$record]);
        return ['paused'=>$pause];
    }
}
