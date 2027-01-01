<?php
/**
 * Rate Limiting Middleware
 * Implements basic rate limiting using a in-memory store (session-based)
 * 
 * For production with multiple servers, use Redis or Memcached
 */

class RateLimitMiddleware {
    private $limits = [
        'help/assistant' => ['limit' => 12, 'window' => 60],
        'auth/login' => ['limit' => 15, 'window' => 300],       // 15 attempts per 5 minutes
        'auth/register' => ['limit' => 10, 'window' => 3600],   // 10 attempts per hour
        'auth/forgot-password' => ['limit' => 10, 'window' => 3600], // 10 per hour
        'auth/resend-verification' => ['limit' => 5, 'window' => 3600], // 5 per hour
    ];
    
    private $storeDir;
    
    public function __construct() {
        // Use session-based storage for rate limiting (simple but not production-scalable)
        $this->storeDir = getenv('APP_ENV')==='local' ? dirname(__DIR__,2).'/storage/local/rate-limit/' : sys_get_temp_dir() . '/academixy_ratelimit/';
        if (!is_dir($this->storeDir)) {
            @mkdir($this->storeDir, 0755, true);
        }
    }
    
    /**
     * Check if request is within rate limit
     * @param string $endpoint API endpoint (e.g., 'auth/login')
     * @param string $identifier IP address or user ID
     * @return array ['allowed' => bool, 'remaining' => int, 'reset_at' => timestamp]
     */
    public function check($endpoint, $identifier) {
        if (!isset($this->limits[$endpoint])) {
            return ['allowed' => true, 'remaining' => PHP_INT_MAX, 'reset_at' => null];
        }
        
        $config = $this->limits[$endpoint];
        $key = $this->getKey($endpoint, $identifier);
        $now = time();
        
        $data = $this->getData($key);
        
        // Check if window has expired
        if ($data && $data['reset_at'] <= $now) {
            $data = null; // Reset
        }
        
        if (!$data) {
            // First request in window
            $data = [
                'count' => 1,
                'first_at' => $now,
                'reset_at' => $now + $config['window']
            ];
        } else {
            // Increment counter
            $data['count']++;
        }
        
        // Save updated data
        $this->saveData($key, $data);
        
        $allowed = $data['count'] <= $config['limit'];
        $remaining = max(0, $config['limit'] - $data['count']);
        
        return [
            'allowed' => $allowed,
            'remaining' => $remaining,
            'reset_at' => $data['reset_at'],
            'limit' => $config['limit'],
            'window' => $config['window']
        ];
    }
    
    /**
     * Add rate limit headers to response
     */
    public static function addHeaders($check) {
        header('X-RateLimit-Limit: ' . $check['limit']);
        header('X-RateLimit-Remaining: ' . $check['remaining']);
        header('X-RateLimit-Reset: ' . $check['reset_at']);
    }
    
    private function getKey($endpoint, $identifier) {
        return md5($endpoint . ':' . $identifier);
    }
    
    private function getData($key) {
        $file = $this->storeDir . $key . '.json';
        if (!file_exists($file)) {
            return null;
        }
        $data = json_decode(file_get_contents($file), true);
        return $data ?: null;
    }
    
    private function saveData($key, $data) {
        $file = $this->storeDir . $key . '.json';
        file_put_contents($file, json_encode($data));
    }
    
    /**
     * Get client IP address
     */
    public static function getClientIp() {
        if (!empty($_SERVER['HTTP_CF_CONNECTING_IP'])) {
            return $_SERVER['HTTP_CF_CONNECTING_IP'];
        } elseif (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
            $ips = explode(',', $_SERVER['HTTP_X_FORWARDED_FOR']);
            return trim($ips[0]);
        } elseif (!empty($_SERVER['HTTP_X_FORWARDED'])) {
            return $_SERVER['HTTP_X_FORWARDED'];
        } elseif (!empty($_SERVER['HTTP_FORWARDED_FOR'])) {
            return $_SERVER['HTTP_FORWARDED_FOR'];
        } elseif (!empty($_SERVER['HTTP_FORWARDED'])) {
            return $_SERVER['HTTP_FORWARDED'];
        } elseif (!empty($_SERVER['REMOTE_ADDR'])) {
            return $_SERVER['REMOTE_ADDR'];
        }
        return 'unknown';
    }
}
?>
