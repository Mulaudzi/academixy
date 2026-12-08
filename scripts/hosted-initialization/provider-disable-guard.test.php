<?php
require_once dirname(__DIR__, 2) . '/api/services/ProviderDisableGuard.php';

foreach (['FINANCE_MODULE_ENABLED', 'PAYROLL_MODULE_ENABLED', 'MESSAGING_MODULE_ENABLED'] as $flag) {
    putenv($flag . '=false');
}
ProviderDisableGuard::assertLaunchPolicy();
$readiness = ProviderDisableGuard::deliveryReadiness();
if ($readiness['enabled'] || $readiness['mode'] !== 'draft_only' || $readiness['channels']['sms'] || $readiness['channels']['email']) {
    throw new RuntimeException('Disabled messaging did not remain draft-only');
}

foreach (['templates','templates/placeholders','contacts','contact-groups','campaigns','campaigns/42','campaigns/42/prepare-recipients','logs/sms','logs/email','chat/threads','messages/unread','communication/delivery-status'] as $uri) {
    if (ProviderDisableGuard::blockedModule($uri) !== null) throw new RuntimeException("Local communication route was blocked: {$uri}");
}
foreach (['messaging/send','communication/bulk-send','campaigns/42/send','credits','credits/balance'] as $uri) {
    if (ProviderDisableGuard::blockedModule($uri) !== 'messaging') throw new RuntimeException("Provider messaging route was not blocked: {$uri}");
}
if (ProviderDisableGuard::blockedModule('invoices') !== 'finance') throw new RuntimeException('Finance route was not blocked');
if (ProviderDisableGuard::blockedModule('payroll') !== 'payroll') throw new RuntimeException('Payroll route was not blocked');
foreach (['GET'=>['templates','templates/placeholders','communication/delivery-status','communication/recipients/options','logs/sms','logs/email'],
          'POST'=>['templates'],'PUT'=>['templates/42'],'DELETE'=>['templates/42']] as $method=>$uris) {
    foreach ($uris as $uri) if (!ProviderDisableGuard::allowsLocalCommunication($method,$uri)) throw new RuntimeException('Local route missing from allowlist');
}
foreach (['GET'=>['templates/42','credits/balance','contacts'],'POST'=>['messaging/send','communication/bulk-send','campaigns/42/send','logs/sms'],
          'PUT'=>['templates/42/extra'],'DELETE'=>['templates/placeholders']] as $method=>$uris) {
    foreach ($uris as $uri) if (ProviderDisableGuard::allowsLocalCommunication($method,$uri)) throw new RuntimeException('Unexpected delivery or legacy route in allowlist');
}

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

putenv('MESSAGING_MODULE_ENABLED=true');
foreach (['TWILIO_ACCOUNT_SID','TWILIO_AUTH_TOKEN','TWILIO_PHONE_NUMBER','SENDGRID_API_KEY','SMTP_HOST','SMTP_USERNAME','SMTP_PASSWORD','SMTP_FROM_EMAIL'] as $flag) putenv($flag . '=');
$readiness = ProviderDisableGuard::deliveryReadiness();
if (!$readiness['enabled'] || $readiness['mode'] !== 'configuration_required' || ProviderDisableGuard::channelReady('sms') || ProviderDisableGuard::channelReady('email')) {
    throw new RuntimeException('Missing provider credentials did not fail closed');
}
putenv('TWILIO_ACCOUNT_SID=test-sid');
putenv('TWILIO_AUTH_TOKEN=test-token');
putenv('TWILIO_PHONE_NUMBER=+10000000000');
if (!ProviderDisableGuard::channelReady('sms') || ProviderDisableGuard::channelReady('email')) throw new RuntimeException('SMS readiness was not channel-specific');
putenv('SENDGRID_API_KEY=test-key');
putenv('SMTP_FROM_EMAIL=noreply@example.invalid');
$readiness = ProviderDisableGuard::deliveryReadiness();
if ($readiness['mode'] !== 'provider' || !ProviderDisableGuard::channelReady('email')) throw new RuntimeException('Configured provider was not reported ready');

foreach (['FINANCE_MODULE_ENABLED','PAYROLL_MODULE_ENABLED','MESSAGING_MODULE_ENABLED','TWILIO_ACCOUNT_SID','TWILIO_AUTH_TOKEN','TWILIO_PHONE_NUMBER','SENDGRID_API_KEY','SMTP_HOST','SMTP_USERNAME','SMTP_PASSWORD','SMTP_FROM_EMAIL'] as $flag) putenv($flag . '=');

echo "Provider-disable guard tests passed\n";
