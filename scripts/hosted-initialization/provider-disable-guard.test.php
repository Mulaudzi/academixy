<?php
require_once dirname(__DIR__, 2) . '/api/services/ProviderDisableGuard.php';

foreach (['FINANCE_MODULE_ENABLED', 'PAYROLL_MODULE_ENABLED', 'MESSAGING_MODULE_ENABLED'] as $flag) {
    putenv($flag . '=false');
}
ProviderDisableGuard::assertLaunchPolicy();

foreach (['templates','templates/placeholders','contacts','contact-groups','campaigns','campaigns/42','campaigns/42/prepare-recipients','logs/sms','logs/email','chat/threads','messages/unread','communication/delivery-status'] as $uri) {
    if (ProviderDisableGuard::blockedModule($uri) !== null) throw new RuntimeException("Local communication route was blocked: {$uri}");
}
foreach (['messaging/send','communication/bulk-send','campaigns/42/send','credits','credits/balance'] as $uri) {
    if (ProviderDisableGuard::blockedModule($uri) !== 'messaging') throw new RuntimeException("Provider messaging route was not blocked: {$uri}");
}
if (ProviderDisableGuard::blockedModule('invoices') !== 'finance') throw new RuntimeException('Finance route was not blocked');
if (ProviderDisableGuard::blockedModule('payroll') !== 'payroll') throw new RuntimeException('Payroll route was not blocked');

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
