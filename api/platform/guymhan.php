<?php
declare(strict_types=1);

final class AcademixyPlatformAuth
{
    public const ISSUER = 'https://auth.ieosuia.com';
    public const CLIENT = 'academixy-admin-web';
    public const CALLBACK = 'https://academixy.com/guymhan/';
    public const PATH = '/guymhan/';

    public static function opaque(): string
    {
        return rtrim(strtr(base64_encode(random_bytes(32)), '+/', '-_'), '=');
    }

    public static function profileAllowed(array $profile): bool
    {
        if (($profile['account_type'] ?? null) !== 'admin' || ($profile['application'] ?? null) !== 'academixy'
            || ($profile['email_verified'] ?? null) !== true
            || !is_string($profile['sub'] ?? null)
            || !preg_match('/\A[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}\z/i', $profile['sub'])) return false;
        if (($profile['is_master_admin'] ?? null) === true) {
            return in_array($profile['access_level'] ?? null, ['super_admin','admin'], true);
        }
        return ($profile['is_master_admin'] ?? null) === false
            && ($profile['access_level'] ?? null) === 'admin'
            && ($profile['admin_assignment'] ?? null) === 'central-v1';
    }

    public static function boundClaims(string $token, array $verifiedProfile, ?string $nonce = null): ?array
    {
        // The exact token is independently verified by Central's fixed HTTPS userinfo endpoint.
        $parts = explode('.', $token);
        if (count($parts) !== 3 || !self::profileAllowed($verifiedProfile)) return null;
        $payload = base64_decode(strtr($parts[1], '-_', '+/'), true);
        $claims = $payload === false ? null : json_decode($payload, true);
        $now = time();
        if (!is_array($claims) || ($claims['iss'] ?? null) !== self::ISSUER
            || ($claims['aud'] ?? null) !== self::CLIENT || ($claims['sub'] ?? null) !== $verifiedProfile['sub']
            || ($claims['account_type'] ?? null) !== 'admin' || ($claims['application'] ?? null) !== 'academixy'
            || ($claims['access_level'] ?? null) !== $verifiedProfile['access_level']
            || !is_int($claims['exp'] ?? null) || $claims['exp'] <= $now || $claims['exp'] > $now + 310
            || ($nonce !== null && ($claims['nonce'] ?? null) !== $nonce)) return null;
        return $claims;
    }

    public static function authorizeUrl(array $flow): string
    {
        return self::ISSUER.'/oauth/authorize?'.http_build_query([
            'client_id'=>self::CLIENT, 'redirect_uri'=>self::CALLBACK, 'response_type'=>'code',
            'scope'=>'openid profile email', 'account_type'=>'admin', 'state'=>$flow['state'], 'nonce'=>$flow['nonce'],
            'code_challenge'=>rtrim(strtr(base64_encode(hash('sha256', $flow['verifier'], true)), '+/', '-_'), '='),
            'code_challenge_method'=>'S256',
        ], '', '&', PHP_QUERY_RFC3986);
    }

    public static function request(string $path, array $headers, ?array $form = null): ?array
    {
        $curl = curl_init(self::ISSUER.$path);
        curl_setopt_array($curl, [CURLOPT_RETURNTRANSFER=>true, CURLOPT_HTTPHEADER=>['Accept: application/json',...$headers],
            CURLOPT_SSL_VERIFYPEER=>true, CURLOPT_SSL_VERIFYHOST=>2, CURLOPT_FOLLOWLOCATION=>false,
            CURLOPT_CONNECTTIMEOUT=>4, CURLOPT_TIMEOUT=>8]);
        if ($form !== null) curl_setopt($curl, CURLOPT_POSTFIELDS, http_build_query($form, '', '&', PHP_QUERY_RFC3986));
        $body = curl_exec($curl);
        $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
        curl_close($curl);
        if ($status !== 200 || !is_string($body) || strlen($body)>65536) return null;
        $json = json_decode($body,true);
        return is_array($json) ? $json : null;
    }
}

function renderAcademixyGuymhan(int $status, string $heading, string $main): never
{
    http_response_code($status);
    $nonce = AcademixyPlatformAuth::opaque();
    header("Content-Security-Policy: default-src 'none'; style-src 'nonce-$nonce'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'");
    header('Content-Type: text/html; charset=utf-8');
    echo '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'.$heading.' | Academixy</title><style nonce="'.$nonce.'">
    *{box-sizing:border-box}body{margin:0;background:#101c22;color:#edf5f2;font:16px/1.5 system-ui,sans-serif}header{border-bottom:1px solid #314249}
    header div,main{max-width:980px;margin:auto;padding:24px}header div{font-weight:700;letter-spacing:.06em}main{padding-top:clamp(32px,9vw,100px)}
    article{max-width:780px;background:#182931;border:1px solid #314249;border-radius:18px;padding:clamp(24px,5vw,55px)}h1{font-size:clamp(28px,5vw,48px);line-height:1.1;margin:0 0 20px}
    p{color:#becdc9}a,button{display:inline-block;color:#10201b;background:#a6e8ce;border:0;border-radius:8px;padding:12px 18px;text-decoration:none;font:600 1em system-ui;cursor:pointer}
    dl{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px;margin:30px 0}dl div{background:#243941;padding:16px;border-radius:10px}
    dt{color:#dae8e5}dd{margin:5px 0 0;font-size:28px;font-weight:700}
    </style><header><div>Academixy Platform Administration</div></header><main><article><h1>'.$heading.'</h1>'.$main.'</article></main></html>';
    exit;
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') !== __FILE__) return;

header('Cache-Control: no-store, private, max-age=0');
header('X-Content-Type-Options: nosniff');
header('Referrer-Policy: no-referrer');
header('X-Frame-Options: DENY');
$path = AcademixyPlatformAuth::PATH;
$entry = '<a href="'.$path.'?action=start">Sign in through IEOSUIA</a>';
if (($_SERVER['HTTP_HOST'] ?? '') !== 'academixy.com') {
    renderAcademixyGuymhan(404,'Page not found','');
}
ini_set('session.use_strict_mode','1');
ini_set('session.use_only_cookies','1');
session_name('__Secure-academixy-platform');
session_set_cookie_params(['lifetime'=>0,'path'=>$path,'secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
session_start();
$action = $_GET['action'] ?? '';
$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($action==='logout' && $method==='POST') {
    $csrf = $_SESSION['csrf'] ?? null;
    if (!is_string($csrf) || !is_string($_POST['csrf'] ?? null) || !hash_equals($csrf,$_POST['csrf'])) {
        renderAcademixyGuymhan(403,'Sign-out request refused','');
    }
    $_SESSION=[];
    setcookie(session_name(),'', ['expires'=>1,'path'=>$path,'secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
    session_destroy();
    header('Location: '.$path,true,303);
    exit;
}
if ($method!=='GET') {
    header('Allow: GET, POST');
    renderAcademixyGuymhan(405,'Method unavailable','');
}
if ($action==='start') {
    $_SESSION=[];
    session_regenerate_id(true);
    $_SESSION['flow']=['state'=>AcademixyPlatformAuth::opaque(),'nonce'=>AcademixyPlatformAuth::opaque(),
        'verifier'=>AcademixyPlatformAuth::opaque(),'expires'=>time()+600];
    header('Location: '.AcademixyPlatformAuth::authorizeUrl($_SESSION['flow']),true,302);
    exit;
}
if (isset($_GET['code']) || isset($_GET['state']) || isset($_GET['error'])) {
    $flow = $_SESSION['flow'] ?? null;
    unset($_SESSION['flow']);
    if (!is_array($flow) || $flow['expires']<=time() || !is_string($_GET['state'] ?? null)
        || !hash_equals($flow['state'],$_GET['state']) || !is_string($_GET['code'] ?? null)
        || !preg_match('/\A[A-Za-z0-9_-]{32,200}\z/',$_GET['code'])) {
        renderAcademixyGuymhan(403,'Administrator sign-in refused',$entry);
    }
    $tokens = AcademixyPlatformAuth::request('/oauth/token',[],[
        'grant_type'=>'authorization_code','client_id'=>AcademixyPlatformAuth::CLIENT,
        'redirect_uri'=>AcademixyPlatformAuth::CALLBACK,'code'=>$_GET['code'],'code_verifier'=>$flow['verifier'],
    ]);
    $token = $tokens['access_token'] ?? '';
    if (is_string($token) && preg_match('/\A[A-Za-z0-9._-]{32,16384}\z/',$token)) {
        $profile = AcademixyPlatformAuth::request('/oauth/userinfo',['Authorization: Bearer '.$token]);
        if ($profile && AcademixyPlatformAuth::boundClaims($token,$profile,$flow['nonce'])) {
            session_regenerate_id(true);
            $_SESSION=['token'=>$token,'csrf'=>AcademixyPlatformAuth::opaque()];
            header('Location: '.$path,true,303);
            exit;
        }
    }
    renderAcademixyGuymhan(403,'Administrator sign-in refused',$entry);
}
$token = $_SESSION['token'] ?? '';
if ($token==='') {
    renderAcademixyGuymhan(401,'Platform administrator sign-in',
        '<p>For verified IEOSUIA master administrators and administrators assigned to Academixy in Central Auth. School administrators use the school dashboard.</p>'.$entry);
}
$profile = AcademixyPlatformAuth::request('/oauth/userinfo',['Authorization: Bearer '.$token]);
if (!$profile || !AcademixyPlatformAuth::boundClaims($token,$profile)) {
    $_SESSION=[];
    renderAcademixyGuymhan(403,'Administrator session ended','<p>Sign in again to confirm current access.</p>'.$entry);
}
$metrics = '<p>School totals are temporarily unavailable.</p>';
try {
    require dirname(__DIR__).'/api/config/db.php';
    $schools = getDB()->query("SELECT COUNT(*) AS registered, SUM(status='active') AS active,
        SUM(created_at>=CURRENT_DATE-INTERVAL 30 DAY) AS recent FROM schools")->fetch(PDO::FETCH_ASSOC);
    $metrics = '<dl><div><dt>Registered schools</dt><dd>'.(int)$schools['registered'].'</dd></div><div><dt>Active schools</dt><dd>'.
        (int)$schools['active'].'</dd></div><div><dt>Joined in the last 30 days</dt><dd>'.(int)$schools['recent'].'</dd></div></dl>';
} catch (Throwable) {}
$role = $profile['is_master_admin']===true ? 'IEOSUIA master administrator' : 'Academixy platform administrator';
renderAcademixyGuymhan(200,'Platform overview','<p>Signed in as '.$role.'.</p>'.$metrics.
    '<form method="post" action="'.$path.'?action=logout"><input type="hidden" name="csrf" value="'.
    htmlspecialchars($_SESSION['csrf'],ENT_QUOTES,'UTF-8').'"><button>Sign out</button></form>');
