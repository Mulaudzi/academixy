<?php
/**
 * Database Schema Discovery - Simplified Version
 * 
 * Connects to the database and retrieves all tables with their columns,
 * types, constraints, and other metadata via information_schema.
 */

header('Content-Type: application/json');
error_reporting(E_ALL);
ini_set('display_errors', 0);

try {
    // Database connection parameters
    $host = 'localhost';
    $username = 'root';
    $password = '';
    $database = 'academixy_local';
    
    // Create PDO connection with specific options
    $dsn = "mysql:host=$host;dbname=$database;charset=utf8mb4";
    $options = [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
        PDO::MYSQL_ATTR_INIT_COMMAND => "SET SESSION sql_mode=''",
        PDO::MYSQL_ATTR_IGNORE_SPACE => false
    ];
    
    $conn = new PDO($dsn, $username, $password, $options);
    
    $schema = [
        'database' => $database,
        'server' => $host,
        'timestamp' => date('Y-m-d H:i:s'),
        'tables' => [],
        'summary' => [
            'total_tables' => 0,
            'total_columns' => 0,
            'total_rows' => 0
        ]
    ];
    
    // Get all tables
    $stmt = $conn->prepare("SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA = ?");
    $stmt->execute([$database]);
    $tables = $stmt->fetchAll();
    
    foreach ($tables as $tableRow) {
        $tableName = $tableRow['TABLE_NAME'];
        
        try {
            // Get table row count
            $countStmt = $conn->prepare("SELECT COUNT(*) as count FROM `$tableName`");
            $countStmt->execute();
            $countRow = $countStmt->fetch();
            $rowCount = $countRow['count'];
        } catch (Exception $e) {
            $rowCount = 0;
        }
        
        try {
            // Get table columns and constraints
            $colStmt = $conn->prepare("
                SELECT 
                    COLUMN_NAME,
                    COLUMN_TYPE,
                    IS_NULLABLE,
                    COLUMN_KEY,
                    COLUMN_DEFAULT,
                    EXTRA,
                    COLLATION_NAME,
                    COLUMN_COMMENT
                FROM information_schema.COLUMNS 
                WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
                ORDER BY ORDINAL_POSITION
            ");
            $colStmt->execute([$database, $tableName]);
            $columnsRows = $colStmt->fetchAll();
        } catch (Exception $e) {
            $columnsRows = [];
        }
        
        $columns = [];
        foreach ($columnsRows as $colRow) {
            $column = [
                'name' => $colRow['COLUMN_NAME'],
                'type' => $colRow['COLUMN_TYPE'],
                'nullable' => $colRow['IS_NULLABLE'] === 'YES',
                'key' => $colRow['COLUMN_KEY'] ?: 'NONE',
                'default' => $colRow['COLUMN_DEFAULT'],
                'extra' => $colRow['EXTRA'],
                'collation' => $colRow['COLLATION_NAME'],
                'comment' => $colRow['COLUMN_COMMENT']
            ];
            $columns[] = $column;
        }
        
        // Get indexes and constraints
        $idxStmt = $conn->prepare("
            SELECT 
                INDEX_NAME,
                COLUMN_NAME,
                SEQ_IN_INDEX,
                NON_UNIQUE
            FROM information_schema.STATISTICS 
            WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
            ORDER BY INDEX_NAME, SEQ_IN_INDEX
        ");
        $idxStmt->execute([$database, $tableName]);
        $indexesRows = $idxStmt->fetchAll();
        
        // Get indexes and constraints
        try {
            $idxStmt = $conn->prepare("
                SELECT 
                    INDEX_NAME,
                    COLUMN_NAME,
                    SEQ_IN_INDEX,
                    NON_UNIQUE
                FROM information_schema.STATISTICS 
                WHERE TABLE_SCHEMA = ? AND TABLE_NAME = ?
                ORDER BY INDEX_NAME, SEQ_IN_INDEX
            ");
            $idxStmt->execute([$database, $tableName]);
            $indexesRows = $idxStmt->fetchAll();
        } catch (Exception $e) {
            $indexesRows = [];
        }
        
        $indexes = [];
        foreach ($indexesRows as $idxRow) {
            $indexName = $idxRow['INDEX_NAME'];
            if (!isset($indexes[$indexName])) {
                $indexes[$indexName] = [
                    'name' => $indexName,
                    'columns' => [],
                    'unique' => $idxRow['NON_UNIQUE'] == 0
                ];
            }
            $indexes[$indexName]['columns'][] = $idxRow['COLUMN_NAME'];
        }
        
        // Get foreign key constraints
        try {
            $fkStmt = $conn->prepare("
                SELECT 
                    CONSTRAINT_NAME,
                    COLUMN_NAME,
                    REFERENCED_TABLE_NAME,
                    REFERENCED_COLUMN_NAME
                FROM information_schema.KEY_COLUMN_USAGE 
                WHERE TABLE_SCHEMA = ? 
                AND TABLE_NAME = ? 
                AND REFERENCED_TABLE_NAME IS NOT NULL
            ");
            $fkStmt->execute([$database, $tableName]);
            $fkRows = $fkStmt->fetchAll();
        } catch (Exception $e) {
            $fkRows = [];
        }
        
        $foreignKeys = [];
        foreach ($fkRows as $fkRow) {
            $foreignKeys[] = [
                'name' => $fkRow['CONSTRAINT_NAME'],
                'column' => $fkRow['COLUMN_NAME'],
                'references_table' => $fkRow['REFERENCED_TABLE_NAME'],
                'references_column' => $fkRow['REFERENCED_COLUMN_NAME']
            ];
        }
        
        $table = [
            'name' => $tableName,
            'rows' => $rowCount,
            'columns_count' => count($columns),
            'columns' => $columns,
            'indexes' => array_values($indexes),
            'foreign_keys' => $foreignKeys
        ];
        
        $schema['tables'][] = $table;
        $schema['summary']['total_tables']++;
        $schema['summary']['total_columns'] += count($columns);
        $schema['summary']['total_rows'] += $rowCount;
    }
    
    // Sort tables by name
    usort($schema['tables'], function($a, $b) {
        return strcmp($a['name'], $b['name']);
    });
    
    echo json_encode($schema, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES);
    $conn = null;
    
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'error' => true,
        'message' => $e->getMessage(),
        'timestamp' => date('Y-m-d H:i:s')
    ]);
}
?>
