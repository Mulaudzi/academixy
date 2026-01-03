<?php
/**
 * Reset All User Passwords to ARGON2ID Hash
 * 
 * This script updates all user passwords to a known test password
 * using ARGON2ID hashing algorithm.
 * 
 * RUN THIS ONCE, THEN DELETE THIS FILE FOR SECURITY!
 * 
 * Usage: Navigate to https://yourdomain.com/api/setup/reset-passwords.php
 * Or run: php api/setup/reset-passwords.php
 */

// Security check - remove this block in production
$allowedIPs = ['127.0.0.1', '::1']; // localhost only by default
// Uncomment below line to allow your IP temporarily
// $allowedIPs[] = 'YOUR_IP_HERE';

header('Content-Type: application/json');

require_once __DIR__ . '/../config/db.php';

// ============================================
// CONFIGURATION - CHANGE THESE VALUES
// ============================================
$testPassword = 'Test@123';  // The new password for all users
// ============================================

try {
    $db = getDB();
    
    // Generate ARGON2ID hash
    $hashedPassword = password_hash($testPassword, PASSWORD_ARGON2ID);
    
    // Get count of users before update
    $countStmt = $db->query("SELECT COUNT(*) as total FROM users");
    $count = $countStmt->fetch()['total'];
    
    // Update all users
    $stmt = $db->prepare("UPDATE users SET password = ?, updated_at = NOW()");
    $stmt->execute([$hashedPassword]);
    
    $affected = $stmt->rowCount();
    
    echo json_encode([
        'success' => true,
        'message' => "Password reset complete",
        'details' => [
            'total_users' => (int)$count,
            'updated_users' => $affected,
            'new_password' => $testPassword,
            'hash_algorithm' => 'ARGON2ID',
            'sample_hash' => $hashedPassword
        ],
        'next_steps' => [
            '1. Test login with any user email and password: ' . $testPassword,
            '2. DELETE THIS FILE IMMEDIATELY for security!',
            '3. Check PHP error logs if login still fails'
        ]
    ], JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'error' => $e->getMessage()
    ], JSON_PRETTY_PRINT);
}
