<?php
/**
 * Migration Execution Handler - Web-based
 * POST /api/setup/execute_migration.php
 * No authentication required for initial setup
 */

// Enable error reporting for debugging
ini_set('display_errors', 0);
error_reporting(E_ALL);

// Set response headers
header('Content-Type: application/json; charset=UTF-8');

// Get the database connection using existing config
try {
    require_once __DIR__ . '/../../config/db.php';
    $db = Database::getInstance()->getConnection();
    
    // Verify connection
    $testQuery = $db->query("SELECT 1");
    if (!$testQuery) {
        throw new Exception("Database connection failed");
    }
    
    echo json_encode([
        'success' => true,
        'message' => 'Database migration handler ready',
        'status' => 'connected',
        'timestamp' => date('c')
    ]);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'Connection Error: ' . $e->getMessage(),
        'error_detail' => $e->getFile() . ':' . $e->getLine()
    ]);
}
?>
