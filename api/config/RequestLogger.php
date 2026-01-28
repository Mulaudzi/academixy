<?php
/**
 * Request Logging Utility
 * Logs all API requests to database for monitoring and debugging
 */

class RequestLogger {
    private $db;
    private $logsDir;
    
    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->logsDir = __DIR__ . '/../logs/';
        
        // Create logs directory if it doesn't exist
        if (!is_dir($this->logsDir)) {
            @mkdir($this->logsDir, 0755, true);
        }
    }
    
    /**
     * Log a request
     */
    public function logRequest($method, $endpoint, $statusCode, $userId = null, $details = []) {
        try {
            $timestamp = date('Y-m-d H:i:s');
            $clientIp = $this->getClientIp();
            $responseTime = isset($_SERVER['REQUEST_TIME_FLOAT']) 
                ? round((microtime(true) - $_SERVER['REQUEST_TIME_FLOAT']) * 1000, 2) 
                : 0;
            
            // Log to file (always, for persistence)
            $this->logToFile($method, $endpoint, $statusCode, $clientIp, $userId, $responseTime, $details);
            
            // Log to database (if configured)
            $this->logToDatabase($method, $endpoint, $statusCode, $clientIp, $userId, $responseTime, $details);
        } catch (Exception $e) {
            error_log("Failed to log request: " . $e->getMessage());
        }
    }
    
    /**
     * Log to file system
     */
    private function logToFile($method, $endpoint, $statusCode, $clientIp, $userId, $responseTime, $details) {
        $logFile = $this->logsDir . 'requests_' . date('Y-m-d') . '.log';
        
        $entry = json_encode([
            'timestamp' => date('Y-m-d H:i:s'),
            'method' => $method,
            'endpoint' => $endpoint,
            'status' => $statusCode,
            'client_ip' => $clientIp,
            'user_id' => $userId,
            'response_time_ms' => $responseTime,
            'details' => $details
        ]) . "\n";
        
        file_put_contents($logFile, $entry, FILE_APPEND | LOCK_EX);
    }
    
    /**
     * Log to database
     */
    private function logToDatabase($method, $endpoint, $statusCode, $clientIp, $userId, $responseTime, $details) {
        try {
            // Only log significant requests (errors, or every 100th successful request to save space)
            if ($statusCode >= 400 || rand(1, 100) === 1) {
                $stmt = $this->db->prepare("
                    INSERT INTO request_logs 
                    (method, endpoint, status_code, client_ip, user_id, response_time_ms, details, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, NOW())
                ");
                
                $stmt->execute([
                    $method,
                    substr($endpoint, 0, 255),
                    $statusCode,
                    $clientIp,
                    $userId,
                    $responseTime,
                    json_encode($details)
                ]);
            }
        } catch (Exception $e) {
            // Silently fail - don't interrupt API if DB logging fails
        }
    }
    
    /**
     * Get request logs
     */
    public function getLogs($filters = []) {
        try {
            $sql = "SELECT * FROM request_logs WHERE 1=1";
            $params = [];
            
            if (!empty($filters['method'])) {
                $sql .= " AND method = ?";
                $params[] = $filters['method'];
            }
            
            if (!empty($filters['status'])) {
                $sql .= " AND status_code = ?";
                $params[] = $filters['status'];
            }
            
            if (!empty($filters['user_id'])) {
                $sql .= " AND user_id = ?";
                $params[] = $filters['user_id'];
            }
            
            if (!empty($filters['client_ip'])) {
                $sql .= " AND client_ip = ?";
                $params[] = $filters['client_ip'];
            }
            
            $sql .= " ORDER BY created_at DESC LIMIT " . ($filters['limit'] ?? 100);
            
            $stmt = $this->db->prepare($sql);
            $stmt->execute($params);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }
    
    /**
     * Get request statistics
     */
    public function getStats($hours = 24) {
        try {
            $stmt = $this->db->prepare("
                SELECT 
                    method,
                    status_code,
                    COUNT(*) as count,
                    AVG(response_time_ms) as avg_response_time,
                    MAX(response_time_ms) as max_response_time
                FROM request_logs
                WHERE created_at >= DATE_SUB(NOW(), INTERVAL ? HOUR)
                GROUP BY method, status_code
                ORDER BY count DESC
            ");
            $stmt->execute([$hours]);
            return $stmt->fetchAll(PDO::FETCH_ASSOC);
        } catch (Exception $e) {
            return [];
        }
    }
    
    /**
     * Get client IP
     */
    private function getClientIp() {
        if (!empty($_SERVER['HTTP_CF_CONNECTING_IP'])) {
            return $_SERVER['HTTP_CF_CONNECTING_IP'];
        } elseif (!empty($_SERVER['HTTP_X_FORWARDED_FOR'])) {
            $ips = explode(',', $_SERVER['HTTP_X_FORWARDED_FOR']);
            return trim($ips[0]);
        } elseif (!empty($_SERVER['REMOTE_ADDR'])) {
            return $_SERVER['REMOTE_ADDR'];
        }
        return 'unknown';
    }
}
?>
