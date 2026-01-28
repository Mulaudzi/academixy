<?php
/**
 * Directory Initialization Script
 * Creates the hierarchical upload directory structure for a school
 * 
 * Usage:
 * php api/scripts/initialize-uploads.php {school_id} {school_group_id}
 */

if (php_sapi_name() !== 'cli') {
    die("This script must be run from the command line.\n");
}

require_once __DIR__ . '/../config/db.php';

$schoolId = $argv[1] ?? null;
$schoolGroupId = $argv[2] ?? "school_group_" . $schoolId;

if (!$schoolId) {
    die("Usage: php initialize-uploads.php <school_id> [school_group_id]\n");
}

$basePath = __DIR__ . '/../../public/uploads';
$schoolPath = $basePath . DIRECTORY_SEPARATOR . $schoolGroupId . DIRECTORY_SEPARATOR . $schoolId;

// Directory structure to create
$directories = [
    'school_documents',
    'students',
    'teachers',
    'parents',
    'staff',
    'admin',
    'classes',
    'assignments',
    'exams',
    'resources'
];

// Subdirectories for entities
$entitySubdirs = [
    'students' => ['reports', 'assignments', 'exams', 'portfolio'],
    'teachers' => ['resources', 'assignments', 'exams'],
    'classes' => ['assignments', 'exams', 'resources'],
    'assignments' => ['submissions'],
];

echo "========================================\n";
echo "Upload Directory Initialization\n";
echo "========================================\n";
echo "School ID: $schoolId\n";
echo "School Group: $schoolGroupId\n";
echo "Base Path: $schoolPath\n\n";

try {
    // Create main directories
    echo "Creating main directories...\n";
    foreach ($directories as $dir) {
        $path = $schoolPath . DIRECTORY_SEPARATOR . $dir;
        if (!is_dir($path)) {
            if (mkdir($path, 0755, true)) {
                echo "✓ Created: $dir\n";
            } else {
                echo "✗ Failed: $dir\n";
            }
        } else {
            echo "→ Exists: $dir\n";
        }
    }

    // Create subdirectories
    echo "\nCreating subdirectories...\n";
    foreach ($entitySubdirs as $entity => $subdirs) {
        foreach ($subdirs as $subdir) {
            $path = $schoolPath . DIRECTORY_SEPARATOR . $entity . DIRECTORY_SEPARATOR . $subdir;
            if (!is_dir($path)) {
                if (mkdir($path, 0755, true)) {
                    echo "✓ Created: $entity/$subdir\n";
                } else {
                    echo "✗ Failed: $entity/$subdir\n";
                }
            } else {
                echo "→ Exists: $entity/$subdir\n";
            }
        }
    }

    // Create sample entity folders
    echo "\nCreating sample entity folders...\n";
    $sampleIds = [1, 2, 3];
    
    foreach ($sampleIds as $id) {
        $studentPath = $schoolPath . DIRECTORY_SEPARATOR . 'students' . DIRECTORY_SEPARATOR . $id;
        $teacherPath = $schoolPath . DIRECTORY_SEPARATOR . 'teachers' . DIRECTORY_SEPARATOR . $id;
        
        if (mkdir($studentPath, 0755, true)) {
            echo "✓ Created sample student folder: $id\n";
        }
        if (mkdir($teacherPath, 0755, true)) {
            echo "✓ Created sample teacher folder: $id\n";
        }
    }

    // Create .htaccess for security
    echo "\nConfiguring security (.htaccess)...\n";
    $htaccess = $basePath . DIRECTORY_SEPARATOR . '.htaccess';
    $htaccessContent = "# Block PHP execution in uploads folder\n<FilesMatch \"\\.php$\">\n    Deny from all\n</FilesMatch>\n\n# Block script execution\n<FilesMatch \"\\.(phtml|php3|php4|php5|phps|phar|pht|phpt)$\">\n    Deny from all\n</FilesMatch>\n\n# Allow directory browsing\nOptions -Indexes\n";
    
    if (file_put_contents($htaccess, $htaccessContent)) {
        echo "✓ Created .htaccess\n";
    } else {
        echo "✗ Failed to create .htaccess\n";
    }

    // Create .gitignore
    echo "\nConfiguring Git ignore (.gitignore)...\n";
    $gitignore = $basePath . DIRECTORY_SEPARATOR . '.gitignore';
    $gitignoreContent = "# Ignore all files in uploads directory except .htaccess and .gitignore\n*\n!.htaccess\n!.gitignore\n!.gitkeep\n!README.md\n";
    
    if (file_put_contents($gitignore, $gitignoreContent)) {
        echo "✓ Created .gitignore\n";
    } else {
        echo "✗ Failed to create .gitignore\n";
    }

    // Create storage directories
    echo "\nCreating storage directories...\n";
    $storagePath = __DIR__ . '/../../storage';
    $storageSubdirs = ['backups', 'temp', 'logs', 'cache'];
    
    foreach ($storageSubdirs as $subdir) {
        $path = $storagePath . DIRECTORY_SEPARATOR . $subdir;
        if (!is_dir($path)) {
            if (mkdir($path, 0755, true)) {
                echo "✓ Created: storage/$subdir\n";
            } else {
                echo "✗ Failed: storage/$subdir\n";
            }
        } else {
            echo "→ Exists: storage/$subdir\n";
        }
    }

    // Create storage .gitignore
    $storageGitignore = $storagePath . DIRECTORY_SEPARATOR . '.gitignore';
    $storageGitignoreContent = "# Ignore all files in storage directory except configuration\n*\n!.gitignore\n!.gitkeep\n!README.md\n";
    
    if (file_put_contents($storageGitignore, $storageGitignoreContent)) {
        echo "✓ Created storage/.gitignore\n";
    }

    // Store in database
    echo "\nUpdating database...\n";
    try {
        $db = getDB();
        
        // Check if setting exists
        $query = "SELECT id FROM school_group_settings WHERE school_id = ?";
        $stmt = $db->prepare($query);
        $stmt->execute([$schoolId]);
        $exists = $stmt->fetch();

        if (!$exists) {
            $query = "INSERT INTO school_group_settings (school_id, school_group_id, upload_base_path, created_at)
                      VALUES (?, ?, ?, NOW())";
            $stmt = $db->prepare($query);
            $stmt->execute([$schoolId, $schoolGroupId, $basePath]);
            echo "✓ Database record created\n";
        } else {
            $query = "UPDATE school_group_settings SET school_group_id = ?, upload_base_path = ? WHERE school_id = ?";
            $stmt = $db->prepare($query);
            $stmt->execute([$schoolGroupId, $basePath, $schoolId]);
            echo "✓ Database record updated\n";
        }
    } catch (Exception $e) {
        echo "✗ Database error: " . $e->getMessage() . "\n";
    }

    // Summary
    echo "\n========================================\n";
    echo "✓ Directory structure initialization complete!\n";
    echo "========================================\n";
    echo "Locations:\n";
    echo "  Web-accessible: $basePath\n";
    echo "  Private storage: " . __DIR__ . "/../../storage\n";
    echo "\nReady for uploads.\n";

} catch (Exception $e) {
    die("Error: " . $e->getMessage() . "\n");
}
?>
