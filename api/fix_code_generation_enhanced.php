<?php
/**
 * Enhanced Code Generation Fix Script
 * 
 * Uses a more robust method that GUARANTEES mixed character sets
 */

require_once __DIR__ . '/config/db.php';

$db = Database::getInstance()->getConnection();

echo "\n========== ENHANCED CODE GENERATION FIX ==========\n\n";

// Enhanced code generation with guaranteed mixed characters
function generateCompliantCode() {
    $lower = 'abcdefghijklmnopqrstuvwxyz';
    $upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    $digits = '0123456789';
    
    // Always include at least one of each type
    $code = '';
    $code .= $lower[rand(0, strlen($lower) - 1)];   // 1 lowercase
    $code .= $upper[rand(0, strlen($upper) - 1)];   // 1 uppercase
    $code .= $digits[rand(0, strlen($digits) - 1)]; // 1 digit
    
    // Fill the rest randomly from all characters
    $allChars = $lower . $upper . $digits;
    for ($i = 3; $i < 13; $i++) {
        $code .= $allChars[rand(0, strlen($allChars) - 1)];
    }
    
    // Shuffle to avoid predictable patterns
    $code = str_shuffle($code);
    
    return $code;
}

// Find and fix any remaining non-compliant codes
$tablesToCheck = [
    'parents' => 'parent_code',
    'classes' => 'class_code',
    'subjects' => 'subject_code',
];

foreach ($tablesToCheck as $table => $codeColumn) {
    echo "Checking: {$table}.{$codeColumn}\n";
    echo str_repeat("-", 50) . "\n";
    
    // Find codes missing digits
    $stmt = $db->prepare("
        SELECT id, {$codeColumn} FROM {$table} 
        WHERE {$codeColumn} REGEXP '^[^0-9]*$'
    ");
    $stmt->execute();
    $problemRecords = $stmt->fetchAll(PDO::FETCH_ASSOC);
    
    if (!empty($problemRecords)) {
        echo "Found " . count($problemRecords) . " codes without digits\n";
        
        foreach ($problemRecords as $record) {
            $newCode = generateCompliantCode();
            
            // Ensure uniqueness
            $attempts = 0;
            while ($attempts < 10) {
                $checkStmt = $db->prepare("
                    SELECT COUNT(*) as count FROM {$table} 
                    WHERE {$codeColumn} = ? AND id != ?
                ");
                $checkStmt->execute([$newCode, $record['id']]);
                if ($checkStmt->fetch(PDO::FETCH_ASSOC)['count'] === 0) {
                    break;
                }
                $newCode = generateCompliantCode();
                $attempts++;
            }
            
            $updateStmt = $db->prepare("
                UPDATE {$table} SET {$codeColumn} = ? WHERE id = ?
            ");
            $updateStmt->execute([$newCode, $record['id']]);
            
            echo "   ✓ ID " . $record['id'] . ": '" . $record[$codeColumn] . "' → '{$newCode}'\n";
        }
    } else {
        echo "   ✅ All codes compliant\n";
    }
    
    echo "\n";
}

echo "✅ ENHANCED FIX COMPLETED\n\n";
?>
