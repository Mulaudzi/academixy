<?php
require_once __DIR__.'/LegacyMigrationGuard.php';
rejectLegacyMigrationEntryPoint();
/**
 * User Profile Fields Migration Runner
 * Adds profile management fields to users table
 */

// Database configuration
$isLocal = true; // Assume local development
$config = [
    'host' => 'localhost',
    'db_name' => $isLocal ? 'academixy_local' : 'sxndfomx_academixy',
    'username' => $isLocal ? 'root' : 'sxndfomx_academixy',
    'password' => $isLocal ? '' : 'AcademixyFromIeosuia2026',
];

try {
    // Connect to database
    $dsn = "mysql:host={$config['host']};dbname={$config['db_name']};charset=utf8mb4";
    $pdo = new PDO($dsn, $config['username'], $config['password'], [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ]);
    
    echo "✓ Database connection successful\n";
    echo "================================\n\n";
    
    // Read migration file
    $migration_file = __DIR__ . '/migration_user_profile_fields.sql';
    
    if (!file_exists($migration_file)) {
        throw new Exception("Migration file not found: {$migration_file}");
    }
    
    $sql_content = file_get_contents($migration_file);
    echo "Executing migration: migration_user_profile_fields.sql\n";
    echo "File size: " . (strlen($sql_content) / 1024) . " KB\n\n";
    
    // Parse SQL statements
    $statements = [];
    $current_statement = '';
    $lines = explode("\n", $sql_content);
    
    foreach ($lines as $line) {
        $line = trim($line);
        
        // Skip empty lines and comments
        if (empty($line) || strpos($line, '--') === 0) {
            continue;
        }
        
        $current_statement .= ' ' . $line;
        
        // Check for statement end (semicolon)
        if (substr($line, -1) === ';') {
            $statements[] = trim($current_statement);
            $current_statement = '';
        }
    }
    
    // Execute statements
    $success_count = 0;
    $error_count = 0;
    $errors = [];
    
    foreach ($statements as $stmt) {
        if (empty($stmt)) continue;
        
        try {
            echo "Executing: " . substr($stmt, 0, 80) . "...\n";
            $pdo->exec($stmt);
            echo "  ✓ Success\n";
            $success_count++;
        } catch (PDOException $e) {
            echo "  ✗ Error: " . $e->getMessage() . "\n";
            $error_count++;
            $errors[] = [
                'statement' => $stmt,
                'error' => $e->getMessage()
            ];
        }
    }
    
    echo "\n================================\n";
    echo "Migration Complete!\n";
    echo "================================\n";
    echo "✓ Successful: $success_count\n";
    echo "✗ Failed: $error_count\n\n";
    
    if ($error_count === 0) {
        echo "✓ ALL STATEMENTS EXECUTED SUCCESSFULLY\n";
        echo "\nVerifying columns added...\n";
        
        // Verify columns
        $verify_sql = "SELECT COLUMN_NAME, DATA_TYPE, IS_NULLABLE 
                       FROM INFORMATION_SCHEMA.COLUMNS 
                       WHERE TABLE_SCHEMA = DATABASE() 
                       AND TABLE_NAME = 'users'
                       AND COLUMN_NAME IN ('title', 'bio', 'role')
                       ORDER BY COLUMN_NAME";
        
        $result = $pdo->query($verify_sql)->fetchAll();
        if (count($result) === 3) {
            echo "✓ All columns successfully added:\n";
            foreach ($result as $col) {
                echo "  - {$col['COLUMN_NAME']} ({$col['DATA_TYPE']}, {$col['IS_NULLABLE']})\n";
            }
        }
        
        echo "\n" . str_repeat("=", 50) . "\n";
        echo "✓ USER PROFILE MIGRATION COMPLETED SUCCESSFULLY!\n";
        echo str_repeat("=", 50) . "\n";
    } else {
        echo "⚠ Some statements failed. Review errors above.\n";
        if (!empty($errors)) {
            echo "\nFirst Error:\n";
            echo "Error: " . $errors[0]['error'] . "\n";
        }
    }
    
} catch (Exception $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
    exit(1);
}
?>
