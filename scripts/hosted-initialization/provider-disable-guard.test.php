<?php
require_once dirname(__DIR__, 2) . '/api/services/ProviderDisableGuard.php';

foreach (['FINANCE_MODULE_ENABLED', 'PAYROLL_MODULE_ENABLED', 'MESSAGING_MODULE_ENABLED'] as $flag) {
    putenv($flag . '=false');
}
ProviderDisableGuard::assertLaunchPolicy();

foreach (['FINANCE_MODULE_ENABLED', 'PAYROLL_MODULE_ENABLED', 'MESSAGING_MODULE_ENABLED'] as $flag) {
    putenv($flag . '=true');
    try {
        ProviderDisableGuard::assertLaunchPolicy();
        throw new RuntimeException("{$flag} was not refused");
    } catch (RuntimeException $error) {
        if (!str_contains($error->getMessage(), 'must remain disabled')) {
            throw $error;
        }
    }
    putenv($flag . '=false');
}

echo "Provider-disable guard tests passed\n";
