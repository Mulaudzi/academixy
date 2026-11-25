<?php
declare(strict_types=1);

require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../config/config.php';
require_once __DIR__.'/../middleware/AuthMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../services/CentralIdentityService.php';
require_once __DIR__.'/../services/CentralIdentityLinkService.php';

final class CentralAuthController
{
    private const FLOW_COOKIE = 'academixy_ieosuia_flow';

    public function start(array $params = []): never
    {
        $screenHint = (($params['screen_hint'] ?? '') === 'signup') ? 'signup' : 'login';
        $prompt = (($params['prompt'] ?? '') === 'login') ? 'login' : '';
        $pending = $this->beginFlow(['mode'=>'signin']);
        header('Cache-Control: no-store');
        header('Location: '.$this->authorizationUrl($pending,$screenHint,$prompt), true, 302);
        exit;
    }

    public function linkStart(): array
    {
        $actor = AuthMiddleware::authenticate();
        $db = getDB();
        $query = $db->prepare('SELECT id,email,school_id,status,email_verified_at,identity_issuer,identity_subject,session_version FROM users WHERE id=? LIMIT 1');
        $query->execute([(int)$actor['user_id']]);
        $user = $query->fetch(PDO::FETCH_ASSOC);
        if (!$user || $user['status'] !== 'active' || empty($user['email_verified_at']) || (int)$user['school_id'] !== (int)$actor['school_id']) {
            return ApiResponse::error('An active verified Academixy account is required', 403);
        }
        if (!empty($user['identity_subject'])) {
            return ApiResponse::success(['linked'=>true,'issuer'=>(string)$user['identity_issuer']], 'IEOSUIA Auth is already linked');
        }
        $pending = $this->beginFlow([
            'mode'=>'link', 'user_id'=>(int)$user['id'], 'school_id'=>(int)$user['school_id'],
            'session_version'=>(int)$user['session_version'], 'email'=>strtolower((string)$user['email']),
        ]);
        return ApiResponse::success(['linked'=>false,'authorization_url'=>$this->authorizationUrl($pending,'login','login')], 'Continue with IEOSUIA Auth');
    }

    public function status(): array
    {
        $actor = AuthMiddleware::authenticate();
        $query = getDB()->prepare('SELECT identity_issuer,identity_subject FROM users WHERE id=? LIMIT 1');
        $query->execute([(int)$actor['user_id']]);
        $user = $query->fetch(PDO::FETCH_ASSOC);
        return ApiResponse::success([
            'linked'=>!empty($user['identity_subject']),
            'issuer'=>!empty($user['identity_subject'])?(string)$user['identity_issuer']:null,
        ], 'IEOSUIA Auth status retrieved');
    }

    public function callback(array $params = []): never
    {
        $this->session();
        $pending = is_array($_SESSION['academixy_oauth'] ?? null) ? $_SESSION['academixy_oauth'] : $this->readFlowCookie();
        unset($_SESSION['academixy_oauth']);
        $this->clearFlowCookie();
        if (isset($params['error'])) $this->fail('provider_rejected');
        if (!is_array($pending) || time() - (int)($pending['created_at'] ?? 0) > 900) $this->fail('flow_expired');
        if (empty($params['state']) || !hash_equals((string)($pending['state'] ?? ''), (string)$params['state'])) $this->fail('state_mismatch');
        if (empty($params['code'])) $this->fail('code_missing');

        $tokens = $this->request('/oauth/token', [
            'grant_type'=>'authorization_code',
            'client_id'=>(string)(getenv('AUTH_CLIENT_ID') ?: 'academixy-web'),
            'redirect_uri'=>$this->redirectUri(),
            'code'=>(string)$params['code'],
            'code_verifier'=>(string)$pending['verifier'],
        ]);
        $profile = $this->request('/oauth/userinfo', null, (string)($tokens['access_token'] ?? ''));
        try { CentralIdentityService::assertProfile($profile); }
        catch (Throwable) { $this->fail('identity_not_allowed'); }

        if (($pending['mode'] ?? 'signin') === 'link') $this->completeLink($pending, $profile);

        $db = getDB();
        $subject = (string)$profile['sub'];
        $email = strtolower((string)$profile['email']);
        $bySubject = $db->prepare('SELECT * FROM users WHERE identity_issuer=? AND identity_subject=? LIMIT 1');
        $bySubject->execute([CentralIdentityService::issuer(), $subject]);
        $user = $bySubject->fetch(PDO::FETCH_ASSOC);
        $byEmail = $db->prepare('SELECT * FROM users WHERE LOWER(email)=? LIMIT 1');
        $byEmail->execute([$email]);
        $emailUser = $byEmail->fetch(PDO::FETCH_ASSOC);
        if ($user && $emailUser && (int)$user['id'] !== (int)$emailUser['id']) $this->fail('identity_conflict');
        // A verified central email is authoritative for new registration, but it
        // is not sufficient proof to take over an existing legacy account. That
        // account needs a separately authenticated linking flow.
        if (!$user && $emailUser) $this->fail('identity_link_required');
        if ($user && !empty($user['identity_subject']) && (!hash_equals((string)$user['identity_subject'], $subject) || !hash_equals((string)$user['identity_issuer'], CentralIdentityService::issuer()))) $this->fail('identity_conflict');

        if (!$user) {
            CentralIdentityService::storeSignup($db, $profile);
            header('Location: '.$this->frontend().'/register?central=1', true, 302);
            exit;
        }
        if (($user['status'] ?? '') !== 'active' || empty($user['email_verified_at'])) $this->fail('local_access_missing');
        $role = $db->prepare('SELECT r.role_name FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? ORDER BY r.id LIMIT 1');
        $role->execute([$user['id']]);
        $roleName = (string)($role->fetchColumn() ?: '');
        if ($roleName === '') $this->fail('local_access_missing');
        $token = AuthMiddleware::generateToken((int)$user['id'], (string)$user['email'], $roleName, (int)$user['school_id']);
        $refresh = AuthMiddleware::generateRefreshToken((int)$user['id'], (int)$user['school_id']);
        $db->prepare('UPDATE users SET last_login=NOW() WHERE id=?')->execute([$user['id']]);
        header('Location: '.$this->frontend().'/auth/callback#token='.rawurlencode($token).'&refresh_token='.rawurlencode($refresh), true, 302);
        exit;
    }

    public function signupProfile(): array
    {
        $profile = CentralIdentityService::publicSignupProfile(getDB());
        return $profile ? ApiResponse::success($profile, 'Central signup profile retrieved') : ApiResponse::error('Central signup session is unavailable or expired', 404);
    }

    private function request(string $path, ?array $fields = null, string $bearer = ''): array
    {
        $curl = curl_init(CentralIdentityService::issuer().$path);
        if ($curl === false) $this->fail('provider_unavailable');
        $headers = ['Accept: application/json'];
        if ($bearer !== '') $headers[] = 'Authorization: Bearer '.$bearer;
        curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER=>true,CURLOPT_TIMEOUT=>15,CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_HTTPHEADER=>$headers,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2]);
        if ($fields !== null) curl_setopt_array($curl, [CURLOPT_POST=>true,CURLOPT_POSTFIELDS=>http_build_query($fields, '', '&', PHP_QUERY_RFC3986)]);
        $body = curl_exec($curl);
        $status = (int)curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        curl_close($curl);
        $data = is_string($body) ? json_decode($body, true) : null;
        if ($status < 200 || $status >= 300 || !is_array($data)) $this->fail('provider_unavailable');
        return $data;
    }

    private function beginFlow(array $context): array
    {
        $this->session();
        $pending = array_merge($context, ['verifier'=>self::opaque(48),'state'=>self::opaque(32),'created_at'=>time()]);
        $_SESSION['academixy_oauth'] = $pending;
        $this->storeFlowCookie($pending);
        return $pending;
    }

    private function authorizationUrl(array $pending, string $screenHint, string $prompt): string
    {
        $query = http_build_query([
            'client_id'=>(string)(getenv('AUTH_CLIENT_ID') ?: 'academixy-web'),
            'redirect_uri'=>$this->redirectUri(), 'response_type'=>'code', 'scope'=>'openid profile email',
            'account_type'=>'customer', 'screen_hint'=>$screenHint, 'prompt'=>$prompt,
            'state'=>$pending['state'], 'nonce'=>self::opaque(24),
            'code_challenge'=>self::opaqueHash((string)$pending['verifier']), 'code_challenge_method'=>'S256',
        ], '', '&', PHP_QUERY_RFC3986);
        return CentralIdentityService::issuer().'/oauth/authorize?'.$query;
    }

    private function completeLink(array $pending, array $profile): never
    {
        try {
            CentralIdentityLinkService::link(getDB(), $pending, $profile);
        } catch (Throwable $error) {
            $this->fail($error instanceof DomainException ? $error->getMessage() : 'link_failed');
        }
        header('Location: '.$this->frontend().'/settings?tab=account&central=linked', true, 302);
        exit;
    }

    private function session(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) return;
        session_name('academixy_ieosuia_sso');
        session_set_cookie_params(['path'=>'/api/auth/ieosuia','secure'=>$this->https(),'httponly'=>true,'samesite'=>'Lax']);
        session_start();
    }

    private function storeFlowCookie(array $pending): void
    {
        $payload = self::opaqueString(json_encode($pending, JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR));
        $signature = self::opaqueString(hash_hmac('sha256', $payload, $this->flowSecret(), true));
        setcookie(self::FLOW_COOKIE, $payload.'.'.$signature, ['expires'=>time()+900,'path'=>'/api/auth/ieosuia','secure'=>$this->https(),'httponly'=>true,'samesite'=>'Lax']);
    }

    private function readFlowCookie(): ?array
    {
        $parts = explode('.', (string)($_COOKIE[self::FLOW_COOKIE] ?? ''), 2);
        if (count($parts) !== 2 || !hash_equals(self::opaqueString(hash_hmac('sha256', $parts[0], $this->flowSecret(), true)), $parts[1])) return null;
        $decoded = self::decode($parts[0]);
        $value = $decoded === null ? null : json_decode($decoded, true);
        return is_array($value) ? $value : null;
    }

    private function clearFlowCookie(): void
    {
        setcookie(self::FLOW_COOKIE, '', ['expires'=>1,'path'=>'/api/auth/ieosuia','secure'=>$this->https(),'httponly'=>true,'samesite'=>'Lax']);
    }

    private function flowSecret(): string
    {
        $secret = (string)(getenv('AUTH_FLOW_SECRET') ?: JWT_SECRET);
        if (strlen($secret) < 32) throw new RuntimeException('AUTH_FLOW_SECRET must contain at least 32 characters.');
        return $secret;
    }

    private function redirectUri(): string { return (string)(getenv('AUTH_REDIRECT_URI') ?: 'https://academixy.com/api/auth/ieosuia/callback'); }
    private function frontend(): string { return rtrim((string)(getenv('FRONTEND_URL') ?: APP_URL), '/'); }
    private function https(): bool { return ($_SERVER['HTTPS'] ?? '') !== '' && ($_SERVER['HTTPS'] ?? '') !== 'off'; }
    private function fail(string $reason): never { error_log('Academixy central auth failed: '.$reason); header('Location: '.$this->frontend().'/login?sso=failed&reason='.rawurlencode($reason), true, 302); exit; }
    private static function opaque(int $bytes): string { return self::opaqueString(random_bytes($bytes)); }
    private static function opaqueHash(string $value): string { return self::opaqueString(hash('sha256', $value, true)); }
    private static function opaqueString(string $value): string { return rtrim(strtr(base64_encode($value), '+/', '-_'), '='); }
    private static function decode(string $value): ?string { $decoded=base64_decode(strtr($value.str_repeat('=',(4-strlen($value)%4)%4),'-_','+/'),true);return $decoded===false?null:$decoded; }
}
