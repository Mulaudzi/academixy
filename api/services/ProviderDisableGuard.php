<?php
/**
 * Fail-closed launch boundary for operations whose business/provider acceptance
 * is deliberately deferred. Local drafts, templates, contacts and internal chat
 * do not activate an SMS/email provider and remain usable while delivery is off.
 */
final class ProviderDisableGuard
{
    private const FLAGS = [
        'finance' => 'FINANCE_MODULE_ENABLED',
        'payroll' => 'PAYROLL_MODULE_ENABLED',
        'messaging' => 'MESSAGING_MODULE_ENABLED',
    ];

    private const PREFIXES = [
        'finance' => ['invoices', 'payments', 'fee-structures', 'reports/financial', 'pdf/invoice'],
        'payroll' => ['payroll'],
        'messaging' => ['messaging/send', 'communication/bulk-send', 'credits'],
    ];

    public static function configuration(): array
    {
        $state = [];
        foreach (self::FLAGS as $module => $flag) {
            $value = strtolower(trim((string) (getenv($flag) ?: '')));
            $state[$module] = in_array($value, ['1', 'true', 'yes', 'on'], true);
        }
        return $state;
    }

    public static function assertLaunchPolicy(): void
    {
        foreach (self::configuration() as $module => $enabled) {
            if ($enabled) {
                throw new RuntimeException("Excluded {$module} module must remain disabled");
            }
        }
    }

    public static function enforce(string $uri): void
    {
        $module=self::blockedModule($uri);
        if($module!==null)self::deny($module);
    }

    public static function blockedModule(string $uri): ?string
    {
        $uri = trim(strtolower($uri), '/');
        $configuration=self::configuration();
        foreach (self::PREFIXES as $module => $prefixes) {
            foreach ($prefixes as $prefix) {
                if ($uri === $prefix || str_starts_with($uri, $prefix . '/')) {
                    if (!$configuration[$module]) return $module;
                    return null;
                }
            }
        }
        if (!$configuration['messaging'] && preg_match('#^campaigns/[^/]+/send$#D', $uri)) return 'messaging';
        return null;
    }

    public static function deliveryEnabled(): bool
    {
        return self::configuration()['messaging'];
    }

    /**
     * Report provider readiness without returning credential values.
     * The launch flag and provider configuration are separate gates: enabling
     * messaging must never silently turn a missing provider into a fake send.
     */
    public static function deliveryReadiness(): array
    {
        $moduleEnabled = self::deliveryEnabled();
        $smsConfigured = self::hasValues([
            'TWILIO_ACCOUNT_SID',
            'TWILIO_AUTH_TOKEN',
            'TWILIO_PHONE_NUMBER',
        ]);
        $sendGridConfigured = self::hasValues(['SENDGRID_API_KEY', 'SMTP_FROM_EMAIL']);
        $smtpConfigured = self::hasValues([
            'SMTP_HOST',
            'SMTP_USERNAME',
            'SMTP_PASSWORD',
            'SMTP_FROM_EMAIL',
        ]);

        return [
            'enabled' => $moduleEnabled,
            'mode' => !$moduleEnabled
                ? 'draft_only'
                : (($smsConfigured || $sendGridConfigured || $smtpConfigured) ? 'provider' : 'configuration_required'),
            'channels' => [
                'sms' => $moduleEnabled && $smsConfigured,
                'email' => $moduleEnabled && ($sendGridConfigured || $smtpConfigured),
            ],
        ];
    }

    public static function channelReady(string $channel): bool
    {
        $readiness = self::deliveryReadiness();
        return (bool)($readiness['channels'][$channel] ?? false);
    }

    private static function hasValues(array $names): bool
    {
        foreach ($names as $name) {
            if (trim((string)(getenv($name) ?: '')) === '') return false;
        }
        return true;
    }

    private static function deny(string $module): void
    {
        http_response_code(503);
        header('Content-Type: application/json');
        echo json_encode([
            'success' => false,
            'message' => ucfirst($module) . ' module is not enabled',
            'data' => null,
            'code' => 'MODULE_DISABLED',
        ]);
        exit;
    }
}
