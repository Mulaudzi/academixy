<?php
require_once __DIR__.'/LegacyMigrationGuard.php';
rejectLegacyMigrationEntryPoint();
/**
 * Seed Class Assignments for Students
 * Assigns students to classes based on available classes
 * This helps populate the class filter in the parent linking modal
 */

// Database configuration
$config = [
    'host' => '127.0.0.1',
    'db_name' => 'sxndfomx_academixy',
    'username' => 'sxndfomx_academixy',
    'password' => getenv('DB_PASSWORD') ?: '',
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
    
    // Get all classes
    $classes_stmt = $pdo->query("SELECT id, name, grade FROM classes ORDER BY grade, name");
    $classes = $classes_stmt->fetchAll();
    
    echo "Found " . count($classes) . " classes\n";
    echo "Sample classes:\n";
    foreach (array_slice($classes, 0, 5) as $class) {
        echo "  - {$class['name']} (Grade: {$class['grade']})\n";
    }
    echo "\n";
    
    // Check how many students don't have class assignments
    $check_stmt = $pdo->query("SELECT COUNT(*) as count FROM students WHERE class_id IS NULL OR class_id = 0");
    $result = $check_stmt->fetch();
    $students_without_class = $result['count'];
    
    echo "Students without class assignment: {$students_without_class}\n";
    
    if ($students_without_class > 0 && !empty($classes)) {
        echo "\nAssigning students to classes...\n";
        
        // Get students without class assignments, limit to avoid memory issues
        $students_stmt = $pdo->query("SELECT id FROM students WHERE class_id IS NULL OR class_id = 0 LIMIT 100");
        $students = $students_stmt->fetchAll();
        
        $update_count = 0;
        $class_index = 0;
        
        foreach ($students as $student) {
            // Distribute students evenly across classes
            $assigned_class = $classes[$class_index % count($classes)];
            
            $update_stmt = $pdo->prepare("UPDATE students SET class_id = ? WHERE id = ?");
            $update_stmt->execute([$assigned_class['id'], $student['id']]);
            
            $update_count++;
            $class_index++;
            
            if ($update_count % 10 === 0) {
                echo "  Assigned {$update_count} students...\n";
            }
        }
        
        echo "\n✓ Successfully assigned {$update_count} students to classes\n";
    } else {
        echo "\n✓ All students already have class assignments or no classes available\n";
    }
    
    echo "\nVerifying assignments...\n";
    
    // Verify the assignments
    $verify_stmt = $pdo->query("
        SELECT COUNT(DISTINCT s.class_id) as unique_classes, COUNT(s.id) as total_students
        FROM students s
        WHERE s.class_id IS NOT NULL AND s.class_id > 0
    ");
    $verify = $verify_stmt->fetch();
    
    echo "  Total students with class assignments: " . $verify['total_students'] . "\n";
    echo "  Unique classes assigned: " . $verify['unique_classes'] . "\n";
    
    echo "\n✓ Class seeding complete!\n";
    
} catch (Exception $e) {
    echo "✗ Error: " . $e->getMessage() . "\n";
    exit(1);
}
?>
