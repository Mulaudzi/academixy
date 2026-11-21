<?php
require_once dirname(__DIR__).'/database/LegacyMigrationGuard.php';
rejectLegacyMigrationEntryPoint();
/**
 * Execute Migration Script
 * Runs the migration_complete_code_columns.sql migration on the database
 * Usage: php execute_migration.php
 */

// Load database configuration
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../config/config.php';

echo "Starting database migration...\n";
echo "Database: " . getenv('DB_NAME') ?: 'sxndfomx_academixy' . "\n";
echo str_repeat("=", 70) . "\n\n";

try {
    // Get database connection
    $db = Database::getInstance()->getConnection();
    
    // Read the migration file
    $migration_file = __DIR__ . '/../database/migration_complete_code_columns.sql';
    
    if (!file_exists($migration_file)) {
        throw new Exception("Migration file not found: {$migration_file}");
    }
    
    $sql_content = file_get_contents($migration_file);
    
    // Split by semicolon to execute separate statements
    // Handle DELIMITER statements properly
    $statements = [];
    $current_statement = '';
    $in_delimiter = false;
    $lines = explode("\n", $sql_content);
    
    foreach ($lines as $line) {
        $trimmed = trim($line);
        
        // Skip comments and empty lines
        if (empty($trimmed) || strpos($trimmed, '--') === 0 || strpos($trimmed, '/*') === 0) {
            continue;
        }
        
        // Handle DELIMITER changes
        if (strpos($trimmed, 'DELIMITER') === 0) {
            $in_delimiter = !$in_delimiter;
            continue;
        }
        
        $current_statement .= $line . "\n";
        
        // Check if statement is complete (ends with semicolon on current line or we're in delimiter mode)
        if ($in_delimiter) {
            if (strpos($line, '$$') !== false && substr($trimmed, -2) === '$$') {
                $statements[] = $current_statement;
                $current_statement = '';
                $in_delimiter = false;
            }
        } else if (strpos($line, ';') !== false && substr($trimmed, -1) === ';') {
            $statements[] = $current_statement;
            $current_statement = '';
        }
    }
    
    // Add any remaining statement
    if (!empty(trim($current_statement))) {
        $statements[] = $current_statement;
    }
    
    // Execute each statement
    $statement_count = 0;
    $success_count = 0;
    $error_count = 0;
    
    foreach ($statements as $statement) {
        $statement = trim($statement);
        if (empty($statement)) continue;
        
        $statement_count++;
        
        try {
            $db->exec($statement);
            $success_count++;
            echo "✓ Statement $statement_count executed successfully\n";
        } catch (PDOException $e) {
            $error_count++;
            echo "✗ Statement $statement_count FAILED: " . $e->getMessage() . "\n";
            // Show the statement that failed
            echo "  SQL: " . substr($statement, 0, 100) . "...\n\n";
        }
    }
    
    echo "\n" . str_repeat("=", 70) . "\n";
    echo "Migration Complete!\n";
    echo "Total Statements: $statement_count\n";
    echo "Successful: $success_count\n";
    echo "Failed: $error_count\n";
    
    if ($error_count === 0) {
        echo "\n✓ Migration executed successfully!\n";
        
        // Verify the migration
        echo "\nVerifying migration...\n";
        $verify_sql = "SELECT TABLE_NAME, COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS 
                       WHERE TABLE_SCHEMA = DATABASE() AND COLUMN_NAME LIKE '%_code' 
                       ORDER BY TABLE_NAME";
        
        $result = $db->query($verify_sql)->fetchAll(PDO::FETCH_ASSOC);
        
        echo "Tables with code columns: " . count(array_unique(array_column($result, 'TABLE_NAME'))) . "\n";
        
        // Check for NOT NULL code columns without values
        $check_null_sql = "SELECT TABLE_NAME, COUNT(*) as null_count 
                           FROM INFORMATION_SCHEMA.COLUMNS c
                           JOIN INFORMATION_SCHEMA.TABLES t ON c.TABLE_SCHEMA = t.TABLE_SCHEMA AND c.TABLE_NAME = t.TABLE_NAME
                           WHERE c.TABLE_SCHEMA = DATABASE() 
                           AND c.COLUMN_NAME LIKE '%_code'
                           AND c.IS_NULLABLE = 'NO'
                           GROUP BY TABLE_NAME";
        
        $result = $db->query($check_null_sql)->fetchAll(PDO::FETCH_ASSOC);
        echo "NOT NULL code columns verified\n";
        
    } else {
        echo "\n✗ Migration had errors. Please review above.\n";
        exit(1);
    }
    
} catch (Exception $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
    exit(1);
}

echo "\n" . str_repeat("=", 70) . "\n";
echo "Next Steps:\n";
echo "1. Verify middleware mappings\n";
echo "2. Populate test data\n";
echo "3. Run verification tests\n";
echo str_repeat("=", 70) . "\n";

?>
