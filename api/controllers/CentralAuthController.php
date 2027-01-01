<?php
declare(strict_types=1);

require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../config/config.php';
require_once __DIR__.'/../middleware/AuthMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../services/CentralIdentityService.php';
require_once __DIR__.'/../services/CentralIdentityLinkService.php';
require_once __DIR__.'/../services/SchoolInvitations.php';

final class CentralAuthController
{
    private const FLOW_COOKIE = 'academixy_ieosuia_flow';

    public function start(array $params = []): never
    {
        $screenHint = (($params['screen_hint'] ?? '') === 'signup') ? 'signup' : 'login';
        $pending = $this->beginFlow(['mode'=>'signin']);
        header('Cache-Control: no-store');
        header('Location: '.$this->authorizationUrl($pending, $screenHint, 'login'), true, 302);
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

    public function sendSchoolInvitation(array $params): array
    {
        $actor = RBACMiddleware::requireSchoolPermission('users.edit', true);
        if (!SchoolInvitations::enabled()) return ApiResponse::error('School invitation email is disabled.', 503);
        if (empty($actor['central_login']['sub'])) return ApiResponse::error('Sign in through IEOSUIA before sending a school invitation.', 403);
        require_once __DIR__.'/../config/email.php';
        if (!EmailService::isConfigured()) return ApiResponse::error('Invitation email is unavailable.', 503);
        try {
            $invite = SchoolInvitations::issue(getDB(), (int)$actor['school_id'], (int)$actor['user_id'],
                is_string($params['email'] ?? null) ? $params['email'] : '',
                is_string($params['role'] ?? null) ? $params['role'] : '');
        } catch (DomainException $error) {
            return ApiResponse::error($error->getMessage(), $error->getCode());
        }
        $url = $this->frontend().'/join-school#'.$invite['token'];
        $body = TransactionalEmail::render('School invitation', 'Join '.$invite['school_name'], [
            'Your school has invited you to Academixy. Use the IEOSUIA account for this email address to join.',
            'This invitation expires in two days.',
        ], 'Open invitation', $url);
        $result = EmailService::getInstance()->send($invite['email'], 'Your Academixy school invitation', $body);
        if (empty($result['success'])) return ApiResponse::error('Invitation delivery could not be confirmed.', 502);
        return ApiResponse::success(['captured'=>($result['transport'] ?? '') === 'synthetic-log'], 'Invitation submitted.');
    }

    public function startSchoolInvitation(array $params): never
    {
        $token = $params['invitation'] ?? null;
        if (!is_string($token) || !preg_match('/\A[a-f0-9]{64}\z/', $token)) {
            $this->fail('invitation_invalid');
        }
        $hash = hash('sha256', $token);
        $query = getDB()->prepare('SELECT 1 FROM school_invitations WHERE token_hash=? AND expires_at>NOW() AND accepted_at IS NULL');
        $query->execute([$hash]);
        if (!$query->fetchColumn()) $this->fail('invitation_invalid');
        if (!SchoolInvitations::enabled() && !SchoolInvitations::link(getDB(),$hash)) $this->fail('invitation_invalid');
        $pending = $this->beginFlow(['mode'=>'school_invitation','invitation_hash'=>$hash]);
        header('Cache-Control: no-store');
        $screen = ($params['signup'] ?? '') === '1' ? 'signup' : 'login';
        header('Location: '.$this->authorizationUrl($pending, $screen, 'login'), true, 303);
        exit;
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
        header('Cache-Control: no-store');
        $state = $params['state'] ?? null;
        $pending = is_string($state) ? $this->consumeFlow($state) : null;
        if (isset($params['error'])) $this->fail('provider_rejected');
        if (!$pending) $this->fail('flow_expired');
        if (!is_string($params['code'] ?? null) || $params['code'] === '') $this->fail('code_missing');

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
        $invitedSchool = null;
        if (($pending['mode'] ?? 'signin') === 'school_invitation') {
            if (!SchoolInvitations::enabled() && !SchoolInvitations::link($db,(string)$pending['invitation_hash'])) $this->fail('invitation_invalid');
            try {
                $invitedSchool = SchoolInvitations::accept($db, (string)$pending['invitation_hash'], $profile);
            } catch (DomainException $error) {
                $this->fail($error->getMessage());
            } catch (Throwable) {
                $this->fail('invitation_unavailable');
            }
        }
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
        $id = (int)$user['id'];
        $default = AuthMiddleware::defaultSchool($id);
        $school = $invitedSchool ?? $default ?? (int)$user['school_id'];
        $authority = AuthMiddleware::schoolAuthority($id, $school);
        if (!$authority && $invitedSchool === null && $default !== null) {
            $school = (int)$user['school_id'];
            $authority = AuthMiddleware::schoolAuthority($id, $school);
        }
        if (!$authority && $invitedSchool===null) {
            $school=AuthMiddleware::alternativeSchool($id);
            if ($school) $authority=AuthMiddleware::schoolAuthority($id,$school,false,true);
        }
        if (!$authority) $this->fail('local_access_missing');
        $token = AuthMiddleware::generateToken($id, (string)$user['email'], $authority['role'], $school,
            ['issuer'=>CentralIdentityService::issuer(), 'sub'=>$subject]);
        $refresh = AuthMiddleware::generateRefreshToken($id, $school);
        $db->prepare('UPDATE users SET last_login=NOW() WHERE id=?')->execute([$user['id']]);
        $this->completeBrowserLogin($token,$refresh);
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
        $pending = array_merge($context, ['verifier'=>self::opaque(48),'state'=>self::opaque(32),'created_at'=>time()]);
        $existing = [];
        foreach ($_COOKIE as $name=>$raw) {
            if (!preg_match('/^'.self::FLOW_COOKIE.'_[A-Za-z0-9_-]{43}$/D',$name)) continue;
            $flow = $this->readFlowCookie($name);
            if ($this->validFlow($flow,substr($name,-43))) $existing[$name] = $flow['created_at'];
            else $this->clearFlowCookie($name);
        }
        arsort($existing);
        foreach (array_slice(array_keys($existing),3) as $name) $this->clearFlowCookie($name);
        $this->storeFlowCookie(self::FLOW_COOKIE.'_'.$pending['state'],$pending);
        return $pending;
    }

    private function validFlow(?array $pending,string $state): bool
    {
        return is_string($pending['state'] ?? null) && hash_equals($pending['state'],$state)
            && is_string($pending['verifier'] ?? null) && preg_match('/^[A-Za-z0-9_-]{64}$/D',$pending['verifier'])
            && is_int($pending['created_at'] ?? null) && $pending['created_at'] <= time()
            && $pending['created_at'] > time()-900;
    }

    private function consumeFlow(string $state): ?array
    {
        if (!preg_match('/^[A-Za-z0-9_-]{43}$/D',$state)) return null;
        $name = self::FLOW_COOKIE.'_'.$state;
        $flow = $this->readFlowCookie($name);
        if (isset($_COOKIE[$name])) $this->clearFlowCookie($name);
        if ($this->validFlow($flow,$state)) return $flow;

        // Allow already-started legacy flows to finish, without consuming a different tab's flow.
        if (isset($_COOKIE['academixy_ieosuia_sso'])) {
            $this->session();
            $flow = $_SESSION['academixy_oauth'] ?? null;
            if (is_array($flow) && $this->validFlow($flow,$state)) {
                unset($_SESSION['academixy_oauth']);
                session_write_close();
                $legacy = $this->readFlowCookie(self::FLOW_COOKIE);
                if (($legacy['state'] ?? null) === $state) $this->clearFlowCookie(self::FLOW_COOKIE);
                return $flow;
            }
            session_write_close();
        }
        $legacy = $this->readFlowCookie(self::FLOW_COOKIE);
        if (!$this->validFlow($legacy,$state)) return null;
        $this->clearFlowCookie(self::FLOW_COOKIE);
        return $legacy;
    }

    private function completeBrowserLogin(string $token,string $refresh): never
    {
        // Both production and the local fixture serve the callback from the frontend origin.
        $callback = parse_url($this->redirectUri());
        $frontend = parse_url($this->frontend());
        foreach (['scheme','host','port'] as $part) {
            if (($callback[$part] ?? null) !== ($frontend[$part] ?? null)) $this->fail('provider_unavailable');
        }
        $nonce = self::opaque(24);
        $session = json_encode([$token,$refresh], JSON_HEX_TAG|JSON_HEX_AMP|JSON_HEX_APOS|JSON_HEX_QUOT|JSON_THROW_ON_ERROR);
        header('Content-Type: text/html; charset=utf-8');
        header('Cache-Control: no-store, private');
        header('Referrer-Policy: no-referrer');
        header("Content-Security-Policy: default-src 'none'; script-src 'nonce-$nonce'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'");
        echo <<<HTML
        <!doctype html><html lang="en"><title>Completing Academixy sign-in</title>
        <p>Completing your IEOSUIA sign-in…</p><noscript>Enable JavaScript to finish signing in.</noscript>
        <script nonce="$nonce">
        history.replaceState(null,"","/auth/callback");
        try {
          const [access, refresh] = $session;
          localStorage.setItem("auth_token",access);
          localStorage.setItem("refresh_token",refresh);
          sessionStorage.removeItem("academixy_school_test_token");
          sessionStorage.removeItem("academixy_owner_school_token");
          try { sessionStorage.setItem("academixy:workspace-login","1"); } catch {}
          location.replace("/dashboard");
        } catch {
          location.replace("/login?sso=failed&reason=storage_unavailable");
        }
        </script></html>
        HTML;
        exit;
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

    private function storeFlowCookie(string $name,array $pending): void
    {
        $payload = self::opaqueString(json_encode($pending, JSON_UNESCAPED_SLASHES|JSON_THROW_ON_ERROR));
        $signature = self::opaqueString(hash_hmac('sha256', $payload, $this->flowSecret(), true));
        setcookie($name, $payload.'.'.$signature, ['expires'=>time()+900,'path'=>'/api/auth/ieosuia','secure'=>$this->https(),'httponly'=>true,'samesite'=>'Lax']);
    }

    private function readFlowCookie(string $name): ?array
    {
        $parts = explode('.', (string)($_COOKIE[$name] ?? ''), 2);
        if (count($parts) !== 2 || !hash_equals(self::opaqueString(hash_hmac('sha256', $parts[0], $this->flowSecret(), true)), $parts[1])) return null;
        $decoded = self::decode($parts[0]);
        $value = $decoded === null ? null : json_decode($decoded, true);
        return is_array($value) ? $value : null;
    }

    private function clearFlowCookie(string $name): void
    {
        setcookie($name, '', ['expires'=>1,'path'=>'/api/auth/ieosuia','secure'=>$this->https(),'httponly'=>true,'samesite'=>'Lax']);
    }

    private function flowSecret(): string
    {
        $secret = (string)(getenv('AUTH_FLOW_SECRET') ?: JWT_SECRET);
        if (strlen($secret) < 32) throw new RuntimeException('AUTH_FLOW_SECRET must contain at least 32 characters.');
        return $secret;
    }

    private function redirectUri(): string { return (string)(getenv('AUTH_REDIRECT_URI') ?: 'https://academixy.com/api/auth/ieosuia/callback'); }
    private function frontend(): string { return rtrim((string)(getenv('FRONTEND_URL') ?: APP_URL), '/'); }
    private function https(): bool { return parse_url($this->redirectUri(), PHP_URL_SCHEME) === 'https'; }
    private function fail(string $reason): never { error_log('Academixy central auth failed: '.$reason); header('Location: '.$this->frontend().'/login?sso=failed&reason='.rawurlencode($reason), true, 302); exit; }
    private static function opaque(int $bytes): string { return self::opaqueString(random_bytes($bytes)); }
    private static function opaqueHash(string $value): string { return self::opaqueString(hash('sha256', $value, true)); }
    private static function opaqueString(string $value): string { return rtrim(strtr(base64_encode($value), '+/', '-_'), '='); }
    private static function decode(string $value): ?string { $decoded=base64_decode(strtr($value.str_repeat('=',(4-strlen($value)%4)%4),'-_','+/'),true);return $decoded===false?null:$decoded; }
}
