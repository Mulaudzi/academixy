<?php
declare(strict_types=1);

final class CentralIdentityService
{
    private const SIGNUP_COOKIE = 'academixy_central_signup';

    public static function storeSignup(PDO $db, array $profile): void
    {
        self::assertProfile($profile);
        $token = self::opaque(48);
        $db->prepare(
            "INSERT INTO central_signup_intents
             (token_hash, issuer, subject_uuid, email, display_name, expires_at)
             VALUES (?, ?, ?, ?, ?, DATE_ADD(NOW(), INTERVAL 30 MINUTE))
             ON DUPLICATE KEY UPDATE token_hash=VALUES(token_hash),email=VALUES(email),display_name=VALUES(display_name),expires_at=VALUES(expires_at),consumed_at=NULL"
        )->execute([
            hash('sha256', $token),
            self::issuer(),
            (string) $profile['sub'],
            strtolower((string) $profile['email']),
            trim((string) ($profile['name'] ?? $profile['email'])),
        ]);
        setcookie(self::SIGNUP_COOKIE, '', ['path'=>'/api/auth'] + self::cookieOptions(1));
        setcookie(self::SIGNUP_COOKIE, $token, self::cookieOptions(time() + 1800));
    }

    public static function pendingSignup(PDO $db, bool $lock = false): ?array
    {
        $token = (string) ($_COOKIE[self::SIGNUP_COOKIE] ?? '');
        if ($token === '' || strlen($token) < 43) return null;
        $sql = "SELECT id,issuer,subject_uuid,email,display_name
                FROM central_signup_intents
                WHERE token_hash=? AND consumed_at IS NULL AND expires_at>NOW()";
        if ($lock && $db->getAttribute(PDO::ATTR_DRIVER_NAME) === 'mysql') $sql .= ' FOR UPDATE';
        $stmt = $db->prepare($sql);
        $stmt->execute([hash('sha256', $token)]);
        $row = $stmt->fetch(PDO::FETCH_ASSOC);
        return $row ?: null;
    }

    public static function consumeSignup(PDO $db, int $intentId): void
    {
        $stmt = $db->prepare('UPDATE central_signup_intents SET consumed_at=NOW() WHERE id=? AND consumed_at IS NULL AND expires_at>NOW()');
        $stmt->execute([$intentId]);
        if ($stmt->rowCount() !== 1) throw new RuntimeException('Central signup is no longer available.');
    }

    public static function publicSignupProfile(PDO $db): ?array
    {
        $profile = self::pendingSignup($db);
        if (!$profile) return null;
        $parts = preg_split('/\s+/', trim((string) $profile['display_name']), 2) ?: [];
        return [
            'email' => (string) $profile['email'],
            'first_name' => (string) ($parts[0] ?? ''),
            'last_name' => (string) ($parts[1] ?? ''),
            'provider' => 'IEOSUIA Auth',
        ];
    }

    public static function issuer(): string
    {
        $issuer = rtrim((string) (getenv('AUTH_ISSUER') ?: 'https://auth.ieosuia.com'), '/');
        $parts = parse_url($issuer);
        if (!is_array($parts) || empty($parts['host']) || isset($parts['user']) || isset($parts['pass']) || isset($parts['query']) || isset($parts['fragment'])) {
            throw new RuntimeException('Central identity issuer is invalid.');
        }
        $local = getenv('APP_ENV') !== 'production' && in_array($parts['host'], ['127.0.0.1', 'localhost'], true);
        if (($parts['scheme'] ?? '') !== 'https' && !$local) throw new RuntimeException('Central identity issuer must use HTTPS.');
        return $issuer;
    }

    public static function assertProfile(array $profile): void
    {
        if (($profile['account_type'] ?? '') !== 'customer'
            || ($profile['application'] ?? '') !== 'academixy'
            || empty($profile['sub'])
            || !is_string($profile['sub'])
            || !preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i', $profile['sub'])
            || empty($profile['email'])
            || !filter_var($profile['email'], FILTER_VALIDATE_EMAIL)
            || empty($profile['email_verified'])) {
            throw new RuntimeException('Central identity is not eligible for Academixy.');
        }
    }

    public static function clearSignupCookie(): void
    {
        setcookie(self::SIGNUP_COOKIE, '', self::cookieOptions(1));
        setcookie(self::SIGNUP_COOKIE, '', ['path'=>'/api/auth'] + self::cookieOptions(1));
    }

    private static function cookieOptions(int $expires): array
    {
        return ['expires'=>$expires,'path'=>'/api','secure'=>self::isHttps(),'httponly'=>true,'samesite'=>'Lax'];
    }

    private static function isHttps(): bool
    {
        return ($_SERVER['HTTPS'] ?? '') !== '' && ($_SERVER['HTTPS'] ?? '') !== 'off';
    }

    private static function opaque(int $bytes): string
    {
        return rtrim(strtr(base64_encode(random_bytes($bytes)), '+/', '-_'), '=');
    }
}
