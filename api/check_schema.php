<?php
require_once 'config/db.php';
$db = Database::getInstance();
$conn = $db->getConnection();

// Get schools table structure
echo "SCHOOLS TABLE STRUCTURE:\n";
echo str_repeat("=", 60) . "\n\n";

$result = $conn->query('DESC schools');
while ($row = $result->fetch(PDO::FETCH_ASSOC)) {
    echo $row['Field'] . " => " . $row['Type'] . " (" . $row['Null'] . ")\n";
}

echo "\n" . str_repeat("=", 60) . "\n";
echo "\nCHECKING FOR SCHOOL_GROUPS TABLE:\n";
echo str_repeat("=", 60) . "\n\n";

try {
    $result = $conn->query('DESC school_groups');
    echo "school_groups table EXISTS\n\n";
    while ($row = $result->fetch(PDO::FETCH_ASSOC)) {
        echo $row['Field'] . " => " . $row['Type'] . " (" . $row['Null'] . ")\n";
    }
} catch (Exception $e) {
    echo "school_groups table DOES NOT EXIST\n";
}
?>
