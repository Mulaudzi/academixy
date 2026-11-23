"""Merge email verification into the proven hosted backend baseline only."""
import datetime
import argparse
import hashlib
import json
from pathlib import Path, PurePosixPath
import re
import subprocess
import urllib.error
import urllib.request

from cpanel_deployment import CPanel, ROOT


parser = argparse.ArgumentParser()
parser.add_argument("--prepare-only", action="store_true")
args = parser.parse_args()


def digest(data): return hashlib.sha256(data).hexdigest()


def replace_once(text, old, new, label):
    if text.count(old) != 1: raise RuntimeError(f"Hosted {label} anchor changed")
    return text.replace(old, new)


def request(path, payload=None):
    body = None if payload is None else json.dumps(payload).encode()
    req = urllib.request.Request("https://academixy.com" + path, data=body, method="POST" if body else "GET", headers={"Content-Type": "application/json", "Cache-Control": "no-cache", "User-Agent": "Academixy-hosted-auth-delta/1"})
    try:
        with urllib.request.urlopen(req, timeout=30) as response: return response.status, response.read(1024 * 1024)
    except urllib.error.HTTPError as error: return error.code, error.read(1024 * 1024)


stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
evidence = ROOT / "storage/deployments" / f"{stamp}-hosted-email-verification-delta"
candidate_dir = evidence / "candidates"
candidate_dir.mkdir(parents=True, exist_ok=False)
panel = CPanel()
root = "/home/sxndfomx/public_html"
files = [
    "api/middleware/AuthMiddleware.php", "api/controllers/AuthController.php",
    "api/middleware/RateLimitMiddleware.php", "api/routes/api.php", "api/index.php",
    "api/controllers/RegistrationController.php",
]
state = {"status": "STARTED", "uploaded": [], "verified": [], "rolled_back": [], "public_checks": []}
manifest = {}
candidates = {}
rollback = {}

try:
    health, _ = request("/api/health")
    if health != 200: raise RuntimeError("API was not healthy before hosted delta")
    state["public_checks"].append({"check": "pre_health", "status": health})
    for relative in files:
        posix = PurePosixPath(relative); remote_dir = root + "/" + str(posix.parent)
        before = panel.call("Fileman", "get_file_content", {"dir": remote_dir, "file": posix.name})["content"].encode()
        rollback[relative] = before
        (evidence / ("rollback-" + relative.replace("/", "__"))).write_bytes(before)
        text = before.decode("utf-8"); newline = "\r\n" if "\r\n" in text else "\n"
        if relative.endswith("AuthMiddleware.php"):
            anchor = "    private static function sessionVersion($userId): int"
            methods = '''    public static function generateEmailVerificationToken($userId, $email): string {
        $header=self::base64UrlEncode(json_encode(['alg'=>'HS256','typ'=>'JWT']));
        $payload=self::base64UrlEncode(json_encode(['user_id'=>(int)$userId,'email'=>strtolower(trim((string)$email)),'type'=>'email_verification','iat'=>time(),'exp'=>time()+86400]));
        $signature=self::base64UrlEncode(hash_hmac('sha256', "$header.$payload", JWT_SECRET, true));
        return "$header.$payload.$signature";
    }
    public static function verifyEmailVerificationToken($token) {
        $payload=self::verifyToken((string)$token);
        return $payload&&($payload['type']??'')==='email_verification'&&!empty($payload['user_id'])&&!empty($payload['email'])?$payload:false;
    }
'''.replace("\n", newline)
            text = replace_once(text, anchor, methods + anchor, "auth-token")
        elif relative.endswith("AuthController.php"):
            login_anchor = "    public function login($data) {" + newline + "        $email = $data['email'] ?? '';"
            login_replacement = "    public function login($data) {" + newline + "        $email = strtolower(trim((string)($data['email'] ?? '')));"
            text = replace_once(text, login_anchor, login_replacement, "login-email")
            text = replace_once(text, "WHERE u.email = ? AND u.status = 'active'", "WHERE u.email = ?", "login-status-query")
            guard = '''        if ($user['status'] === 'pending') {
            $this->logAudit($user['id'], 'login_blocked', 'Email verification required');
            return $this->error('Verify your email address before signing in', 403);
        }
        if ($user['status'] !== 'active') return $this->error('Invalid credentials', 401);

'''.replace("\n", newline)
            text = replace_once(text, "        // Generate tokens", guard + "        // Generate tokens", "login-verification-guard")
            anchor = "    public function refreshToken($data) {"
            methods = '''    public function verifyEmail($data) {
        $payload=AuthMiddleware::verifyEmailVerificationToken($data['token']??'');
        if(!$payload)return $this->error('Verification link is invalid or has expired',400);
        $this->db->beginTransaction();
        try {
            $q=$this->db->prepare('SELECT id,email,status,email_verified_at FROM users WHERE id=? FOR UPDATE');$q->execute([(int)$payload['user_id']]);$user=$q->fetch(PDO::FETCH_ASSOC);
            if(!$user||!hash_equals(strtolower((string)$user['email']),strtolower((string)$payload['email']))){$this->db->rollBack();return $this->error('Verification link is invalid or has expired',400);}
            if($user['status']==='inactive'){$this->db->rollBack();return $this->error('This account is inactive',403);}
            if($user['status']==='active'&&$user['email_verified_at']){$this->db->commit();return $this->success(null,'Email address is already verified');}
            $this->db->prepare("UPDATE users SET status='active',email_verified_at=NOW(),session_version=session_version+1 WHERE id=?")->execute([$user['id']]);$this->db->commit();$this->logAudit($user['id'],'email_verified','Email address verified');return $this->success(null,'Email verified. You can now sign in.');
        } catch(Throwable $error){if($this->db->inTransaction())$this->db->rollBack();error_log('Email verification failed: '.$error->getMessage());return $this->error('Email verification could not be completed',500);}
    }
    public function resendEmailVerification($data) {
        $email=strtolower(trim((string)($data['email']??'')));if(!filter_var($email,FILTER_VALIDATE_EMAIL))return $this->error('Valid email is required',422);
        $q=$this->db->prepare("SELECT u.id,u.email,u.first_name,s.name AS school_name FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id AND r.role_name='admin' JOIN registration_metadata rm ON rm.school_id=u.school_id AND rm.registration_source='web_registration' LEFT JOIN schools s ON s.id=u.school_id WHERE u.email=? AND u.status='pending' AND u.email_verified_at IS NULL AND u.registration_completed_at IS NOT NULL LIMIT 1");$q->execute([$email]);$user=$q->fetch(PDO::FETCH_ASSOC);
        if($user)try{require_once __DIR__.'/../config/email.php';if(EmailService::isConfigured()){$token=AuthMiddleware::generateEmailVerificationToken($user['id'],$user['email']);$url=rtrim(APP_URL,'/').'/verify-email?token='.rawurlencode($token);$name=htmlspecialchars($user['first_name']?:'there',ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');$school=htmlspecialchars($user['school_name']?:'your school',ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');$safeUrl=htmlspecialchars($url,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');$body="<h2>Verify your email address</h2><p>Hello {$name},</p><p>Please verify your email address to activate the administrator account for <strong>{$school}</strong>.</p><p><a href=\\\"{$safeUrl}\\\">Verify email address</a></p><p>This link expires in 24 hours. Until verification is complete, the account cannot sign in.</p>";EmailService::getInstance()->send($user['email'],'Verify your Academixy email address',$body);}}catch(Throwable $error){error_log('Verification email resend failed: '.$error->getMessage());}
        return $this->success(null,'If the account is awaiting verification, a new email has been sent.');
    }

'''.replace("\n", newline)
            text = replace_once(text, anchor, methods + anchor, "auth-verification-methods")
        elif relative.endswith("RateLimitMiddleware.php"):
            anchor = "        'auth/forgot-password' => ['limit' => 10, 'window' => 3600], // 10 per hour"
            text = replace_once(text, anchor, anchor + newline + "        'auth/resend-verification' => ['limit' => 5, 'window' => 3600], // 5 per hour", "resend-rate-limit")
        elif relative.endswith("routes/api.php"):
            anchor = "        'POST:auth/register' => fn($p) => (new RegistrationController())->register($p),"
            addition = anchor + newline + "        'POST:auth/verify-email' => fn($p) => (new AuthController())->verifyEmail($p)," + newline + "        'POST:auth/resend-verification' => fn($p) => (new AuthController())->resendEmailVerification($p),"
            text = replace_once(text, anchor, addition, "verification-routes")
        elif relative.endswith("api/index.php"):
            anchor = "$sensitiveEndpoints = ['auth/login', 'auth/register', 'auth/forgot-password'];"
            text = replace_once(text, anchor, "$sensitiveEndpoints = ['auth/login', 'auth/register', 'auth/forgot-password', 'auth/resend-verification'];", "sensitive-endpoints")
        elif relative.endswith("RegistrationController.php"):
            text = replace_once(text, "VALUES (?, ?, ?, ?, ?, ?, 'active', NOW(), NOW())", "VALUES (?, ?, ?, ?, ?, ?, 'pending', NOW(), NOW())", "pending-registration")
            token = "$verificationToken = AuthMiddleware::generateEmailVerificationToken($userId, $data['email']);" + newline + "            "
            text = replace_once(text, "            // Commit transaction", "            " + token + "// Commit transaction", "precommit-token")
            text = replace_once(text, "$this->sendWelcomeEmail($data['email'], $data['first_name'], $data['school_name'], $tier, $trialEndsAt);", "$verificationEmail = $this->sendVerificationEmail($data['email'], $verificationToken, $data['first_name'], $data['school_name']);", "verification-email-call")
            text = replace_once(text, "'trial_ends_at' => $trialEndsAt,", "'trial_ends_at' => $trialEndsAt," + newline + "                'verification_email' => $verificationEmail['status'],", "verification-response")
            text = replace_once(text, "'message' => \"Welcome to Academixy! Your $tier plan is now active with a 30-day free trial.\"", "'message' => 'Check your inbox and verify your email address before signing in.'", "verification-message")
            text = replace_once(text, "], 'Registration successful. Trial period started.', 201);", "], 'Registration successful. Email verification is required.', 201);", "verification-summary")
            method = '''    private function sendVerificationEmail($email, $token, $name, $schoolName): array {
        try {
            require_once __DIR__ . '/../config/email.php';
            if(!EmailService::isConfigured())return ['status'=>'not_sent'];
            $url=rtrim(APP_URL,'/').'/verify-email?token='.rawurlencode((string)$token);$safeName=htmlspecialchars((string)$name,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');$safeSchool=htmlspecialchars((string)$schoolName,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');$safeUrl=htmlspecialchars($url,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
            $body="<h2>Verify your email address</h2><p>Hello {$safeName},</p><p>Please verify your email address to activate the administrator account for <strong>{$safeSchool}</strong>.</p><p><a href=\\\"{$safeUrl}\\\">Verify email address</a></p><p>This link expires in 24 hours. Until verification is complete, the account cannot sign in.</p>";$result=EmailService::getInstance()->send($email,'Verify your Academixy email address',$body);$ok=(bool)($result['success']??false);return ['status'=>$ok&&!($result['delivered']??true)?'captured':($ok?'sent':'not_sent')];
        } catch(Throwable $error){error_log('Verification email was not sent after registration commit: '.$error->getMessage());return ['status'=>'not_sent'];}
    }

'''.replace("\n", newline)
            pattern = r"    private function sendWelcomeEmail\([\s\S]*?\r?\n    }\r?\n\r?\n    /\*\*\r?\n     \* Helper response methods"
            replacement = method + "    /**" + newline + "     * Helper response methods"
            text, count = re.subn(pattern, replacement, text, count=1)
            if count != 1: raise RuntimeError("Hosted registration mail method anchor changed")
        candidate = text.encode(); candidates[relative] = candidate
        out = candidate_dir / relative.replace("/", "__"); out.write_bytes(candidate)
        lint = subprocess.run(["php", "-l", str(out)], capture_output=True, text=True)
        if lint.returncode != 0: raise RuntimeError(f"Candidate PHP syntax failed: {relative}")
        manifest[relative] = {"before_sha256": digest(before), "candidate_sha256": digest(candidate), "bytes": len(candidate)}
    (evidence / "manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    if args.prepare_only:
        state.update({"status": "PREPARED_NOT_DEPLOYED", "manifest_sha256": digest((evidence / "manifest.json").read_bytes())})
        raise SystemExit(0)

    upload_order = [
        "api/middleware/AuthMiddleware.php", "api/controllers/AuthController.php",
        "api/middleware/RateLimitMiddleware.php", "api/controllers/RegistrationController.php",
        "api/routes/api.php", "api/index.php",
    ]
    for relative in upload_order:
        posix=PurePosixPath(relative); remote_dir=root+"/"+str(posix.parent);panel.upload_new(remote_dir,posix.name,candidates[relative],overwrite=True);state["uploaded"].append(relative)
        after=panel.call("Fileman","get_file_content",{"dir":remote_dir,"file":posix.name})["content"].encode()
        if digest(after)!=manifest[relative]["candidate_sha256"]:raise RuntimeError(f"Hosted delta byte verification failed: {relative}")
        state["verified"].append(relative)
    health,_=request("/api/health");invalid_status,invalid_body=request("/api/auth/verify-email",{"token":"invalid-hosted-delta"})
    invalid=json.loads(invalid_body) if invalid_body else None
    if health!=200 or invalid_status!=400 or not invalid or invalid.get("success") is not False:raise RuntimeError("Hosted delta public verification failed")
    state["public_checks"] += [{"check":"post_health","status":health},{"check":"invalid_token_rejected","status":invalid_status}]
    state.update({"status":"HOSTED_EMAIL_VERIFICATION_DELTA_DEPLOYED_AND_VERIFIED","manifest_sha256":digest((evidence/"manifest.json").read_bytes())})
except BaseException as error:
    if not isinstance(error, SystemExit) and state["uploaded"]:
        rollback_errors = []
        for relative in reversed(state["uploaded"]):
            try:
                posix = PurePosixPath(relative)
                remote_dir = root + "/" + str(posix.parent)
                panel.upload_new(remote_dir, posix.name, rollback[relative], overwrite=True)
                restored = panel.call("Fileman", "get_file_content", {"dir": remote_dir, "file": posix.name})["content"].encode()
                if digest(restored) != manifest[relative]["before_sha256"]:
                    raise RuntimeError("rollback byte verification failed")
                state["rolled_back"].append(relative)
            except BaseException as rollback_error:
                rollback_errors.append({"file": relative, "error": str(rollback_error)})
        state["rollback_errors"] = rollback_errors
    if not isinstance(error, SystemExit):
        state.update({"status":"STOPPED_REVIEW_REQUIRED","error_type":type(error).__name__,"error":str(error)})
    raise
finally:
    (evidence/"deployment-state.json").write_text(json.dumps(state,indent=2),encoding="utf-8")
    print(json.dumps({"evidence":str(evidence),**state},indent=2),flush=True)
