<?php
declare(strict_types=1);

require_once __DIR__ . '/CentralIdentityService.php';

final class CentralIdentityLinkService
{
    public static function link(PDO $db, array $pending, array $profile): int
    {
        if (empty($pending['user_id']) || empty($pending['school_id']) || empty($pending['email']) || !isset($pending['session_version'])) {
            throw new DomainException('link_context_missing');
        }
        CentralIdentityService::assertProfile($profile);
        $db->beginTransaction();
        try {
            $query = $db->prepare('SELECT id,email,school_id,status,email_verified_at,identity_issuer,identity_subject,session_version FROM users WHERE id=? FOR UPDATE');
            $query->execute([(int)$pending['user_id']]);
            $user = $query->fetch(PDO::FETCH_ASSOC);
            $subject = (string)$profile['sub']; $issuer = CentralIdentityService::issuer(); $email = strtolower((string)$profile['email']);
            if (!$user || $user['status']!=='active' || empty($user['email_verified_at'])
                || (int)$user['school_id']!==(int)$pending['school_id'] || (int)$user['session_version']!==(int)$pending['session_version']
                || !hash_equals(strtolower((string)$user['email']), (string)$pending['email']) || !hash_equals((string)$pending['email'],$email)) {
                throw new DomainException('link_authority_changed');
            }
            $owner = $db->prepare('SELECT id FROM users WHERE identity_issuer=? AND identity_subject=? LIMIT 1');
            $owner->execute([$issuer,$subject]); $ownerId=$owner->fetchColumn();
            if ($ownerId && (int)$ownerId!==(int)$user['id']) throw new DomainException('identity_conflict');
            if (!empty($user['identity_subject']) && (!hash_equals((string)$user['identity_issuer'],$issuer)||!hash_equals((string)$user['identity_subject'],$subject))) throw new DomainException('identity_conflict');
            if (empty($user['identity_subject'])) {
                $update=$db->prepare('UPDATE users SET identity_issuer=?,identity_subject=? WHERE id=? AND identity_issuer IS NULL AND identity_subject IS NULL');
                $update->execute([$issuer,$subject,$user['id']]);
                if($update->rowCount()!==1)throw new DomainException('identity_conflict');
            }
            $db->commit();
            return (int)$user['id'];
        } catch (Throwable $error) {
            if ($db->inTransaction()) $db->rollBack();
            throw $error;
        }
    }
}
