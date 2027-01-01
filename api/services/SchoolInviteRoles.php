<?php
declare(strict_types=1);

/** Invitations may extend a matching membership. They cannot switch its base
 * identity, revive paused access or bypass a personal restriction. */
final class SchoolInviteRoles
{
    public static function available(SchoolOperations $o,bool $lock=false):array
    {
        $roles=[];
        foreach ($o->rows("SELECT r.id,r.role_code,r.name,r.person_type,p.permission_key FROM school_custom_roles r
            JOIN school_custom_role_permissions p ON p.role_id=r.id WHERE r.school_id=? AND r.status='active'
            ORDER BY r.id,p.permission_key".($lock?' FOR UPDATE':''),[$o->school]) as $row) {
            $code=$row['role_code'];
            $roles[$code]??=['code'=>$code,'name'=>$row['name'],'type'=>$row['person_type'],'permissions'=>[]];
            $roles[$code]['permissions'][]=$row['permission_key'];
        }
        return array_values(array_filter($roles,static function($role) use($o) {
            if (!$o->owner && $role['type']==='admin') return false;
            foreach ($role['permissions'] as $permission) {
                // Delegated inviters cannot create a new privilege or appoint another administrator.
                if (!$o->owner && (!RBACMiddleware::hasPermission($role['type'],$permission)
                    || !RBACMiddleware::allowsPermission($o->actor,$permission))) return false;
                if (preg_match('/^(users|settings|schools|audit|credits|payments|payroll|developer|roles)\./',$permission)
                    || preg_match('/\.(approve|refund|send|purchase|delegate|settle)$/',$permission)) return false;
            }
            return true;
        }));
    }

    public static function select(SchoolOperations $o,string $role,mixed $codes,bool $lock=false):array
    {
        if (!is_array($codes)||!array_is_list($codes)||count($codes)>8) throw new DomainException('Choose up to eight compatible roles.',422);
        if (!$codes) return [];
        $all=array_column(self::available($o,$lock),null,'code');
        $result=[];
        foreach ($codes as $code) {
            if (!is_string($code)||isset($result[$code])||($all[$code]['type']??null)!==$role)
                throw new DomainException('Review the selected roles. Each must match the account type and school.',422);
            $result[$code]=$all[$code];
        }
        return array_values($result);
    }

    public static function accept(PDO $db,int $school,int $user,array $invite,array $options):void
    {
        $snapshot=json_decode($options['role_snapshot'],true,32,JSON_THROW_ON_ERROR);
        if (!$snapshot) return;
        $id=(int)$invite['inviter_id'];
        $authority=AuthMiddleware::schoolAuthority($id,$school,true,true);
        if (!$authority || $id===$user) throw new DomainException('invitation_membership_requires_review');
        $o=new SchoolOperations($db,['user_id'=>$id,'school_id'=>$school,'role'=>$authority['role'],'school_access_level'=>$authority['access_level']]);
        $o->need('people.create');
        if (self::select($o,$invite['role_name'],array_column($snapshot,'code'),true)!==$snapshot)
            throw new DomainException('invitation_membership_requires_review');
        foreach ($snapshot as $item) {
            $n=$o->write("INSERT INTO user_school_custom_roles(user_id,school_id,role_id,scope_type,scope_id,created_by)
                SELECT ?,school_id,id,'school',0,? FROM school_custom_roles WHERE school_id=? AND role_code=? AND status='active'
                AND NOT EXISTS(SELECT 1 FROM user_school_custom_roles a WHERE a.school_id=? AND a.user_id=? AND a.role_id=school_custom_roles.id)",
                [$user,$id,$school,$item['code'],$school,$user]);
            if ($n!==1) throw new DomainException('invitation_membership_requires_review');
        }
        $o->write('UPDATE users SET session_version=session_version+1 WHERE id=?',[$user]);
        $o->event('membership.roles_accepted',(string)$user,['roles'=>array_column($snapshot,'code')]);
    }
}
