<?php
/**
 * Fail-closed launch boundary for modules whose business/provider acceptance is
 * deliberately deferred. Schema presence never activates these HTTP surfaces.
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
        'messaging' => [
            'chat', 'templates', 'communication', 'messaging', 'logs/sms',
            'logs/email', 'contacts', 'contact-groups', 'campaigns', 'credits',
            'messages/unread',
        ],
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
        $uri = trim(strtolower($uri), '/');
        foreach (self::PREFIXES as $module => $prefixes) {
            foreach ($prefixes as $prefix) {
                if ($uri === $prefix || str_starts_with($uri, $prefix . '/')) {
                    if (!self::configuration()[$module]) {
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
                    return;
                }
            }
        }
    }
}
