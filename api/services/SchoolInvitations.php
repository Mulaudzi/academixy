<?php
declare(strict_types=1);

require_once __DIR__.'/CentralIdentityService.php';
require_once __DIR__.'/../middleware/RBACMiddleware.php';

final class SchoolInvitations
{
    private const ROLES = ['teacher', 'staff', 'driver', 'student', 'parent'];

    public static function enabled(): bool
    {
        return getenv('SCHOOL_INVITATIONS_EMAIL_ENABLED') === 'true';
    }

    public static function issue(PDO $db, int $school, int $inviter, string $email, string $role, bool $privateLink=false): array
    {
        $email = strtolower(trim($email));
        if (strlen($email) > 254 || !filter_var($email, FILTER_VALIDATE_EMAIL) || (!in_array($role, self::ROLES, true) && !($privateLink && $role==='admin'))) {
            throw new DomainException('Enter a valid email and select a school role.', 422);
        }
        if ($privateLink && !$db->inTransaction()) throw new LogicException('Private link requires a school transaction.');
        if (!$privateLink) $db->beginTransaction();
        try {
            $name = $db->prepare("SELECT name FROM schools WHERE id=? AND status='active' FOR UPDATE");
            $name->execute([$school]);
            $schoolName = $name->fetchColumn();
            if (!$schoolName || !self::canInvite($school, $inviter, $role)) {
                throw new DomainException('School invitation access denied.', 403);
            }
            $limit = $db->prepare('SELECT COUNT(*) FROM school_invitations WHERE school_id=? AND created_at>NOW()-INTERVAL 10 MINUTE');
            $limit->execute([$school]);
            $recipientLimit = $db->prepare('SELECT COUNT(*) FROM school_invitations WHERE school_id=? AND email=? AND created_at>NOW()-INTERVAL 2 MINUTE');
            $recipientLimit->execute([$school, $email]);
            if ((int)$limit->fetchColumn() >= 20 || (int)$recipientLimit->fetchColumn() > 0) {
                throw new DomainException('Please wait before sending another invitation.', 429);
            }
            $expire = $db->prepare('UPDATE school_invitations SET expires_at=NOW() WHERE school_id=? AND email=? AND accepted_at IS NULL AND expires_at>NOW()');
            $expire->execute([$school, $email]);
            $token = bin2hex(random_bytes(32));
            $db->prepare('INSERT INTO school_invitations (token_hash,school_id,inviter_id,email,role_name,expires_at) VALUES (?,?,?,?,?,NOW()+INTERVAL 2 DAY)')
                ->execute([hash('sha256', $token), $school, $inviter, $email, $role]);
            if (!$privateLink) $db->commit();
            return ['email'=>$email, 'school_name'=>$schoolName, 'token'=>$token];
        } catch (Throwable $error) {
            if (!$privateLink) $db->rollBack();
            throw $error;
        }
    }

    /** Only called immediately after issue commits. Never enqueue or log the bearer link. */
    public static function deliverCommitted(SchoolOperations $o,string $token):string
    {
        if (!self::enabled() || !$o->ownSession || $o->db->inTransaction()) return 'held';
        try {
            require_once __DIR__.'/../config/email.php';
            require_once __DIR__.'/TransactionalEmail.php';
            if (!academixyMailEnabled() || !EmailService::isConfigured()) return 'held';
            $hash=hash('sha256',$token);
            $row=$o->rows("SELECT i.email,i.role_name,s.name FROM school_invitations i
                JOIN schools s ON s.id=i.school_id AND s.status='active'
                WHERE i.school_id=? AND i.inviter_id=? AND i.token_hash=? AND i.expires_at>NOW()
                AND i.accepted_at IS NULL",[$o->school,$o->user,$hash])[0]??null;
            if (!$row || !self::canInvite($o->school,$o->user,$row['role_name'])) return 'held';
            $origin=rtrim((string)(getenv('FRONTEND_URL') ?: APP_URL),'/');
            if ($origin!=='https://academixy.com') return 'held';
            $body=TransactionalEmail::render('School invitation','Join '.$row['name'],[
                'Use your verified IEOSUIA account for this address to accept the school invitation.',
                'This invitation expires in two days. If you did not expect it, ignore this email.',
            ],'Review invitation',$origin.'/join-school#'.$token);
            $args=[$o->school,$hash];
            if ($o->write("UPDATE school_invite_options SET delivery_state='submitting'
                WHERE school_id=? AND token_hash=? AND delivery_state='held'",$args)!==1) return 'held';
            $result=EmailService::getInstance()->send($row['email'],'Your Academixy school invitation',$body);
            $status=!empty($result['success']) && ($result['transport']??'')!=='synthetic-log'?'submitted':'unconfirmed';
            $o->write('UPDATE school_invite_options SET delivery_state=? WHERE school_id=? AND token_hash=?',[$status,...$args]);
            return $status;
        } catch (Throwable) {
            // Never issue a second invitation because a transport response was lost.
            return 'unconfirmed';
        }
    }

    public static function link(PDO $db,string $hash): ?array
    {
        $q=$db->prepare('SELECT * FROM school_join_links WHERE token_hash=?');
        $q->execute([$hash]);
        return $q->fetch(PDO::FETCH_ASSOC) ?: null;
    }

    public static function accept(PDO $db, string $hash, array $profile): int
    {
        CentralIdentityService::assertProfile($profile);
        $email = strtolower($profile['email']);
        $issuer = CentralIdentityService::issuer();
        $subject = $profile['sub'];
        $target = $db->prepare('SELECT school_id FROM school_invitations WHERE token_hash=?');
        $target->execute([$hash]);
        $school = (int)$target->fetchColumn();
        if (!$school) throw new DomainException('invitation_invalid');
        $db->beginTransaction();
        try {
            $target = $db->prepare("SELECT id FROM schools WHERE id=? AND status='active' FOR UPDATE");
            $target->execute([$school]);
            if (!$target->fetchColumn()) throw new DomainException('invitation_invalid');
            $query = $db->prepare('SELECT inviter_id,email,role_name FROM school_invitations WHERE token_hash=? AND school_id=? AND expires_at>NOW() AND accepted_at IS NULL FOR UPDATE');
            $query->execute([$hash, $school]);
            $invite = $query->fetch(PDO::FETCH_ASSOC);
            if (!$invite || !hash_equals($invite['email'], $email)) throw new DomainException('invitation_invalid');
            $role = $invite['role_name'];
            $link=self::link($db,$hash);
            $options=null;
            if ($link) {
                $q=$db->prepare('SELECT * FROM school_invite_options WHERE school_id=? AND token_hash=? FOR UPDATE');
                $q->execute([$school,$hash]);
                $options=$q->fetch(PDO::FETCH_ASSOC)?:null;
            }
            if (($link && ((int)$link['school_id']!==$school || !SchoolOperations::workspaceEnabled($db,$school))) ||
                (!in_array($role,self::ROLES,true) && !($link && $role==='admin')) ||
                !self::canInvite($school, (int)$invite['inviter_id'],$role,(bool)$link && ($link['school_record']!==null || $link['supervisor_id']!==null || $link['appointment_title']!==null))) {
                throw new DomainException('invitation_invalid');
            }
            $query = $db->prepare('SELECT id,email,status,email_verified_at,identity_issuer,identity_subject FROM users
                WHERE (identity_issuer=? AND identity_subject=?) OR email=? FOR UPDATE');
            $query->execute([$issuer, $subject, $email]);
            $users = $query->fetchAll(PDO::FETCH_ASSOC);
            if ($users === []) {
                $name = preg_split('/\s+/', trim((string)($profile['name'] ?? '')), 2);
                $db->prepare("INSERT INTO users (user_code,email,password,first_name,last_name,school_id,status,email_verified_at,identity_issuer,identity_subject,registration_completed_at)
                    VALUES (?,?,?,?,?,?,'active',NOW(),?,?,NOW())")
                    ->execute(['u'.bin2hex(random_bytes(6)), $email, password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT),
                        mb_substr($name[0] ?: 'Member', 0, 80), mb_substr($name[1] ?? '', 0, 80), $school, $issuer, $subject]);
                $user = (int)$db->lastInsertId();
                $assigned = $db->prepare('INSERT INTO user_roles (user_id,role_id) SELECT ?,id FROM roles WHERE role_name=?');
                $assigned->execute([$user, $role]);
                if ($assigned->rowCount() !== 1) throw new DomainException('invitation_invalid');
                $primary = 1;
            } else {
                $existing = $users[0];
                if (count($users) !== 1 || $existing['status'] !== 'active' || !$existing['email_verified_at']
                    || !hash_equals((string)$existing['identity_issuer'], $issuer)
                    || !hash_equals((string)$existing['identity_subject'], $subject)
                    || !hash_equals(strtolower($existing['email']), $email)) {
                    throw new DomainException('invitation_identity_conflict');
                }
                $user = (int)$existing['id'];
                $held=$db->prepare("SELECT 1 FROM school_access_states WHERE school_id=? AND user_id=? AND paused=1 FOR UPDATE");
                $held->execute([$school,$user]);
                if ($held->fetchColumn()) throw new DomainException('invitation_membership_requires_review');
                if ($link) {
                    $member=AuthMiddleware::schoolAuthority($user,$school,true,true);
                    if (!empty($options['existing_user'])) {
                        if ((int)$options['existing_user']!==$user || !$member || $member['role']!==$role || $member['access_level']==='view')
                            throw new DomainException('invitation_membership_requires_review');
                    } elseif ($member) throw new DomainException('invitation_membership_requires_review');
                }
                $primary = 0;
                $membership = $db->prepare('SELECT 1 FROM user_school_access WHERE user_id=? AND school_id=? FOR UPDATE');
                $membership->execute([$user, $school]);
                if ($membership->fetchColumn() && !AuthMiddleware::schoolAuthority($user, $school)) {
                    throw new DomainException('invitation_membership_requires_review');
                }
            }
            if (!AuthMiddleware::schoolAuthority($user, $school) || $primary) {
                $db->prepare("INSERT INTO user_school_access (user_id,school_id,role_in_school,is_primary,access_level) VALUES (?,?,?,?,'edit')")
                    ->execute([$user, $school, $role, $primary]);
            }
            if ($link) {
                require_once __DIR__.'/SchoolSetup.php';
                if (!empty($options['existing_user']) && $primary) throw new DomainException('invitation_membership_requires_review');
                if (empty($options['existing_user'])) SchoolSetup::bind($db,$user,$school,$invite,$link);
                if ($options) SchoolInviteRoles::accept($db,$school,$user,$invite,$options);
            }
            $accepted = $db->prepare('UPDATE school_invitations SET accepted_at=NOW(),accepted_by=? WHERE token_hash=? AND expires_at>NOW() AND accepted_at IS NULL');
            $accepted->execute([$user, $hash]);
            if ($accepted->rowCount() !== 1) throw new DomainException('invitation_invalid');
            $db->commit();
            return $school;
        } catch (Throwable $error) {
            $db->rollBack();
            throw $error;
        }
    }

    private static function canInvite(int $school, int $user,string $role,bool $requiresOwner=false): bool
    {
        $authority=AuthMiddleware::schoolAuthority($user,$school,true,true);
        if (!$authority || $authority['access_level']==='view') return false;
        $ops=SchoolOperations::forActor(['user_id'=>$user,'school_id'=>$school,'role'=>$authority['role'],'school_access_level'=>$authority['access_level']]);
        return $ops && $ops->allows('people.create') && ($ops->owner || (!$requiresOwner && $role!=='admin'));
    }
}
