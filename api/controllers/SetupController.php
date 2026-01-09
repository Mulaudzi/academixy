<?php
/**
 * Setup Controller - Database seeding and initialization (PDO Version)
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';

class SetupController {
    private $db;
    
    public function __construct() {
        $this->db = getDB();
    }
    
    public function seed($params = []) {
        // Verify developer role
        $user = AuthMiddleware::authenticate();
        if (!$user || $user['role'] !== 'developer') {
            http_response_code(403);
            return [
                'success' => false,
                'message' => 'Only developers can seed the database',
                'data' => null
            ];
        }
        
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
            $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
            $stmt->execute([$user[0]]);
            
            if (!$stmt->fetch()) {
                $insertStmt = $this->db->prepare(
                    "INSERT INTO users (email, first_name, last_name, password, status, school_id) VALUES (?, ?, ?, ?, 'active', 1)"
                );
                $insertStmt->execute([$user[0], $user[1], $user[2], $password]);
                
                $userId = $this->db->lastInsertId();
                
                // Assign role
                $roleStmt = $this->db->prepare("SELECT id FROM roles WHERE role_name = ?");
                $roleStmt->execute([$user[3]]);
                $role = $roleStmt->fetch();
                
                if ($role) {
                    $assignStmt = $this->db->prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)");
                    $assignStmt->execute([$userId, $role['id']]);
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
            $stmt = $this->db->prepare("SELECT id FROM classes WHERE name = ? AND school_id = 1");
            $stmt->execute([$class[0]]);
            
            if (!$stmt->fetch()) {
                $insertStmt = $this->db->prepare(
                    "INSERT INTO classes (name, grade, section, capacity, school_id) VALUES (?, ?, ?, ?, 1)"
                );
                $insertStmt->execute([$class[0], $class[1], $class[2], $class[3]]);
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
            $stmt = $this->db->prepare("SELECT id FROM subjects WHERE code = ? AND school_id = 1");
            $stmt->execute([$subject[1]]);
            
            if (!$stmt->fetch()) {
                $insertStmt = $this->db->prepare(
                    "INSERT INTO subjects (name, code, description, school_id) VALUES (?, ?, ?, 1)"
                );
                $insertStmt->execute([$subject[0], $subject[1], $subject[2]]);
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
            $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
            $stmt->execute([$student[2]]);
            
            if (!$stmt->fetch()) {
                // Create user
                $userStmt = $this->db->prepare(
                    "INSERT INTO users (email, first_name, last_name, password, status, school_id) VALUES (?, ?, ?, ?, 'active', 1)"
                );
                $userStmt->execute([$student[2], $student[0], $student[1], $password]);
                $userId = $this->db->lastInsertId();
                
                // Create student record
                $studentStmt = $this->db->prepare(
                    "INSERT INTO students (user_id, admission_number, enrollment_date, school_id) VALUES (?, ?, CURDATE(), 1)"
                );
                $studentStmt->execute([$userId, $student[3]]);
                
                // Assign student role
                $roleStmt = $this->db->prepare("SELECT id FROM roles WHERE role_name = 'student'");
                $roleStmt->execute();
                $role = $roleStmt->fetch();
                
                if ($role) {
                    $assignStmt = $this->db->prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)");
                    $assignStmt->execute([$userId, $role['id']]);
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
            $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
            $stmt->execute([$teacher[2]]);
            
            if (!$stmt->fetch()) {
                // Create user
                $userStmt = $this->db->prepare(
                    "INSERT INTO users (email, first_name, last_name, password, status, school_id) VALUES (?, ?, ?, ?, 'active', 1)"
                );
                $userStmt->execute([$teacher[2], $teacher[0], $teacher[1], $password]);
                $userId = $this->db->lastInsertId();
                
                // Create teacher record
                $teacherStmt = $this->db->prepare(
                    "INSERT INTO teachers (user_id, employee_id, hire_date, school_id) VALUES (?, ?, CURDATE(), 1)"
                );
                $teacherStmt->execute([$userId, $teacher[3]]);
                
                // Assign teacher role
                $roleStmt = $this->db->prepare("SELECT id FROM roles WHERE role_name = 'teacher'");
                $roleStmt->execute();
                $role = $roleStmt->fetch();
                
                if ($role) {
                    $assignStmt = $this->db->prepare("INSERT INTO user_roles (user_id, role_id) VALUES (?, ?)");
                    $assignStmt->execute([$userId, $role['id']]);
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
            $stmt = $this->db->prepare("SELECT id FROM events WHERE title = ? AND school_id = 1");
            $stmt->execute([$event[0]]);
            
            if (!$stmt->fetch()) {
                $insertStmt = $this->db->prepare(
                    "INSERT INTO events (title, description, event_date, event_type, school_id) VALUES (?, ?, ?, ?, 1)"
                );
                $insertStmt->execute([$event[0], $event[1], $event[2], $event[3]]);
                $count++;
            }
        }
        
        return $count;
    }
}
