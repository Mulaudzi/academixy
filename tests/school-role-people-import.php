<?php
declare(strict_types=1);
require __DIR__.'/../api/services/SchoolRoleTest.php';

$token = '12345678-1234-4abc-8def-123456789abc';
foreach (['students', 'teachers', 'staff', 'drivers'] as $resource) {
    foreach (['preview', 'commit'] as $action) {
        $path = "/imports/$resource/$action";
        if (!SchoolRoleTest::allowsEndpoint('master', 'POST', $path, true)) throw new RuntimeException("Writable test role denied $path");
        if (SchoolRoleTest::allowsEndpoint('master', 'POST', $path, false)) throw new RuntimeException("Read-only test role allowed $path");
    }
    $path = "/imports/$resource/operations/$token";
    if (!SchoolRoleTest::allowsEndpoint('master', 'GET', $path, true)) throw new RuntimeException("Recovery denied for $resource");
    if (SchoolRoleTest::allowsEndpoint('master', 'GET', $path, false)) throw new RuntimeException("Read-only test role allowed recovery for $resource");
}
foreach ([
    ['POST', '/imports/parents/preview'], ['POST', '/imports/workbook/commit'],
    ['POST', '/imports/students/delete'], ['GET', '/imports/students/operations/not-a-token'],
    ['GET', "/imports/students/operations/$token/extra"], ['DELETE', "/imports/students/operations/$token"],
] as [$method, $path]) {
    if (SchoolRoleTest::allowsEndpoint('master', $method, $path, true)) throw new RuntimeException("Unexpectedly allowed $method $path");
}
echo "School test-role import route checks passed.\n";
