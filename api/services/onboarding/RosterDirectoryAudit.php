<?php
declare(strict_types=1);

final class RosterDirectoryAudit
{
    public static function write(PDO $db, array $actor, string $action): void
    {
        $school = (int)($actor['school_id'] ?? 0);
        $user = (int)($actor['user_id'] ?? 0);
        if (!$school || !$user) return;

        $stmt = $db->prepare('INSERT INTO roster_audit_events(school_id,actor_id,action,record_count)
            SELECT ?,?,?,0 WHERE EXISTS (SELECT 1 FROM roster_dpa_acceptances WHERE school_id=?)');
        $stmt->execute([$school,$user,$action,$school]);
    }
}
