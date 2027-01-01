<?php
declare(strict_types=1);

require_once __DIR__.'/SchoolOperations.php';

final class SchoolAuditAccess
{
    public static function allows(array $actor): bool
    {
        if (isset($actor['school_role_test']) || isset($actor['impersonation']) || isset($actor['impersonated_by'])) return false;
        return SchoolOperations::forActor($actor)?->allows('audit.view') ?? false;
    }
}
