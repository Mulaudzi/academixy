<?php

putenv('JWT_SECRET=synthetic-static-test-secret-32-bytes-minimum');
require_once __DIR__ . '/../../api/controllers/OpportunityController.php';

$controller = (new ReflectionClass(OpportunityController::class))->newInstanceWithoutConstructor();
$date = new ReflectionMethod(OpportunityController::class, 'date');
$date->setAccessible(true);

if ($date->invoke($controller, '2026-12-01') !== '2026-12-01 00:00:00') {
    throw new RuntimeException('Opening dates must begin at the start of the selected day');
}
if ($date->invoke($controller, '2026-12-01', true) !== '2026-12-01 23:59:59') {
    throw new RuntimeException('Closing dates must remain available through the selected day');
}
if ($date->invoke($controller, '') !== null) {
    throw new RuntimeException('Blank opportunity dates must remain optional');
}
try {
    $date->invoke($controller, '2026-02-30');
    throw new RuntimeException('Invalid opportunity date was accepted');
} catch (InvalidArgumentException $expected) {
    if (!str_contains($expected->getMessage(), 'YYYY-MM-DD')) throw $expected;
}

echo "opportunity date policy: PASS\n";
