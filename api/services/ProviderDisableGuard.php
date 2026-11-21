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
