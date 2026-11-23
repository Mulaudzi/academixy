<?php
/**
 * JWT Authentication Middleware
 */

require_once __DIR__ . '/../config/config.php';

class AuthMiddleware {
    
    public static function authenticate() {
        $headers = getallheaders();
        $authHeader = $headers['Authorization'] ?? $headers['authorization'] ?? '';
        
        if (empty($authHeader)) {
            self::unauthorized('No authorization header provided');
        }
        
        if (!preg_match('/Bearer\s+(.*)$/i', $authHeader, $matches)) {
            self::unauthorized('Invalid authorization format');
        }
        
        $token = $matches[1];
        $payload = self::verifyToken($token);
        
        if (!$payload) {
            self::unauthorized('Invalid or expired token');
        }
        if (($payload['type'] ?? 'access') !== 'access' || empty($payload['user_id']) || empty($payload['role'])) self::unauthorized('Access token required');
        $payload['id'] = $payload['user_id'];
        require_once __DIR__.'/../config/db.php';
        $q=getDB()->prepare("SELECT status,school_id,session_version FROM users WHERE id=?");$q->execute([$payload['user_id']]);$account=$q->fetch();
        if(!$account||$account['status']!=='active')self::unauthorized('Account is not active');
        if((int)($payload['session_version']??0)!==(int)$account['session_version'])self::unauthorized('Session was invalidated');
        $q=getDB()->prepare('SELECT token_hash FROM revoked_access_tokens WHERE token_hash=? AND expires_at>NOW()');$q->execute([hash('sha256',$token)]);if($q->fetch())self::unauthorized('Session was logged out');
        if((int)$account['school_id']!==(int)($payload['school_id']??0)){$q=getDB()->prepare('SELECT id FROM user_school_access WHERE user_id=? AND school_id=? AND (access_expires_at IS NULL OR access_expires_at>NOW())');$q->execute([$payload['user_id'],$payload['school_id']??0]);if(!$q->fetch())self::unauthorized('School membership is no longer active');}
        $q=getDB()->prepare('SELECT ur.user_id FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? AND r.role_name=?');$q->execute([$payload['user_id'],$payload['role']]);if(!$q->fetch())self::unauthorized('Role is no longer active');
        $q=getDB()->prepare("SELECT setting_value FROM system_settings WHERE school_id=? AND setting_key='security' ORDER BY id DESC LIMIT 1");$q->execute([$payload['school_id']??null]);$settings=json_decode($q->fetchColumn()?:'{}',true);
        if(isset($settings['session_timeout'])&&time()-(int)($payload['iat']??0)>(int)$settings['session_timeout']*60)self::unauthorized('Session expired');
        
        return $payload;
    }
    
    public static function verifyToken($token) {
        $parts = explode('.', $token);
        if (count($parts) !== 3) {
            return false;
        }
        
        list($headerB64, $payloadB64, $signatureB64) = $parts;
        $header=json_decode(self::base64UrlDecode($headerB64),true);
        if(($header['alg']??'')!=='HS256'||($header['typ']??'')!=='JWT')return false;
        
        $signature = self::base64UrlDecode($signatureB64);
        $expectedSignature = hash_hmac('sha256', "$headerB64.$payloadB64", JWT_SECRET, true);
        
        if (!hash_equals($signature, $expectedSignature)) {
            return false;
        }
        
        $payload = json_decode(self::base64UrlDecode($payloadB64), true);
        
        if (!$payload || !isset($payload['exp']) || $payload['exp'] < time()) {
            return false;
        }
        
        return $payload;
    }
    
    public static function generateToken($userId, $email, $role, $schoolId = null) {
        $header = self::base64UrlEncode(json_encode([
            'alg' => 'HS256',
            'typ' => 'JWT'
        ]));
        
        $payload = self::base64UrlEncode(json_encode([
            'user_id' => $userId,
            'type' => 'access',
            'jti' => bin2hex(random_bytes(12)),
            'session_version' => self::sessionVersion($userId),
            'email' => $email,
            'role' => $role,
            'school_id' => $schoolId,
            'iat' => time(),
            'exp' => time() + JWT_EXPIRY
        ]));
        
        $signature = self::base64UrlEncode(
            hash_hmac('sha256', "$header.$payload", JWT_SECRET, true)
        );
        
        return "$header.$payload.$signature";
    }
    
    public static function generateRefreshToken($userId, $schoolId = null) {
        $header = self::base64UrlEncode(json_encode([
            'alg' => 'HS256',
            'typ' => 'JWT'
        ]));
        
        $payload = self::base64UrlEncode(json_encode([
            'user_id' => $userId,
            'type' => 'refresh',
            'jti' => bin2hex(random_bytes(12)),
            'school_id' => $schoolId,
            'session_version' => self::sessionVersion($userId),
            'iat' => time(),
            'exp' => time() + JWT_REFRESH_EXPIRY
        ]));
        
        $signature = self::base64UrlEncode(
            hash_hmac('sha256', "$header.$payload", JWT_SECRET, true)
        );
        
        $token="$header.$payload.$signature";
        getDB()->prepare('INSERT INTO refresh_tokens(user_id,token,expires_at) VALUES(?,?,FROM_UNIXTIME(?))')->execute([$userId,hash('sha256',$token),time()+JWT_REFRESH_EXPIRY]);
        return $token;
    }

    public static function generateEmailVerificationToken($userId, $email): string {
        $header = self::base64UrlEncode(json_encode([
            'alg' => 'HS256',
            'typ' => 'JWT'
        ]));
        $payload = self::base64UrlEncode(json_encode([
            'user_id' => (int)$userId,
            'email' => strtolower(trim((string)$email)),
            'type' => 'email_verification',
            'iat' => time(),
            'exp' => time() + 86400
        ]));
        $signature = self::base64UrlEncode(
            hash_hmac('sha256', "$header.$payload", JWT_SECRET, true)
        );
        return "$header.$payload.$signature";
    }

    public static function verifyEmailVerificationToken($token) {
        $payload = self::verifyToken((string)$token);
        if (!$payload || ($payload['type'] ?? '') !== 'email_verification'
            || empty($payload['user_id']) || empty($payload['email'])) return false;
        return $payload;
    }
    private static function sessionVersion($userId): int {require_once __DIR__.'/../config/db.php';$q=getDB()->prepare('SELECT session_version FROM users WHERE id=?');$q->execute([$userId]);return(int)$q->fetchColumn();}
    
    private static function base64UrlEncode($data) {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }
    
    private static function base64UrlDecode($data) {
        return base64_decode(strtr($data, '-_', '+/') . str_repeat('=', 3 - (3 + strlen($data)) % 4));
    }
    
    private static function unauthorized($message) {
        http_response_code(401);
        header('Content-Type: application/json');
        echo json_encode([
            'success' => false,
            'message' => $message,
            'data' => null
        ]);
        exit;
    }
}
