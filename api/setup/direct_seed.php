<?php
require_once dirname(__DIR__).'/database/LegacyMigrationGuard.php';
rejectLegacyMigrationEntryPoint();
/**
 * Direct Seeding Script - Bypasses Middleware
 * For use when code columns are newly added but seeding scripts need updating
 */

require_once __DIR__ . '/../config/db.php';

class DirectSeeder {
    private $db;
    
    public function __construct() {
        $this->db = getDB();
    }
    
    public function generateCode() {
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
    }
    
    public function seedPriority() {
        echo "Starting Direct Seeding...\n\n";
        
        $results = [
            'users' => $this->seedUsers(),
            'classes' => $this->seedClasses(),
            'subjects' => $this->seedSubjects(),
            'students' => $this->seedStudents(),
            'teachers' => $this->seedTeachers(),
            'events' => $this->seedEvents(),
        ];
        
        echo "\n================================\n";
        echo "SEEDING COMPLETE\n";
        echo "================================\n";
        foreach ($results as $table => $count) {
            echo "✓ $table: $count rows added\n";
        }
        echo "Total: " . array_sum($results) . " rows\n";
        
        return $results;
    }
    
    private function seedUsers() {
        $users = [
            ['developer@academixy.com', 'Developer', 'User', 'developer'],
            ['master@academixy.com', 'Master', 'Admin', 'master'],
            ['admin@academixy.com', 'Admin', 'User', 'admin'],
            ['teacher@academixy.com', 'Teacher', 'User', 'teacher'],
            ['student@academixy.com', 'Student', 'User', 'student'],
            ['parent@academixy.com', 'Parent', 'User', 'parent'],
            ['staff@academixy.com', 'Staff', 'User', 'staff'],
        ];
        
        $count = 0;
        $password = password_hash('Test@123', PASSWORD_ARGON2ID);
        
        foreach ($users as $user) {
            try {
                $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
                $stmt->execute([$user[0]]);
                
                if (!$stmt->fetch()) {
                    $insertStmt = $this->db->prepare(
                        "INSERT INTO users (email, first_name, last_name, password, user_code, status, school_id) 
                         VALUES (?, ?, ?, ?, ?, 'active', 1)"
                    );
                    $insertStmt->execute([$user[0], $user[1], $user[2], $password, $this->generateCode()]);
                    $count++;
                    echo "✓ User created: {$user[0]}\n";
                }
            } catch (Exception $e) {
                echo "✗ Error creating user {$user[0]}: " . $e->getMessage() . "\n";
            }
        }
        
        return $count;
    }
    
    private function seedClasses() {
        $classes = [
            ['Grade 1A', '1', 'A', 30],
            ['Grade 1B', '1', 'B', 28],
            ['Grade 2A', '2', 'A', 32],
            ['Grade 2B', '2', 'B', 29],
            ['Grade 3A', '3', 'A', 31],
        ];
        
        $count = 0;
        
        foreach ($classes as $class) {
            try {
                $stmt = $this->db->prepare("SELECT id FROM classes WHERE name = ? AND school_id = 1");
                $stmt->execute([$class[0]]);
                
                if (!$stmt->fetch()) {
                    $insertStmt = $this->db->prepare(
                        "INSERT INTO classes (name, grade, section, capacity, class_code, school_id) 
                         VALUES (?, ?, ?, ?, ?, 1)"
                    );
                    $insertStmt->execute([$class[0], $class[1], $class[2], $class[3], $this->generateCode()]);
                    $count++;
                    echo "✓ Class created: {$class[0]}\n";
                }
            } catch (Exception $e) {
                echo "✗ Error creating class: " . $e->getMessage() . "\n";
            }
        }
        
        return $count;
    }
    
    private function seedSubjects() {
        $subjects = [
            ['Mathematics', 'MATH', 'Core mathematics curriculum'],
            ['English', 'ENG', 'English language and literature'],
            ['Science', 'SCI', 'General science'],
            ['History', 'HIST', 'World and local history'],
        ];
        
        $count = 0;
        
        foreach ($subjects as $subject) {
            try {
                $stmt = $this->db->prepare("SELECT id FROM subjects WHERE code = ? AND school_id = 1");
                $stmt->execute([$subject[1]]);
                
                if (!$stmt->fetch()) {
                    $insertStmt = $this->db->prepare(
                        "INSERT INTO subjects (name, code, description, subject_code, school_id) 
                         VALUES (?, ?, ?, ?, 1)"
                    );
                    $insertStmt->execute([$subject[0], $subject[1], $subject[2], $this->generateCode()]);
                    $count++;
                    echo "✓ Subject created: {$subject[0]}\n";
                }
            } catch (Exception $e) {
                echo "✗ Error creating subject: " . $e->getMessage() . "\n";
            }
        }
        
        return $count;
    }
    
    private function seedStudents() {
        $students = [
            ['John', 'Smith', 'john.smith@student.academixy.com', 'STU001'],
            ['Jane', 'Doe', 'jane.doe@student.academixy.com', 'STU002'],
            ['Michael', 'Johnson', 'michael.j@student.academixy.com', 'STU003'],
        ];
        
        $count = 0;
        $password = password_hash('Test@123', PASSWORD_ARGON2ID);
        
        foreach ($students as $student) {
            try {
                $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
                $stmt->execute([$student[2]]);
                
                if (!$stmt->fetch()) {
                    // Create user
                    $userStmt = $this->db->prepare(
                        "INSERT INTO users (email, first_name, last_name, password, user_code, status, school_id) 
                         VALUES (?, ?, ?, ?, ?, 'active', 1)"
                    );
                    $userStmt->execute([$student[2], $student[0], $student[1], $password, $this->generateCode()]);
                    $userId = $this->db->lastInsertId();
                    
                    // Create student record
                    $studentStmt = $this->db->prepare(
                        "INSERT INTO students (user_id, admission_number, student_code, enrollment_date, school_id) 
                         VALUES (?, ?, ?, CURDATE(), 1)"
                    );
                    $studentStmt->execute([$userId, $student[3], $this->generateCode()]);
                    $count++;
                    echo "✓ Student created: {$student[2]}\n";
                }
            } catch (Exception $e) {
                echo "✗ Error creating student: " . $e->getMessage() . "\n";
            }
        }
        
        return $count;
    }
    
    private function seedTeachers() {
        $teachers = [
            ['Sarah', 'Anderson', 'sarah.a@teacher.academixy.com', 'TCH001'],
            ['Robert', 'Taylor', 'robert.t@teacher.academixy.com', 'TCH002'],
        ];
        
        $count = 0;
        $password = password_hash('Test@123', PASSWORD_ARGON2ID);
        
        foreach ($teachers as $teacher) {
            try {
                $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
                $stmt->execute([$teacher[2]]);
                
                if (!$stmt->fetch()) {
                    // Create user
                    $userStmt = $this->db->prepare(
                        "INSERT INTO users (email, first_name, last_name, password, user_code, status, school_id) 
                         VALUES (?, ?, ?, ?, ?, 'active', 1)"
                    );
                    $userStmt->execute([$teacher[2], $teacher[0], $teacher[1], $password, $this->generateCode()]);
                    $userId = $this->db->lastInsertId();
                    
                    // Create teacher record
                    $teacherStmt = $this->db->prepare(
                        "INSERT INTO teachers (user_id, employee_id, teacher_code, hire_date, school_id) 
                         VALUES (?, ?, ?, CURDATE(), 1)"
                    );
                    $teacherStmt->execute([$userId, $teacher[3], $this->generateCode()]);
                    $count++;
                    echo "✓ Teacher created: {$teacher[2]}\n";
                }
            } catch (Exception $e) {
                echo "✗ Error creating teacher: " . $e->getMessage() . "\n";
            }
        }
        
        return $count;
    }
    
    private function seedEvents() {
        $events = [
            ['School Assembly', 'Monthly school assembly', date('Y-m-d', strtotime('+7 days')), 'assembly'],
            ['Sports Day', 'Annual sports event', date('Y-m-d', strtotime('+30 days')), 'sports'],
        ];
        
        $count = 0;
        
        foreach ($events as $event) {
            try {
                $stmt = $this->db->prepare("SELECT id FROM events WHERE title = ? AND school_id = 1");
                $stmt->execute([$event[0]]);
                
                if (!$stmt->fetch()) {
                    $insertStmt = $this->db->prepare(
                        "INSERT INTO events (title, description, event_date, event_type, event_code, school_id) 
                         VALUES (?, ?, ?, ?, ?, 1)"
                    );
                    $insertStmt->execute([$event[0], $event[1], $event[2], $event[3], $this->generateCode()]);
                    $count++;
                    echo "✓ Event created: {$event[0]}\n";
                }
            } catch (Exception $e) {
                echo "✗ Error creating event: " . $e->getMessage() . "\n";
            }
        }
        
        return $count;
    }
}

// Execute
header('Content-Type: application/json');

try {
    $seeder = new DirectSeeder();
    $results = $seeder->seedPriority();
    
    echo json_encode([
        'success' => true,
        'message' => 'Seeding completed',
        'data' => $results
    ]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode([
        'success' => false,
        'message' => 'Seeding failed: ' . $e->getMessage(),
        'error' => $e->getTrace()
    ]);
}

?>
