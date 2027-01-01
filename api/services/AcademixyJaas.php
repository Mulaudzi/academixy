<?php
declare(strict_types=1);

final class AcademixyJaas {
    private const ORIGIN = 'https://8x8.vc';
    private function __construct(
        public readonly string $app,
        private readonly string $kid,
        private readonly OpenSSLAsymmetricKey $key,
        private readonly string $webhookSecret
    ) {}

    public static function fromEnvironment(): ?self {
        if (getenv('ACADEMIXY_JAAS_PILOT_ENABLED') !== 'true'
            || getenv('ACADEMIXY_JAAS_PRIVATE_ROOM_VERIFIED') !== 'true') return null;
        $app = (string)getenv('ACADEMIXY_JAAS_APP_ID');
        $kid = (string)getenv('ACADEMIXY_JAAS_KEY_ID');
        $path = (string)getenv('ACADEMIXY_JAAS_PRIVATE_KEY_PATH');
        $secret = (string)getenv('ACADEMIXY_JAAS_WEBHOOK_SECRET');
        if (!preg_match('/\Avpaas-magic-cookie-[a-f0-9]{32}\z/', $app)
            || !preg_match('~\A'.preg_quote($app, '~').'/[a-f0-9]{6,64}\z~', $kid)
            || strlen($secret) < 32 || $path === '' || !is_readable($path)) return null;
        $realPath = realpath($path);
        $root = realpath(dirname(__DIR__, 2));
        $docroot = realpath($_SERVER['DOCUMENT_ROOT'] ?? '') ?: $root;
        if (!$realPath || !$root || !$docroot || is_link($path)
            || str_starts_with(strtolower($realPath), strtolower($root).DIRECTORY_SEPARATOR)
            || str_starts_with(strtolower($realPath), strtolower($docroot).DIRECTORY_SEPARATOR)
            || (DIRECTORY_SEPARATOR === '/' && (fileperms($realPath) & 0077) !== 0)) return null;
        $pem = @file_get_contents($realPath, false, null, 0, 16384);
        $key = is_string($pem) ? openssl_pkey_get_private($pem) : false;
        $details = $key ? openssl_pkey_get_details($key) : false;
        if (!$details || $details['type'] !== OPENSSL_KEYTYPE_RSA || $details['bits'] < 2048) return null;
        return new self($app, $kid, $key, $secret);
    }

    public function ticket(string $room, string $participant, bool $moderator, int $ends, bool $recording = false): string {
        return $this->sign([
            'room'=>$room,
            'context'=>[
                'room'=>['regex'=>false],
                'user'=>['id'=>$participant, 'name'=>$moderator ? 'Facilitator' : 'Learner', 'moderator'=>$moderator ? 'true' : 'false'],
                'features'=>['recording'=>$moderator && $recording] + array_fill_keys(['transcription','livestreaming','outbound-call','sip-outbound-call','inbound-call','file-upload','list-visitors'], false)
            ],
        ], min($ends, time()+120));
    }

    public function ban(string $participant): bool {
        if (!preg_match('/\Aacx-[a-f0-9]{32}\z/', $participant)) return false;
        return $this->command('/v1/_jaas/jaccess/v1/access-management/'.$this->app.'/ban/user/'.$participant);
    }

    public function kick(string $room, string $endpoint): bool {
        if (!preg_match('/\Aac[xq]-[a-f0-9]{32}\z/', $room) || !preg_match('/\A[A-Za-z0-9_-]{1,80}\z/', $endpoint)) return false;
        return $this->command('/v1/_jaas/conference-commands/v1/meeting', [
            'action'=>'KICK_PARTICIPANT',
            'payload'=>['conferenceFullName'=>$room.'@conference.'.$this->app.'.8x8.vc','participantId'=>$endpoint],
        ]);
    }

    public function authenticWebhook(string $body, string $header, int $now): bool {
        if (strlen($body) > 65536 || strlen($header) > 2048) return false;
        $timestamp = null;
        $signatures = [];
        foreach (explode(',', $header) as $field) {
            if (preg_match('/\At=(\d{1,12})\z/', trim($field), $parts)) {
                if ($timestamp !== null) return false;
                $timestamp = $parts[1];
            } elseif (preg_match('/\Av(\d+)=([A-Za-z0-9+\/]+={0,2})\z/', trim($field), $parts)) {
                if ($parts[1] === '1') $signatures[] = $parts[2];
            } else {
                return false;
            }
        }
        if ($timestamp === null || abs($now-(int)$timestamp) > 300) return false;
        $expected = base64_encode(hash_hmac('sha256', $timestamp.'.'.$body, $this->webhookSecret, true));
        foreach ($signatures as $signature) {
            if (hash_equals($expected, $signature)) return true;
        }
        return false;
    }

    private function sign(array $claims, int $expiry): string {
        $encode = static fn(string $value): string => rtrim(strtr(base64_encode($value), '+/', '-_'), '=');
        $claims += ['iss'=>'chat','aud'=>'jitsi','sub'=>$this->app,'iat'=>time(),'nbf'=>time()-5,'exp'=>$expiry,'jti'=>bin2hex(random_bytes(16))];
        $data = $encode(json_encode(['alg'=>'RS256','typ'=>'JWT','kid'=>$this->kid], JSON_THROW_ON_ERROR))
            .'.'.$encode(json_encode($claims, JSON_THROW_ON_ERROR));
        if (!openssl_sign($data, $signature, $this->key, OPENSSL_ALGO_SHA256)) throw new RuntimeException('Meeting signing unavailable');
        return $data.'.'.$encode($signature);
    }

    private function command(string $path, ?array $body = null): bool {
        if (!function_exists('curl_init')) return false;
        $request = curl_init(self::ORIGIN.$path);
        if (!$request) return false;
        try {
            $headers = ['Authorization: Bearer '.$this->sign(['admin'=>true], time()+30)];
            if ($body !== null) $headers[] = 'Content-Type: application/json';
            $size = 0;
            $options = [
                CURLOPT_POST=>true, CURLOPT_HTTPHEADER=>$headers, CURLOPT_TIMEOUT=>5, CURLOPT_CONNECTTIMEOUT=>2,
                CURLOPT_FOLLOWLOCATION=>false, CURLOPT_PROXY=>'', CURLOPT_SSL_VERIFYPEER=>true, CURLOPT_SSL_VERIFYHOST=>2,
                CURLOPT_WRITEFUNCTION=>static function ($handle, string $chunk) use (&$size): int {
                    $size += strlen($chunk);
                    return $size <= 16384 ? strlen($chunk) : 0;
                },
            ];
            if ($body !== null) $options[CURLOPT_POSTFIELDS] = json_encode($body, JSON_THROW_ON_ERROR);
            if (!curl_setopt_array($request, $options) || curl_exec($request) === false) return false;
            return in_array(curl_getinfo($request, CURLINFO_RESPONSE_CODE), [200,201,204], true);
        } finally {
            curl_close($request);
        }
    }
}
