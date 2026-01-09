<?php
/**
 * Setup Controller - Database seeding and initialization
 */

require_once __DIR__ . '/../config/database.php';

class SetupController {
    private $conn;
    
    public function __construct() {
        $this->conn = getDBConnection();
    }
    
    public function seed($params = []) {
        $results = [
            'users' => 0,
            'students' => 0,
            'teachers' => 0,
            'classes' => 0,
            'subjects' => 0,
            'events' => 0,
            'errors' => []
        ];
        
        try {
            // Seed users if not exists
            $results['users'] = $this->seedUsers();
            
            // Seed classes
            $results['classes'] = $this->seedClasses();
            
            // Seed subjects
            $results['subjects'] = $this->seedSubjects();
            
            // Seed students
            $results['students'] = $this->seedStudents();
            
            // Seed teachers
            $results['teachers'] = $this->seedTeachers();
            
            // Seed events
            $results['events'] = $this->seedEvents();
            
            return [
                'success' => true,
                'message' => 'Database seeded successfully',
                'data' => $results
            ];
        } catch (Exception $e) {
            $results['errors'][] = $e->getMessage();
            return [
                'success' => false,
                'message' => 'Seeding failed: ' . $e->getMessage(),
                'data' => $results
            ];
        }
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
            // Check if user exists
            $stmt = $this->conn->prepare("SELECT id FROM users WHERE email = ?");
            $stmt->bind_param("s", $user[0]);
            $stmt->execute();
            $result = $stmt->get_result();
            
            if ($result->num_rows === 0) {
                $stmt = $this->conn->prepare(
                    "INSERT INTO users (email, first_name, last_name, password_hash, status, school_id) VALUES (?, ?, ?, ?, 'active', 1)"
                );
                $stmt->bind_param("ssss", $user[0], $user[1], $user[2], $password);
                $stmt->execute();
                
                $userId = $this->conn->insert_id;
                
                // Assign role
                $roleStmt = $this->conn->prepare("SELECT id FROM roles WHERE name = ?");
                $roleStmt->bind_param("s", $user[3]);
                $roleStmt->execute();
                $roleResult = $roleStmt->get_result();
                
                if ($roleResult->num_rows > 0) {
                    $roleId = $roleResult->fetch_assoc()['id'];
                    $assignStmt = $this->conn->prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)");
                    $assignStmt->bind_param("ii", $userId, $roleId);
                    $assignStmt->execute();
                }
                
                $count++;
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
            $stmt = $this->conn->prepare("SELECT id FROM classes WHERE name = ? AND school_id = 1");
            $stmt->bind_param("s", $class[0]);
            $stmt->execute();
            
            if ($stmt->get_result()->num_rows === 0) {
                $insertStmt = $this->conn->prepare(
                    "INSERT INTO classes (name, grade, section, capacity, school_id) VALUES (?, ?, ?, ?, 1)"
                );
                $insertStmt->bind_param("sssi", $class[0], $class[1], $class[2], $class[3]);
                $insertStmt->execute();
                $count++;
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
            ['Geography', 'GEO', 'Physical and human geography'],
        ];
        
        $count = 0;
        
        foreach ($subjects as $subject) {
            $stmt = $this->conn->prepare("SELECT id FROM subjects WHERE code = ? AND school_id = 1");
            $stmt->bind_param("s", $subject[1]);
            $stmt->execute();
            
            if ($stmt->get_result()->num_rows === 0) {
                $insertStmt = $this->conn->prepare(
                    "INSERT INTO subjects (name, code, description, school_id) VALUES (?, ?, ?, 1)"
                );
                $insertStmt->bind_param("sss", $subject[0], $subject[1], $subject[2]);
                $insertStmt->execute();
                $count++;
            }
        }
        
        return $count;
    }
    
    private function seedStudents() {
        $students = [
            ['John', 'Smith', 'john.smith@student.academixy.com', 'STU001'],
            ['Jane', 'Doe', 'jane.doe@student.academixy.com', 'STU002'],
            ['Michael', 'Johnson', 'michael.j@student.academixy.com', 'STU003'],
            ['Emily', 'Williams', 'emily.w@student.academixy.com', 'STU004'],
            ['David', 'Brown', 'david.b@student.academixy.com', 'STU005'],
        ];
        
        $count = 0;
        $password = password_hash('Test@123', PASSWORD_ARGON2ID);
        
        foreach ($students as $student) {
            $stmt = $this->conn->prepare("SELECT id FROM users WHERE email = ?");
            $stmt->bind_param("s", $student[2]);
            $stmt->execute();
            
            if ($stmt->get_result()->num_rows === 0) {
                // Create user
                $userStmt = $this->conn->prepare(
                    "INSERT INTO users (email, first_name, last_name, password_hash, status, school_id) VALUES (?, ?, ?, ?, 'active', 1)"
                );
                $userStmt->bind_param("ssss", $student[2], $student[0], $student[1], $password);
                $userStmt->execute();
                $userId = $this->conn->insert_id;
                
                // Create student record
                $studentStmt = $this->conn->prepare(
                    "INSERT INTO students (user_id, admission_number, enrollment_date, school_id) VALUES (?, ?, CURDATE(), 1)"
                );
                $studentStmt->bind_param("is", $userId, $student[3]);
                $studentStmt->execute();
                
                // Assign student role
                $roleStmt = $this->conn->prepare("SELECT id FROM roles WHERE name = 'student'");
                $roleStmt->execute();
                $roleResult = $roleStmt->get_result();
                
                if ($roleResult->num_rows > 0) {
                    $roleId = $roleResult->fetch_assoc()['id'];
                    $assignStmt = $this->conn->prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)");
                    $assignStmt->bind_param("ii", $userId, $roleId);
                    $assignStmt->execute();
                }
                
                $count++;
            }
        }
        
        return $count;
    }
    
    private function seedTeachers() {
        $teachers = [
            ['Sarah', 'Anderson', 'sarah.a@teacher.academixy.com', 'TCH001'],
            ['Robert', 'Taylor', 'robert.t@teacher.academixy.com', 'TCH002'],
            ['Lisa', 'Martinez', 'lisa.m@teacher.academixy.com', 'TCH003'],
        ];
        
        $count = 0;
        $password = password_hash('Test@123', PASSWORD_ARGON2ID);
        
        foreach ($teachers as $teacher) {
            $stmt = $this->conn->prepare("SELECT id FROM users WHERE email = ?");
            $stmt->bind_param("s", $teacher[2]);
            $stmt->execute();
            
            if ($stmt->get_result()->num_rows === 0) {
                // Create user
                $userStmt = $this->conn->prepare(
                    "INSERT INTO users (email, first_name, last_name, password_hash, status, school_id) VALUES (?, ?, ?, ?, 'active', 1)"
                );
                $userStmt->bind_param("ssss", $teacher[2], $teacher[0], $teacher[1], $password);
                $userStmt->execute();
                $userId = $this->conn->insert_id;
                
                // Create teacher record
                $teacherStmt = $this->conn->prepare(
                    "INSERT INTO teachers (user_id, employee_id, hire_date, school_id) VALUES (?, ?, CURDATE(), 1)"
                );
                $teacherStmt->bind_param("is", $userId, $teacher[3]);
                $teacherStmt->execute();
                
                // Assign teacher role
                $roleStmt = $this->conn->prepare("SELECT id FROM roles WHERE name = 'teacher'");
                $roleStmt->execute();
                $roleResult = $roleStmt->get_result();
                
                if ($roleResult->num_rows > 0) {
                    $roleId = $roleResult->fetch_assoc()['id'];
                    $assignStmt = $this->conn->prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)");
                    $assignStmt->bind_param("ii", $userId, $roleId);
                    $assignStmt->execute();
                }
                
                $count++;
            }
        }
        
        return $count;
    }
    
    private function seedEvents() {
        $events = [
            ['School Assembly', 'Monthly school assembly', date('Y-m-d', strtotime('+7 days')), 'assembly'],
            ['Parent-Teacher Meeting', 'Quarterly PTM', date('Y-m-d', strtotime('+14 days')), 'meeting'],
            ['Sports Day', 'Annual sports event', date('Y-m-d', strtotime('+30 days')), 'sports'],
            ['Science Fair', 'Student science projects exhibition', date('Y-m-d', strtotime('+45 days')), 'academic'],
        ];
        
        $count = 0;
        
        foreach ($events as $event) {
            $stmt = $this->conn->prepare("SELECT id FROM events WHERE title = ? AND school_id = 1");
            $stmt->bind_param("s", $event[0]);
            $stmt->execute();
            
            if ($stmt->get_result()->num_rows === 0) {
                $insertStmt = $this->conn->prepare(
                    "INSERT INTO events (title, description, event_date, event_type, school_id) VALUES (?, ?, ?, ?, 1)"
                );
                $insertStmt->bind_param("ssss", $event[0], $event[1], $event[2], $event[3]);
                $insertStmt->execute();
                $count++;
            }
        }
        
        return $count;
    }
}
