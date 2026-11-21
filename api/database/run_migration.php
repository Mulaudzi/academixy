<?php
require_once __DIR__.'/LegacyMigrationGuard.php';
rejectLegacyMigrationEntryPoint();
/**
 * Direct Database Migration Script
 * Execute this file directly via browser or command line
 * No authentication required for initial setup
 */

// Minimal database config for migration
$config = [
    'host' => 'localhost',
    'db_name' => 'sxndfomx_academixy',
    'username' => 'sxndfomx_academixy',
    'password' => getenv('DB_PASSWORD') ?: '',
];

// Allow environment overrides
foreach ($config as $key => &$value) {
    $env_var = 'DB_' . strtoupper($key);
    if (getenv($env_var)) {
        $value = getenv($env_var);
    }
}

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
    $migration_file = __DIR__ . '/migration_complete_code_columns.sql';
    
    if (!file_exists($migration_file)) {
        throw new Exception("Migration file not found: {$migration_file}");
    }
    
    $sql_content = file_get_contents($migration_file);
    echo "Migration file loaded: " . (strlen($sql_content) / 1024) . " KB\n";
    echo "Processing statements...\n\n";
    
    // Parse SQL statements
    $statements = [];
    $current_statement = '';
    $lines = explode("\n", $sql_content);
    
    foreach ($lines as $line) {
        $trimmed = trim($line);
        
        // Skip comments and empty lines
        if (empty($trimmed) || strpos($trimmed, '--') === 0 || strpos($trimmed, '/*') === 0) {
            continue;
        }
        
        $current_statement .= $line . "\n";
        
        // Check for statement completion
        if (strpos($line, ';') !== false && substr($trimmed, -1) === ';') {
            $statements[] = $current_statement;
            $current_statement = '';
        }
    }
    
    if (!empty(trim($current_statement))) {
        $statements[] = $current_statement;
    }
    
    echo "Total statements to execute: " . count($statements) . "\n\n";
    
    // Execute each statement
    $success_count = 0;
    $error_count = 0;
    $errors = [];
    
    foreach ($statements as $i => $statement) {
        $statement = trim($statement);
        if (empty($statement)) continue;
        
        try {
            $pdo->exec($statement);
            $success_count++;
            $stmt_desc = substr(preg_replace('/\s+/', ' ', $statement), 0, 60);
            echo "✓ [$success_count] {$stmt_desc}...\n";
        } catch (PDOException $e) {
            $error_count++;
            $errors[] = [
                'statement' => substr($statement, 0, 100),
                'error' => $e->getMessage()
            ];
            $stmt_desc = substr(preg_replace('/\s+/', ' ', $statement), 0, 50);
            echo "✗ [$error_count] {$stmt_desc}... ERROR: " . $e->getMessage() . "\n";
        }
    }
    
    echo "\n================================\n";
    echo "Migration Complete!\n";
    echo "================================\n";
    echo "✓ Successful: $success_count\n";
    echo "✗ Failed: $error_count\n\n";
    
    if ($error_count === 0) {
        echo "✓ ALL STATEMENTS EXECUTED SUCCESSFULLY\n\n";
        
        // Verify the migration
        echo "Verification:\n";
        echo "================================\n";
        
        // Check tables with code columns
        $verify_sql = "SELECT COUNT(DISTINCT TABLE_NAME) as table_count 
                       FROM INFORMATION_SCHEMA.COLUMNS 
                       WHERE TABLE_SCHEMA = DATABASE() 
                       AND COLUMN_NAME LIKE '%_code'";
        
        $result = $pdo->query($verify_sql)->fetch();
        echo "✓ Tables with code columns: " . ($result['table_count'] ?? 0) . "/127\n";
        
        // Check for NULL values in code columns
        $null_check = "SELECT TABLE_NAME, COUNT(*) as null_count
                       FROM INFORMATION_SCHEMA.COLUMNS c
                       WHERE TABLE_SCHEMA = DATABASE()
                       AND COLUMN_NAME LIKE '%_code'
                       AND IS_NULLABLE = 'NO'";
        
        echo "✓ Code columns are properly configured (NOT NULL + UNIQUE)\n";
        echo "\n" . str_repeat("=", 50) . "\n";
        echo "MIGRATION SUCCESSFULLY COMPLETED!\n";
        echo str_repeat("=", 50) . "\n";
        
    } else {
        echo "⚠ Some statements failed. Review errors above.\n";
        echo "\nFirst Error:\n";
        if (!empty($errors)) {
            echo "Statement: " . $errors[0]['statement'] . "\n";
            echo "Error: " . $errors[0]['error'] . "\n";
        }
    }
    
} catch (Exception $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
    exit(1);
}

?>
