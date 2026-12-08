<?php
declare(strict_types=1);

return ['apply' => static function (PDO $db): void {
    $db->exec('ALTER TABLE school_authority_grants
        DROP PRIMARY KEY, ADD PRIMARY KEY(workload_id,grant_id,version,operation),
        ADD COLUMN consented_by_role ENUM("owner","admin") NULL');
}];
