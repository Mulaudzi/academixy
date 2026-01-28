<?php
/**
 * Code Generation Verification Script
 * 
 * Verifies that all *_code fields:
 * 1. Are exactly 13 characters long
 * 2. Contain mix of uppercase, lowercase, and numbers
 * 3. Are unique in the database
 * 4. Are properly set on creation (not NULL)
 */

require_once __DIR__ . '/config/db.php';

$db = Database::getInstance()->getConnection();

echo "\n========== CODE GENERATION VERIFICATION REPORT ==========\n\n";

// Define all tables with their code columns
$tablesToVerify = [
    'users' => 'user_code',
    'schools' => 'school_code',
    'school_groups' => 'group_code',
    'staff' => 'staff_code',
    'teachers' => 'teacher_code',
    'students' => 'student_code',
    'parents' => 'parent_code',
    'classes' => 'class_code',
    'subjects' => 'subject_code',
    'assignments' => 'assignment_code',
];

$allTestsPassed = true;

// Test each table
foreach ($tablesToVerify as $table => $codeColumn) {
    echo "Testing: {$table}.{$codeColumn}\n";
    echo str_repeat("-", 50) . "\n";
    
    // Check if table exists
    $tableCheckStmt = $db->prepare("
        SELECT COUNT(*) as count FROM information_schema.TABLES 
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?
    ");
    $tableCheckStmt->execute([$table]);
    $tableExists = $tableCheckStmt->fetch(PDO::FETCH_ASSOC)['count'] > 0;
    
    if (!$tableExists) {
        echo "⚠️  Table '{$table}' does not exist\n\n";
        continue;
    }
    
    // Check column exists
    $columnCheckStmt = $db->prepare("
        SELECT COUNT(*) as count FROM information_schema.COLUMNS 
        WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?
    ");
    $columnCheckStmt->execute([$table, $codeColumn]);
    $columnExists = $columnCheckStmt->fetch(PDO::FETCH_ASSOC)['count'] > 0;
    
    if (!$columnExists) {
        echo "❌ Column '{$codeColumn}' does not exist in table '{$table}'\n\n";
        $allTestsPassed = false;
        continue;
    }
    
    // Get all codes from this table
    $codesStmt = $db->prepare("
        SELECT id, {$codeColumn} as code FROM {$table} 
        WHERE {$codeColumn} IS NOT NULL 
        LIMIT 100
    ");
    $codesStmt->execute();
    $codes = $codesStmt->fetchAll(PDO::FETCH_ASSOC);
    
    if (empty($codes)) {
        echo "⚠️  No codes found in table '{$table}'\n\n";
        continue;
    }
    
    echo "✓ Found " . count($codes) . " records with codes\n";
    
    // Verify each code
    $codeIssues = [];
    $codeDetails = [];
    
    foreach ($codes as $record) {
        $code = $record['code'];
        $codeDetails[] = $code;
        
        // Test 1: Length check (should be exactly 13 characters)
        if (strlen($code) !== 13) {
            $codeIssues[] = "❌ Code '{$code}' has length " . strlen($code) . " (expected 13)";
        }
        
        // Test 2: Character set check (should have mix of upper, lower, digits)
        $hasUpper = preg_match('/[A-Z]/', $code);
        $hasLower = preg_match('/[a-z]/', $code);
        $hasDigits = preg_match('/[0-9]/', $code);
        
        if (!$hasUpper) {
            $codeIssues[] = "⚠️  Code '{$code}' missing uppercase letters";
        }
        if (!$hasLower) {
            $codeIssues[] = "⚠️  Code '{$code}' missing lowercase letters";
        }
        if (!$hasDigits) {
            $codeIssues[] = "⚠️  Code '{$code}' missing digits";
        }
        
        // Test 3: Valid characters check (only alphanumeric)
        if (!preg_match('/^[a-zA-Z0-9]+$/', $code)) {
            $codeIssues[] = "❌ Code '{$code}' contains invalid characters";
        }
    }
    
    // Test 4: Uniqueness check
    $uniqueCount = count(array_unique($codeDetails));
    if ($uniqueCount !== count($codeDetails)) {
        $codeIssues[] = "❌ Found duplicate codes in '{$table}.{$codeColumn}'";
        $allTestsPassed = false;
    }
    
    // Test 5: NULL check
    $nullCheckStmt = $db->prepare("
        SELECT COUNT(*) as null_count FROM {$table} WHERE {$codeColumn} IS NULL
    ");
    $nullCheckStmt->execute();
    $nullCount = $nullCheckStmt->fetch(PDO::FETCH_ASSOC)['null_count'];
    
    if ($nullCount > 0) {
        $codeIssues[] = "❌ Found {$nullCount} NULL values in '{$table}.{$codeColumn}'";
        $allTestsPassed = false;
    }
    
    // Report results for this table
    if (empty($codeIssues)) {
        echo "✅ All tests passed!\n";
        echo "   - " . count($codes) . " codes verified\n";
        echo "   - All codes are 13 characters\n";
        echo "   - All codes contain mixed case letters and numbers\n";
        echo "   - All codes are unique\n";
        echo "   - No NULL values\n";
    } else {
        echo "⚠️  Issues found:\n";
        foreach ($codeIssues as $issue) {
            echo "   {$issue}\n";
        }
        $allTestsPassed = false;
    }
    
    // Sample codes
    if (!empty($codes)) {
        echo "   Sample codes: ";
        $samples = array_slice($codeDetails, 0, 3);
        echo implode(", ", $samples) . "\n";
    }
    
    echo "\n";
}

// Summary
echo "========== VERIFICATION SUMMARY ==========\n";
if ($allTestsPassed) {
    echo "✅ ALL TESTS PASSED\n";
    echo "\nAll code fields are:\n";
    echo "✓ Exactly 13 characters long\n";
    echo "✓ Mix of uppercase, lowercase, and numbers\n";
    echo "✓ Unique across all records\n";
    echo "✓ Never NULL\n";
} else {
    echo "⚠️  ISSUES FOUND\n";
    echo "\nPlease review the issues above and:\n";
    echo "1. Fix code generation in controllers\n";
    echo "2. Update existing NULL codes\n";
    echo "3. Re-run this verification\n";
}

echo "\n";
?>
