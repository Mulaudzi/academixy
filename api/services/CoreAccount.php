<?php
declare(strict_types=1);

/** Directory records may store contact details, never credentials or an implicit identity link. */
final class CoreAccount
{
    public const RECORDS=['student'=>'students','teacher'=>'teachers','parent'=>'parents','staff'=>'staff','driver'=>'drivers'];

    public static function invalidContact(array $data): ?string
    {
        foreach (['password','user_id','identity_issuer','identity_subject','role_id','role_name'] as $field) {
            if (!empty($data[$field])) return 'Create or link a school login under Administration, Create user.';
        }
        foreach (['email'=>255,'phone'=>50,'first_name'=>100,'last_name'=>100] as $field=>$max) {
            if (!isset($data[$field])) continue;
            if (!is_string($data[$field]) || mb_strlen($data[$field])>$max) return 'Check the contact details.';
        }
        if (!empty($data['email']) && !filter_var($data['email'],FILTER_VALIDATE_EMAIL)) return 'Enter a valid email address.';
        return null;
    }

    /** No cross-school account lookup. A teacher may also be a parent here. */
    public static function exists(PDO $db,int $school,string $resource,string $email,bool $lock=false):bool
    {
        if (!in_array($resource,self::RECORDS,true) || $email==='') return false;
        $q=$db->prepare("SELECT r.id FROM $resource r LEFT JOIN users u ON u.id=r.user_id AND u.school_id=r.school_id
            WHERE r.school_id=? AND (r.email=? OR (r.email IS NULL AND u.email=?)) LIMIT 1".($lock?' FOR UPDATE':''));
        $q->execute([$school,$email,$email]);
        return (bool)$q->fetchColumn();
    }

    public static function stateColumn(string $type):string
    {
        return $type==='driver'?'employment_status':'status';
    }
}
