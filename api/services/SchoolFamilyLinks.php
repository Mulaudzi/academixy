<?php
declare(strict_types=1);
require_once __DIR__.'/SchoolOperations.php';
require_once __DIR__.'/CentralIdentityService.php';
require_once __DIR__.'/CampusReadScope.php';

/** The family lens never changes the session role or any school permission. */
final class SchoolFamilyLinks
{
    public function __construct(private SchoolOperations $o) {}

    private function employee(int $id): array
    {
        $o=$this->o;
        $o->employee($id);
        $user=$o->rows("SELECT email,identity_issuer,identity_subject FROM users WHERE id=? AND status='active'
            AND email_verified_at IS NOT NULL AND identity_subject IS NOT NULL",[$id])[0]??null;
        if (!$user || !$user['email'] || !$user['identity_subject'] || $user['identity_issuer']!==CentralIdentityService::issuer()) {
            throw new DomainException('Staff must first verify their IEOSUIA account.',403);
        }
        $user['key']=hash('sha256',$user['identity_issuer'].'|'.$user['identity_subject']);
        return $user;
    }

    public function candidates(int $person): array
    {
        $o=$this->o;
        if (!$o->owner || $o->user===$person) SchoolOperations::deny();
        $current=$o->rows("SELECT ticket,accepted,expires_on FROM school_family_links WHERE school_id=? AND user_id=?",
            [$o->school,$person])[0]??null;
        if ($current) return ['link'=>$current,'choices'=>[]];
        $actor=$this->employee($person);
        // Matching contact details only narrow the owner's search. Never attach on a match.
        $choices=$o->rows("SELECT p.id,p.first_name,p.last_name,COUNT(DISTINCT s.id) learners FROM parents p
            JOIN student_parents x ON x.parent_id=p.id JOIN students s ON s.school_id=p.school_id AND s.id=x.student_id AND s.status='active'
            WHERE p.school_id=? AND p.status='active' AND p.user_id IS NULL AND p.email=?
            AND NOT EXISTS(SELECT 1 FROM school_family_links l WHERE l.school_id=p.school_id AND l.guardian_id=p.id)
            GROUP BY p.id,p.first_name,p.last_name",[$o->school,$actor['email']]);
        return ['link'=>null,'choices'=>$choices];
    }

    public function change(array $input): array
    {
        $o=$this->o;
        $action=$input['action']??'';
        $person=$input['person']??$o->user;
        if (!$o->ownSession || !is_int($person) || $person<=0) SchoolOperations::deny();
        $o->requireWrite();
        if ($action==='offer') {
            if (($input['checked']??null)!==true || !is_int($input['guardian']??null)) SchoolOperations::deny();
            $choices=$this->candidates($person)['choices'];
            if (!in_array($input['guardian'],array_map('intval',array_column($choices,'id')),true)) SchoolOperations::deny();
            $until=(new DateTimeImmutable(SchoolOperations::today()))->modify('+7 days')->format('Y-m-d');
            $o->write('INSERT INTO school_family_links (school_id,user_id,guardian_id,reviewer,ticket,identity_key,expires_on)
                VALUES (?,?,?,?,?,?,?)',[$o->school,$person,$input['guardian'],$o->user,bin2hex(random_bytes(16)),$this->employee($person)['key'],$until]);
            $o->notify($person,'Review family access','Open My family to accept or decline your school invitation.');
        } else {
            $row=$o->rows('SELECT * FROM school_family_links WHERE school_id=? AND user_id=? AND ticket=? FOR UPDATE',
                [$o->school,$person,SchoolOperations::text($input,'ticket',32)])[0]??null;
            if (!$row) throw new DomainException('This invitation changed. Refresh the page.',409);
            if ($action==='accept' && $person===$o->user && !$row['accepted']) {
                $this->validated($row);
                if (($input['checked']??null)!==true) throw new DomainException('Confirm this is your guardian record.',422);
                if ($o->write("UPDATE parents SET user_id=? WHERE id=? AND school_id=? AND user_id IS NULL AND status='active'",
                    [$person,$row['guardian_id'],$o->school])!==1) SchoolOperations::deny();
                $o->write('UPDATE school_family_links SET accepted=1 WHERE school_id=? AND ticket=?',[$o->school,$row['ticket']]);
            } elseif ($action==='remove' && ($o->owner || $person===$o->user)) {
                if ($row['accepted']) $o->write('UPDATE parents SET user_id=NULL WHERE id=? AND school_id=? AND user_id=?',
                    [$row['guardian_id'],$o->school,$person]);
                $o->write('DELETE FROM school_family_links WHERE school_id=? AND ticket=?',[$o->school,$row['ticket']]);
            } else SchoolOperations::deny();
        }
        $o->event('family.'.$action,(string)$person);
        return ['action'=>$action];
    }

    private function validated(array $row): string
    {
        $o=$this->o;
        $user=$this->employee($o->user);
        $central=$o->actor['central_login']??null;
        if (!$o->ownSession || ($central['sub']??null)!==$user['identity_subject'] || ($central['issuer']??null)!==$user['identity_issuer']
            || !hash_equals($row['identity_key'],$user['key'])) SchoolOperations::deny();
        if (!$row['accepted'] && ($row['expires_on']<SchoolOperations::today() || $o->member((int)$row['reviewer'])['role']!=='owner'
            || $o->member((int)$row['reviewer'])['access_level']==='view')) SchoolOperations::deny('Request a new invitation from the owner.');
        $guardian=$o->rows("SELECT first_name,last_name FROM parents WHERE school_id=? AND id=? AND status='active'
            AND email=? AND ".($row['accepted']?'user_id=?':'user_id IS NULL'),
            [$o->school,$row['guardian_id'],$user['email'],...($row['accepted']?[$o->user]:[])])[0]??null;
        if (!$guardian) SchoolOperations::deny('Your link needs school review.');
        return trim($guardian['first_name'].' '.$guardian['last_name']);
    }

    public function view(): array
    {
        $o=$this->o;
        if (!$o->ownSession) SchoolOperations::deny();
        $link=null;
        $actor=['school_id'=>$o->school,'user_id'=>$o->user,'role'=>'parent','school_access_level'=>'view'];
        if ($o->role!=='parent') {
            $row=$o->rows('SELECT * FROM school_family_links WHERE school_id=? AND user_id=?',[$o->school,$o->user])[0]??null;
            if (!$row) SchoolOperations::deny();
            $link=['name'=>$this->validated($row),'ticket'=>$row['ticket'],'accepted'=>(bool)$row['accepted'],'expires'=>$row['expires_on']];
            if (!$link['accepted']) return [$link,null];
            $actor['family_record']=(int)$row['guardian_id'];
        }
        if (!RBACMiddleware::allowsPermission($actor,'students.view',[])) SchoolOperations::deny();
        return [$link,$actor];
    }

    public static function offered(SchoolOperations $o): bool
    {
        return $o->ownSession && (bool)$o->rows('SELECT 1 FROM school_family_links WHERE school_id=? AND user_id=?',[$o->school,$o->user]);
    }
}
