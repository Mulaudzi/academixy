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

    public static function enforce(string $uri, string $method = ''): void
    {
        if (self::allowsLocalCommunication($method, $uri)) return;
        $module=self::blockedModule($uri);
        if ($module === 'finance' && self::isPilotFinanceRoute($method, $uri)) {
            require_once __DIR__.'/../middleware/AuthMiddleware.php';
            if (self::pilotFinanceAvailable(AuthMiddleware::authenticate())) return;
        }
        if($module!==null)self::deny($module);
    }

    public static function isPilotFinanceRoute(string $method, string $uri): bool
    {
        return match ($method) {
            'GET' => preg_match('#\A(?:invoices|payments)(?:/[A-Za-z0-9_-]{1,64})?\z#D', $uri) === 1,
            'POST' => in_array($uri, ['invoices', 'payments'], true)
                || preg_match('#\Ainvoices/[A-Za-z0-9_-]{1,64}/issue\z#D', $uri) === 1,
            default => false,
        };
    }

    public static function pilotFinanceAvailable(array $actor): bool
    {
        $code = getenv('FINANCE_PILOT_SCHOOL_CODE');
        if (getenv('APP_ENV') === 'production') {
            $file = '/home/sxndfomx/academixy-private-config/finance-pilot-school';
            $code = !is_link($file) && is_file($file) && (fileperms($file) & 0077) === 0
                ? @file_get_contents($file, false, null, 0, 14) : false;
        }
        if ($code !== 'cdb8e45382e08' || self::configuration()['finance']
            || !in_array($actor['role'] ?? '', ['admin','master','developer'], true)
            || empty($actor['school_id']) || !empty($actor['impersonated_by'])) return false;
        require_once __DIR__.'/../config/db.php';
        $query = getDB()->prepare("SELECT 1 FROM schools WHERE id=? AND status='active' AND BINARY school_code=?");
        $query->execute([$actor['school_id'], $code]);
        return (bool)$query->fetchColumn();
    }

    public static function allowsLocalCommunication(string $method, string $uri): bool
    {
        return match ($method) {
            'GET' => in_array($uri, [
                'templates', 'templates/placeholders', 'communication/delivery-status',
                'communication/recipients/options', 'logs/sms', 'logs/email',
            ], true),
            'POST' => $uri === 'templates',
            'PUT', 'DELETE' => preg_match('#\Atemplates/[0-9]+\z#', $uri) === 1,
            default => false,
        };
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
