<?php
/**
 * System Health Controller - API health checks and diagnostics
 * Public endpoint to verify API deployment status
 */

require_once __DIR__ . '/../config/db.php';

class SystemHealthController {
    
    /**
     * Basic health check - returns API status
     * GET /api/health
     */
    public function check() {
        $startTime = microtime(true);
        
        $health = [
            'status' => 'healthy',
            'timestamp' => date('c'),
            'version' => '1.0.0',
            'php_version' => PHP_VERSION,
            'checks' => []
        ];
        
        // Check 1: PHP is running (if we get here, it's working)
        $health['checks']['php'] = [
            'status' => 'pass',
            'message' => 'PHP is running'
        ];
        
        // Check 2: Database connection
        try {
            $db = getDB();
            $stmt = $db->query("SELECT 1 as test");
            $result = $stmt->fetch(PDO::FETCH_ASSOC);
            
            if ($result && $result['test'] == 1) {
                $health['checks']['database'] = [
                    'status' => 'pass',
                    'message' => 'Database connection successful'
                ];
            } else {
                $health['checks']['database'] = [
                    'status' => 'fail',
                    'message' => 'Database query returned unexpected result'
                ];
                $health['status'] = 'unhealthy';
            }
        } catch (Exception $e) {
            $health['checks']['database'] = [
                'status' => 'fail',
                'message' => 'Database connection failed: ' . $e->getMessage()
            ];
            $health['status'] = 'unhealthy';
        }
        
        // Check 3: Key files exist
        $requiredFiles = [
            'config/db.php',
            'config/config.php',
            'middleware/AuthMiddleware.php',
            'routes/api.php'
        ];
        
        $missingFiles = [];
        foreach ($requiredFiles as $file) {
            $fullPath = __DIR__ . '/../' . $file;
            if (!file_exists($fullPath)) {
                $missingFiles[] = $file;
            }
        }
        
        if (empty($missingFiles)) {
            $health['checks']['files'] = [
                'status' => 'pass',
                'message' => 'All required files present'
            ];
        } else {
            $health['checks']['files'] = [
                'status' => 'fail',
                'message' => 'Missing files: ' . implode(', ', $missingFiles)
            ];
            $health['status'] = 'unhealthy';
        }
        
        // Check 4: Controllers loaded
        $controllers = [
            'AuthController',
            'StudentController',
            'TeacherController',
            'DashboardController'
        ];
        
        $missingControllers = [];
        foreach ($controllers as $controller) {
            if (!class_exists($controller)) {
                $missingControllers[] = $controller;
            }
        }
        
        if (empty($missingControllers)) {
            $health['checks']['controllers'] = [
                'status' => 'pass',
                'message' => 'Core controllers loaded'
            ];
        } else {
            $health['checks']['controllers'] = [
                'status' => 'warn',
                'message' => 'Some controllers not loaded: ' . implode(', ', $missingControllers)
            ];
        }
        
        // Response time
        $health['response_time_ms'] = round((microtime(true) - $startTime) * 1000, 2);
        
        // Set HTTP status based on health
        if ($health['status'] === 'unhealthy') {
            http_response_code(503);
        }
        
        // Wrap in proper response format
        return [
            'success' => true,
            'message' => 'System health check',
            'data' => $health
        ];
    }
    
    /**
     * Detailed health check with more diagnostics (requires auth for security)
     * GET /api/health/detailed
     */
    public function detailed() {
        $startTime = microtime(true);
        
        $health = $this->check();
        $health['detailed'] = true;
        
        // Additional checks for detailed view
        
        // Check: Memory usage
        $health['checks']['memory'] = [
            'status' => 'pass',
            'current_mb' => round(memory_get_usage(true) / 1024 / 1024, 2),
            'peak_mb' => round(memory_get_peak_usage(true) / 1024 / 1024, 2),
            'limit' => ini_get('memory_limit')
        ];
        
        // Check: Disk space (on uploads directory)
        $uploadsDir = __DIR__ . '/../uploads';
        if (is_dir($uploadsDir)) {
            $freeSpace = disk_free_space($uploadsDir);
            $totalSpace = disk_total_space($uploadsDir);
            $usedPercent = round((1 - $freeSpace / $totalSpace) * 100, 1);
            
            $health['checks']['disk'] = [
                'status' => $usedPercent > 90 ? 'warn' : 'pass',
                'free_gb' => round($freeSpace / 1024 / 1024 / 1024, 2),
                'total_gb' => round($totalSpace / 1024 / 1024 / 1024, 2),
                'used_percent' => $usedPercent
            ];
        }
        
        // Check: Database tables exist
        try {
            $db = getDB();
            $requiredTables = ['users', 'students', 'teachers', 'classes', 'schools'];
            $missingTables = [];
            
            foreach ($requiredTables as $table) {
                $stmt = $db->prepare("SHOW TABLES LIKE ?");
                $stmt->execute([$table]);
                if ($stmt->rowCount() === 0) {
                    $missingTables[] = $table;
                }
            }
            
            if (empty($missingTables)) {
                $health['checks']['tables'] = [
                    'status' => 'pass',
                    'message' => 'All required tables exist'
                ];
            } else {
                $health['checks']['tables'] = [
                    'status' => 'fail',
                    'message' => 'Missing tables: ' . implode(', ', $missingTables)
                ];
            }
            
            // Count records in key tables
            $stmt = $db->query("SELECT COUNT(*) as count FROM users");
            $userCount = $stmt->fetch(PDO::FETCH_ASSOC)['count'];
            
            $stmt = $db->query("SELECT COUNT(*) as count FROM students");
            $studentCount = $stmt->fetch(PDO::FETCH_ASSOC)['count'];
            
            $health['checks']['data'] = [
                'status' => 'info',
                'users' => (int)$userCount,
                'students' => (int)$studentCount
            ];
            
        } catch (Exception $e) {
            $health['checks']['tables'] = [
                'status' => 'fail',
                'message' => 'Could not check tables: ' . $e->getMessage()
            ];
        }
        
        // Server info
        $health['server'] = [
            'software' => $_SERVER['SERVER_SOFTWARE'] ?? 'unknown',
            'hostname' => gethostname(),
            'timezone' => date_default_timezone_get()
        ];
        
        // Update response time
        $health['response_time_ms'] = round((microtime(true) - $startTime) * 1000, 2);
        
        // Wrap in proper response format
        return [
            'success' => true,
            'message' => 'Detailed health check',
            'data' => $health
        ];
    }
    
    /**
     * Simple ping endpoint for uptime monitoring
     * GET /api/ping
     */
    public function ping() {
        return [
            'pong' => true,
            'timestamp' => time()
        ];
    }
}
