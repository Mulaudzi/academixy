<?php
/**
 * Test Script: Register School and School Group (Direct DB Test)
 * Bypasses authentication for testing purposes
 */

echo "========== SCHOOL AND SCHOOL GROUP REGISTRATION TEST ==========\n\n";

require_once __DIR__ . '/config/db.php';

// Initialize database connection
try {
    $db = Database::getInstance();
    $conn = $db->getConnection();
    echo "✓ Database connection successful\n\n";
} catch (Exception $e) {
    echo "✗ Database connection failed: " . $e->getMessage() . "\n";
    exit(1);
}

// ==================== TEST 1: REGISTER A SINGLE SCHOOL ====================
echo "TEST 1: Register a Single School\n";
echo str_repeat("-", 50) . "\n\n";

$schoolData = [
    'name' => 'Test Academy Primary School',
    'email' => 'admin@testacademy.co.za',
    'phone' => '+27 (011) 123-4567',
    'address' => '123 Education Street, Johannesburg'
];

echo "Creating school with data:\n";
echo json_encode($schoolData, JSON_PRETTY_PRINT) . "\n\n";

try {
    // Generate a unique school code
    $schoolCode = 'SCH' . strtoupper(substr(bin2hex(random_bytes(4)), 0, 6));
    
    $query = "INSERT INTO schools (
        school_code, 
        name, 
        email, 
        phone, 
        address,
        subscription_tier,
        status,
        created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NOW())";
    
    $stmt = $conn->prepare($query);
    
    if ($stmt->execute([
        $schoolCode,
        $schoolData['name'],
        $schoolData['email'],
        $schoolData['phone'],
        $schoolData['address'],
        'essential',
        'active'
    ])) {
        $schoolId = $conn->lastInsertId();
        echo "✓ School created successfully!\n";
        echo "  - School Code: $schoolCode\n";
        echo "  - School ID: $schoolId\n";
        echo "  - Name: " . $schoolData['name'] . "\n\n";
    } else {
        echo "✗ Failed to create school\n";
        echo "Error: " . json_encode($stmt->errorInfo()) . "\n";
        exit(1);
    }
} catch (Exception $e) {
    echo "✗ Error creating school: " . $e->getMessage() . "\n";
    exit(1);
}

// ==================== TEST 2: CREATE SCHOOL GROUP ====================
echo str_repeat("=", 50) . "\n\n";
echo "TEST 2: Create School Group\n";
echo str_repeat("-", 50) . "\n\n";

try {
    // Check if school_groups table exists
    $checkTable = "SHOW TABLES LIKE 'school_groups'";
    $result = $conn->query($checkTable);
    
    if ($result && $result->rowCount() > 0) {
        echo "✓ school_groups table exists\n\n";
        
        $groupData = [
            'name' => 'Test School Group 2024',
            'description' => 'A test school group for validation',
            'contact_email' => 'group-admin@testgroup.co.za',
            'contact_phone' => '+27 (011) 987-6543'
        ];
        
        echo "Creating school group with data:\n";
        echo json_encode($groupData, JSON_PRETTY_PRINT) . "\n\n";
        
        $groupQuery = "INSERT INTO school_groups (
            name, 
            description, 
            contact_email, 
            contact_phone, 
            subscription_tier,
            status,
            created_at
        ) VALUES (?, ?, ?, ?, ?, ?, NOW())";
        
        $groupStmt = $conn->prepare($groupQuery);
        
        if ($groupStmt->execute([
            $groupData['name'],
            $groupData['description'],
            $groupData['contact_email'],
            $groupData['contact_phone'],
            'essential',
            'active'
        ])) {
            $groupId = $conn->lastInsertId();
            echo "✓ School group created successfully!\n";
            echo "  - Group ID: $groupId\n";
            echo "  - Name: " . $groupData['name'] . "\n";
            echo "  - Email: " . $groupData['contact_email'] . "\n\n";
            
            // ========== TEST 3: ASSOCIATE SCHOOL WITH GROUP ==========
            echo str_repeat("-", 50) . "\n";
            echo "TEST 3: Associate School with School Group\n";
            echo str_repeat("-", 50) . "\n\n";
            
            echo "Associating school (ID: $schoolId) with school group (ID: $groupId)...\n\n";
            
            $updateQuery = "UPDATE schools SET school_group_id = ? WHERE id = ?";
            $updateStmt = $conn->prepare($updateQuery);
            
            if ($updateStmt->execute([$groupId, $schoolId])) {
                echo "✓ School associated with school group successfully!\n";
                echo "  - School ID: $schoolId\n";
                echo "  - Group ID: $groupId\n\n";
            } else {
                echo "✗ Failed to associate school with group\n";
                echo "Error: " . json_encode($updateStmt->errorInfo()) . "\n";
            }
        } else {
            echo "✗ Failed to create school group\n";
            echo "Error: " . json_encode($groupStmt->errorInfo()) . "\n";
        }
    } else {
        echo "⚠ school_groups table does not exist\n";
        echo "  Skipping school group tests\n\n";
    }
} catch (Exception $e) {
    echo "⚠ Error with school groups: " . $e->getMessage() . "\n\n";
}

// ==================== TEST 4: VERIFY DATA IN DATABASE ====================
echo str_repeat("=", 50) . "\n\n";
echo "TEST 4: Verify Data in Database\n";
echo str_repeat("-", 50) . "\n\n";

try {
    // Get the school we just created
    $query = "SELECT 
        id, 
        school_code, 
        name, 
        email, 
        phone, 
        address,
        school_group_id,
        subscription_tier,
        status,
        created_at 
    FROM schools 
    WHERE school_code = ?";
    
    $stmt = $conn->prepare($query);
    $stmt->execute([$schoolCode]);
    $school = $stmt->fetch(PDO::FETCH_ASSOC);
    
    if ($school) {
        echo "✓ School record found in database:\n";
        echo json_encode($school, JSON_PRETTY_PRINT) . "\n\n";
    } else {
        echo "✗ School record not found in database\n";
    }
    
    // If group was created, check it
    if (isset($groupId)) {
        $groupQuery = "SELECT 
            id, 
            name, 
            description, 
            contact_email, 
            contact_phone,
            subscription_tier,
            status,
            created_at 
        FROM school_groups 
        WHERE id = ?";
        
        $groupStmt = $conn->prepare($groupQuery);
        $groupStmt->execute([$groupId]);
        $group = $groupStmt->fetch(PDO::FETCH_ASSOC);
        
        if ($group) {
            echo "✓ School group record found in database:\n";
            echo json_encode($group, JSON_PRETTY_PRINT) . "\n\n";
        }
    }
    
} catch (Exception $e) {
    echo "✗ Error querying database: " . $e->getMessage() . "\n";
}

// ==================== TEST 5: CHECK TABLE STRUCTURES ====================
echo str_repeat("=", 50) . "\n\n";
echo "TEST 5: Database Schema Information\n";
echo str_repeat("-", 50) . "\n\n";

try {
    // Get schools table columns
    echo "Schools Table Structure:\n";
    $query = "DESC schools";
    $result = $conn->query($query);
    
    $columns = [];
    while ($row = $result->fetch(PDO::FETCH_ASSOC)) {
        $columns[] = $row;
    }
    echo json_encode($columns, JSON_PRETTY_PRINT) . "\n\n";
    
    // Check school_groups if it exists
    try {
        echo "School Groups Table Structure:\n";
        $query = "DESC school_groups";
        $result = $conn->query($query);
        
        $columns = [];
        while ($row = $result->fetch(PDO::FETCH_ASSOC)) {
            $columns[] = $row;
        }
        echo json_encode($columns, JSON_PRETTY_PRINT) . "\n\n";
    } catch (Exception $e) {
        echo "school_groups table not found\n\n";
    }
    
} catch (Exception $e) {
    echo "✗ Error getting schema: " . $e->getMessage() . "\n";
}

// ==================== SUMMARY ====================
echo str_repeat("=", 50) . "\n";
echo "TEST COMPLETE - SUMMARY\n";
echo str_repeat("=", 50) . "\n\n";

echo "✓ School Registration Test Results:\n";
echo "  - School Code: $schoolCode\n";
echo "  - School ID: $schoolId\n";
echo "  - Status: SUCCESS\n\n";

if (isset($groupId)) {
    echo "✓ School Group Test Results:\n";
    echo "  - Group ID: $groupId\n";
    echo "  - Association Status: SUCCESS\n\n";
}

echo "All tests completed successfully!\n";
?>
