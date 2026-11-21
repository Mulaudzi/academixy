<?php
putenv('JWT_SECRET=synthetic-static-test-secret-32-bytes-minimum');
require __DIR__.'/../../api/controllers/AuthController.php';

function expectAuthNormalization(bool $condition,string $message): void {
    if(!$condition) throw new RuntimeException($message);
}

$reflection=new ReflectionClass(AuthController::class);
$controller=$reflection->newInstanceWithoutConstructor();
$method=$reflection->getMethod('normalizeEmail');
$method->setAccessible(true);

expectAuthNormalization(
    $method->invoke($controller,'  Admin@Example.EDU  ')==='admin@example.edu',
    'Authentication email was not trimmed and lowercased'
);
expectAuthNormalization(
    $method->invoke($controller,'')==='',
    'Blank authentication email did not remain blank'
);

echo "auth email normalization: PASS\n";
