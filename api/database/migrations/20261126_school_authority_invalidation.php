<?php
declare(strict_types=1);

return [
    'apply' => static function (PDO $db): void {
        $db->exec('ALTER TABLE school_authority_grants
            ADD KEY idx_school_grants_actor_active (actor_id, revoked_at),
            ADD KEY idx_school_grants_school_active (school_id, revoked_at)');
        // Changing authority revokes matching outstanding grants in the same transaction.
        // Deliberately never clear revoked_at on subsequent role restoration.
        $db->exec("CREATE TRIGGER school_grant_user_update AFTER UPDATE ON users FOR EACH ROW
            BEGIN
                IF NOT (OLD.school_id <=> NEW.school_id)
                    OR NOT (BINARY OLD.status <=> BINARY NEW.status)
                    OR NOT (BINARY OLD.identity_issuer <=> BINARY NEW.identity_issuer)
                    OR NOT (BINARY OLD.identity_subject <=> BINARY NEW.identity_subject) THEN
                    UPDATE school_authority_grants SET revoked_at=UTC_TIMESTAMP()
                    WHERE actor_id=OLD.id AND revoked_at IS NULL;
                END IF;
            END");
        $db->exec("CREATE TRIGGER school_grant_school_update AFTER UPDATE ON schools FOR EACH ROW
            BEGIN
                IF NOT (BINARY OLD.school_code <=> BINARY NEW.school_code)
                    OR NOT (BINARY OLD.status <=> BINARY NEW.status) THEN
                    UPDATE school_authority_grants SET revoked_at=UTC_TIMESTAMP()
                    WHERE school_id=OLD.id AND revoked_at IS NULL;
                END IF;
            END");
        foreach (['UPDATE', 'DELETE'] as $event) {
            $suffix = strtolower($event);
            $changedRole = $event === 'UPDATE' ? 'AND (OLD.user_id<>NEW.user_id OR OLD.role_id<>NEW.role_id)' : '';
            $db->exec("CREATE TRIGGER school_grant_user_role_{$suffix} AFTER $event ON user_roles FOR EACH ROW
                BEGIN
                    IF EXISTS (SELECT 1 FROM roles WHERE id=OLD.role_id AND BINARY role_name IN ('owner','admin')) $changedRole THEN
                        UPDATE school_authority_grants SET revoked_at=UTC_TIMESTAMP()
                        WHERE actor_id=OLD.user_id AND revoked_at IS NULL;
                    END IF;
                END");
            $changedMembership = $event === 'UPDATE' ? "AND (OLD.user_id<>NEW.user_id OR OLD.school_id<>NEW.school_id
                OR NOT (BINARY OLD.role_in_school <=> BINARY NEW.role_in_school)
                OR NOT (BINARY OLD.access_level <=> BINARY NEW.access_level)
                OR NOT (OLD.access_expires_at <=> NEW.access_expires_at))" : '';
            $db->exec("CREATE TRIGGER school_grant_membership_{$suffix} AFTER $event ON user_school_access FOR EACH ROW
                BEGIN
                    IF BINARY OLD.role_in_school IN ('owner','admin') $changedMembership THEN
                        UPDATE school_authority_grants SET revoked_at=UTC_TIMESTAMP()
                        WHERE actor_id=OLD.user_id AND school_id=OLD.school_id AND revoked_at IS NULL;
                    END IF;
                END");
            // MariaDB does not invoke child triggers for foreign-key cascade actions.
            $changedName = $event === 'UPDATE' ? 'AND NOT (BINARY OLD.role_name <=> BINARY NEW.role_name)' : '';
            $db->exec("CREATE TRIGGER school_grant_role_definition_{$suffix} BEFORE $event ON roles FOR EACH ROW
                BEGIN
                    IF BINARY OLD.role_name IN ('owner','admin') $changedName THEN
                        UPDATE school_authority_grants g JOIN user_roles ur ON ur.user_id=g.actor_id
                        SET g.revoked_at=UTC_TIMESTAMP() WHERE ur.role_id=OLD.id AND g.revoked_at IS NULL;
                    END IF;
                END");
        }
    },
];
