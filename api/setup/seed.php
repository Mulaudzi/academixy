<?php
require_once dirname(__DIR__).'/database/LegacyMigrationGuard.php';
rejectLegacyMigrationEntryPoint();
/**
 * Database Seeder - Developer Only
 * Populates database with realistic test data using random generation
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';

class DatabaseSeeder {
    private $pdo;
    private $schoolIds = [];
    private $studentIds = [];
    private $teacherIds = [];
    private $parentIds = [];
    private $staffIds = [];
    private $classIds = [];
    private $subjectIds = [];
    
    private $firstNames = ['John', 'Sarah', 'Michael', 'Emma', 'James', 'Olivia', 'William', 'Ava', 'Benjamin', 'Sophia', 
        'Lucas', 'Isabella', 'Henry', 'Mia', 'Alexander', 'Charlotte', 'Daniel', 'Amelia', 'Matthew', 'Harper',
        'David', 'Evelyn', 'Joseph', 'Abigail', 'Samuel', 'Emily', 'Sebastian', 'Elizabeth', 'Jack', 'Sofia',
        'Thabo', 'Lerato', 'Sipho', 'Naledi', 'Mandla', 'Zanele', 'Bongani', 'Nomvula', 'Kagiso', 'Lindiwe'];
    
    private $lastNames = ['Smith', 'Johnson', 'Williams', 'Brown', 'Jones', 'Garcia', 'Miller', 'Davis', 'Rodriguez', 'Martinez',
        'Anderson', 'Taylor', 'Thomas', 'Jackson', 'White', 'Harris', 'Martin', 'Thompson', 'Moore', 'Allen',
        'Nkosi', 'Dlamini', 'Mkhize', 'Ndlovu', 'Zulu', 'Mokoena', 'Molefe', 'Khumalo', 'Sithole', 'Ngcobo'];
    
    private $subjects = ['Mathematics', 'English', 'Science', 'History', 'Geography', 'Physical Education', 
        'Art', 'Music', 'Computer Science', 'Biology', 'Chemistry', 'Physics', 'Economics', 'Accounting'];
    
    private $grades = ['Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12'];
    
    public function __construct() {
        $this->pdo = Database::getInstance()->getConnection();
    }
    
    public function seed($options = []) {
        $numSchools = $options['schools'] ?? 3;
        $numStudents = $options['students'] ?? 100;
        $numTeachers = $options['teachers'] ?? 20;
        $numParents = $options['parents'] ?? 80;
        $numStaff = $options['staff'] ?? 15;
        
        try {
            $this->pdo->beginTransaction();
            
            // Seed in order
            $this->seedSchools($numSchools);
            $this->seedClasses();
            $this->seedSubjects();
            $this->seedTeachers($numTeachers);
            $this->seedStudents($numStudents);
            $this->seedParents($numParents);
            $this->seedStaff($numStaff);
            $this->seedStudentParentLinks();
            $this->seedAttendance();
            $this->seedGrades();
            $this->seedInvoices();
            $this->seedEvents();
            $this->seedMessages();
            
            $this->pdo->commit();
            
            return [
                'success' => true,
                'message' => 'Database seeded successfully',
                'data' => [
                    'schools' => count($this->schoolIds),
                    'students' => count($this->studentIds),
                    'teachers' => count($this->teacherIds),
                    'parents' => count($this->parentIds),
                    'staff' => count($this->staffIds),
                    'classes' => count($this->classIds),
                    'subjects' => count($this->subjectIds),
                ]
            ];
        } catch (Exception $e) {
            $this->pdo->rollBack();
            return ['success' => false, 'message' => 'Seeding failed: ' . $e->getMessage()];
        }
    }
    
    private function seedSchools($count) {
        $schoolNames = ['Greenwood Academy', 'Sunrise High School', 'Riverside College', 'Mountain View School', 'Valley Heights Academy'];
        
        for ($i = 0; $i < min($count, count($schoolNames)); $i++) {
            $stmt = $this->pdo->prepare("INSERT INTO schools (name, address, phone, email, created_at) VALUES (?, ?, ?, ?, NOW())");
            $stmt->execute([
                $schoolNames[$i],
                ($i + 100) . ' Education Street, City ' . ($i + 1),
                '+27 ' . rand(10, 99) . ' ' . rand(100, 999) . ' ' . rand(1000, 9999),
                strtolower(str_replace(' ', '', $schoolNames[$i])) . '@edu.za'
            ]);
            $this->schoolIds[] = $this->pdo->lastInsertId();
        }
    }
    
    private function seedClasses() {
        foreach ($this->schoolIds as $schoolId) {
            foreach ($this->grades as $grade) {
                foreach (['A', 'B', 'C'] as $section) {
                    $stmt = $this->pdo->prepare("INSERT INTO classes (school_id, name, grade_level, section, capacity, created_at) VALUES (?, ?, ?, ?, ?, NOW())");
                    $stmt->execute([$schoolId, $grade . ' ' . $section, $grade, $section, rand(25, 35)]);
                    $this->classIds[] = $this->pdo->lastInsertId();
                }
            }
        }
    }
    
    private function seedSubjects() {
        foreach ($this->schoolIds as $schoolId) {
            foreach ($this->subjects as $subject) {
                $stmt = $this->pdo->prepare("INSERT INTO subjects (school_id, name, code, description, created_at) VALUES (?, ?, ?, ?, NOW())");
                $stmt->execute([
                    $schoolId,
                    $subject,
                    strtoupper(substr($subject, 0, 3)) . rand(100, 999),
                    'Study of ' . $subject
                ]);
                $this->subjectIds[] = $this->pdo->lastInsertId();
            }
        }
    }
    
    private function seedTeachers($count) {
        $departments = ['Mathematics', 'Sciences', 'Languages', 'Humanities', 'Arts'];
        
        for ($i = 0; $i < $count; $i++) {
            $schoolId = $this->schoolIds[array_rand($this->schoolIds)];
            $firstName = $this->firstNames[array_rand($this->firstNames)];
            $lastName = $this->lastNames[array_rand($this->lastNames)];
            
            $stmt = $this->pdo->prepare("INSERT INTO teachers (school_id, employee_id, first_name, last_name, email, phone, department, qualification, date_of_birth, hire_date, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW())");
            $stmt->execute([
                $schoolId,
                'TCH' . str_pad($i + 1, 4, '0', STR_PAD_LEFT),
                $firstName,
                $lastName,
                strtolower($firstName . '.' . $lastName . $i) . '@school.edu.za',
                '+27 ' . rand(60, 89) . ' ' . rand(100, 999) . ' ' . rand(1000, 9999),
                $departments[array_rand($departments)],
                ['B.Ed', 'M.Ed', 'PGCE', 'B.Sc + PGCE'][array_rand([0,1,2,3])],
                date('Y-m-d', strtotime('-' . rand(25, 55) . ' years')),
                date('Y-m-d', strtotime('-' . rand(1, 15) . ' years'))
            ]);
            $this->teacherIds[] = $this->pdo->lastInsertId();
        }
    }
    
    private function seedStudents($count) {
        for ($i = 0; $i < $count; $i++) {
            $classId = $this->classIds[array_rand($this->classIds)];
            $firstName = $this->firstNames[array_rand($this->firstNames)];
            $lastName = $this->lastNames[array_rand($this->lastNames)];
            
            // Get school_id from class
            $stmt = $this->pdo->prepare("SELECT school_id FROM classes WHERE id = ?");
            $stmt->execute([$classId]);
            $schoolId = $stmt->fetchColumn();
            
            $stmt = $this->pdo->prepare("INSERT INTO students (school_id, class_id, student_number, first_name, last_name, email, date_of_birth, gender, address, enrollment_date, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW())");
            $stmt->execute([
                $schoolId,
                $classId,
                'STU' . date('Y') . str_pad($i + 1, 4, '0', STR_PAD_LEFT),
                $firstName,
                $lastName,
                strtolower($firstName . '.' . $lastName . $i) . '@student.edu.za',
                date('Y-m-d', strtotime('-' . rand(13, 19) . ' years')),
                ['male', 'female'][rand(0, 1)],
                rand(1, 500) . ' Student Street, Suburb ' . rand(1, 20),
                date('Y-m-d', strtotime('-' . rand(0, 4) . ' years'))
            ]);
            $this->studentIds[] = $this->pdo->lastInsertId();
        }
    }
    
    private function seedParents($count) {
        for ($i = 0; $i < $count; $i++) {
            $schoolId = $this->schoolIds[array_rand($this->schoolIds)];
            $firstName = $this->firstNames[array_rand($this->firstNames)];
            $lastName = $this->lastNames[array_rand($this->lastNames)];
            
            $stmt = $this->pdo->prepare("INSERT INTO parents (school_id, first_name, last_name, email, phone, address, occupation, relationship, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())");
            $stmt->execute([
                $schoolId,
                $firstName,
                $lastName,
                strtolower($firstName . '.' . $lastName . $i) . '@parent.co.za',
                '+27 ' . rand(60, 89) . ' ' . rand(100, 999) . ' ' . rand(1000, 9999),
                rand(1, 500) . ' Family Road, Suburb ' . rand(1, 20),
                ['Engineer', 'Doctor', 'Teacher', 'Lawyer', 'Accountant', 'Business Owner', 'Manager'][array_rand([0,1,2,3,4,5,6])],
                ['Mother', 'Father', 'Guardian'][array_rand([0,1,2])]
            ]);
            $this->parentIds[] = $this->pdo->lastInsertId();
        }
    }
    
    private function seedStaff($count) {
        $departments = ['Administration', 'Library', 'Transport', 'Maintenance', 'Security', 'IT Support'];
        $positions = ['Administrator', 'Librarian', 'Driver', 'Technician', 'Security Officer', 'IT Specialist', 'Secretary'];
        
        for ($i = 0; $i < $count; $i++) {
            $schoolId = $this->schoolIds[array_rand($this->schoolIds)];
            $firstName = $this->firstNames[array_rand($this->firstNames)];
            $lastName = $this->lastNames[array_rand($this->lastNames)];
            
            $stmt = $this->pdo->prepare("INSERT INTO staff (school_id, employee_id, first_name, last_name, email, phone, department, position, date_of_birth, hire_date, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', NOW())");
            $stmt->execute([
                $schoolId,
                'STF' . str_pad($i + 1, 4, '0', STR_PAD_LEFT),
                $firstName,
                $lastName,
                strtolower($firstName . '.' . $lastName . $i) . '@staff.edu.za',
                '+27 ' . rand(60, 89) . ' ' . rand(100, 999) . ' ' . rand(1000, 9999),
                $departments[array_rand($departments)],
                $positions[array_rand($positions)],
                date('Y-m-d', strtotime('-' . rand(25, 60) . ' years')),
                date('Y-m-d', strtotime('-' . rand(1, 10) . ' years'))
            ]);
            $this->staffIds[] = $this->pdo->lastInsertId();
        }
    }
    
    private function seedStudentParentLinks() {
        // Link each student to 1-2 parents
        foreach ($this->studentIds as $studentId) {
            $numParents = rand(1, 2);
            $linkedParents = array_rand(array_flip($this->parentIds), min($numParents, count($this->parentIds)));
            if (!is_array($linkedParents)) $linkedParents = [$linkedParents];
            
            foreach ($linkedParents as $parentId) {
                try {
                    $stmt = $this->pdo->prepare("INSERT INTO student_parents (student_id, parent_id, relationship, is_primary_contact, created_at) VALUES (?, ?, ?, ?, NOW())");
                    $stmt->execute([
                        $studentId,
                        $parentId,
                        ['Mother', 'Father', 'Guardian'][array_rand([0,1,2])],
                        rand(0, 1)
                    ]);
                } catch (Exception $e) {
                    // Skip duplicate links
                }
            }
        }
    }
    
    private function seedAttendance() {
        // Last 30 days of attendance
        for ($day = 0; $day < 30; $day++) {
            $date = date('Y-m-d', strtotime("-$day days"));
            if (date('N', strtotime($date)) >= 6) continue; // Skip weekends
            
            foreach (array_slice($this->studentIds, 0, 50) as $studentId) { // Sample of students
                $status = rand(1, 100) > 95 ? 'absent' : (rand(1, 100) > 90 ? 'late' : 'present');
                
                $stmt = $this->pdo->prepare("INSERT INTO attendance (student_id, date, status, remarks, created_at) VALUES (?, ?, ?, ?, NOW())");
                $stmt->execute([
                    $studentId,
                    $date,
                    $status,
                    $status === 'absent' ? 'Sick' : ($status === 'late' ? 'Traffic' : null)
                ]);
            }
        }
    }
    
    private function seedGrades() {
        foreach (array_slice($this->studentIds, 0, 50) as $studentId) {
            foreach (array_slice($this->subjectIds, 0, 5) as $subjectId) {
                $stmt = $this->pdo->prepare("INSERT INTO grades (student_id, subject_id, term, score, grade, remarks, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())");
                $score = rand(40, 100);
                $grade = $score >= 80 ? 'A' : ($score >= 70 ? 'B' : ($score >= 60 ? 'C' : ($score >= 50 ? 'D' : 'F')));
                $stmt->execute([
                    $studentId,
                    $subjectId,
                    'Term 4 2024',
                    $score,
                    $grade,
                    $score >= 80 ? 'Excellent work!' : ($score >= 60 ? 'Good effort' : 'Needs improvement')
                ]);
            }
        }
    }
    
    private function seedInvoices() {
        foreach (array_slice($this->studentIds, 0, 50) as $studentId) {
            // Get school_id from student
            $stmt = $this->pdo->prepare("SELECT school_id FROM students WHERE id = ?");
            $stmt->execute([$studentId]);
            $schoolId = $stmt->fetchColumn();
            
            $amount = rand(10000, 25000);
            $paid = rand(0, 1) ? $amount : rand(0, $amount);
            $status = $paid >= $amount ? 'paid' : ($paid > 0 ? 'partial' : 'pending');
            
            $stmt = $this->pdo->prepare("INSERT INTO invoices (school_id, student_id, invoice_number, amount, paid_amount, due_date, status, description, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NOW())");
            $stmt->execute([
                $schoolId,
                $studentId,
                'INV' . date('Ym') . str_pad(rand(1, 9999), 4, '0', STR_PAD_LEFT),
                $amount,
                $paid,
                date('Y-m-d', strtotime('+' . rand(7, 30) . ' days')),
                $status,
                'Term 4 2024 School Fees'
            ]);
        }
    }
    
    private function seedEvents() {
        $events = [
            ['Sports Day', 'Annual sports competition', 'event'],
            ['Parent Meeting', 'Term 4 parent-teacher meeting', 'meeting'],
            ['Science Fair', 'Student science projects exhibition', 'event'],
            ['Prize Giving', 'Annual awards ceremony', 'ceremony'],
            ['Career Day', 'Career guidance workshop', 'workshop'],
        ];
        
        foreach ($this->schoolIds as $schoolId) {
            foreach ($events as $event) {
                $stmt = $this->pdo->prepare("INSERT INTO events (school_id, title, description, event_type, event_date, start_time, end_time, location, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'upcoming', NOW())");
                $stmt->execute([
                    $schoolId,
                    $event[0],
                    $event[1],
                    $event[2],
                    date('Y-m-d', strtotime('+' . rand(7, 60) . ' days')),
                    ['08:00', '09:00', '10:00', '14:00'][array_rand([0,1,2,3])],
                    ['12:00', '13:00', '15:00', '17:00'][array_rand([0,1,2,3])],
                    ['School Hall', 'Sports Field', 'Auditorium', 'Classroom Block'][array_rand([0,1,2,3])]
                ]);
            }
        }
    }
    
    private function seedMessages() {
        $messages = [
            'Reminder: Term fees due by end of month',
            'Parent meeting scheduled for next week',
            'Sports day registration now open',
            'Report cards available for collection',
            'School closes for holidays on Friday',
        ];
        
        foreach (array_slice($this->studentIds, 0, 20) as $studentId) {
            $stmt = $this->pdo->prepare("INSERT INTO notification_logs (recipient_type, recipient_id, channel, subject, message, status, created_at) VALUES ('student', ?, 'app', 'School Notice', ?, 'sent', NOW())");
            $stmt->execute([
                $studentId,
                $messages[array_rand($messages)]
            ]);
        }
    }
    
    private function randomName() {
        return $this->firstNames[array_rand($this->firstNames)] . ' ' . $this->lastNames[array_rand($this->lastNames)];
    }
    
    public function clear() {
        $tables = ['notification_logs', 'events', 'invoices', 'payments', 'grades', 'attendance', 
                   'student_parents', 'staff', 'parents', 'students', 'teachers', 'subjects', 'classes', 'schools'];
        
        foreach ($tables as $table) {
            try {
                $this->pdo->exec("DELETE FROM $table");
            } catch (Exception $e) {
                // Table might not exist
            }
        }
        
        return ['success' => true, 'message' => 'Database cleared'];
    }
}

// Handle API request
if ($_SERVER['REQUEST_METHOD'] === 'POST' || $_SERVER['REQUEST_METHOD'] === 'GET') {
    header('Content-Type: application/json');
    
    $action = $_GET['action'] ?? 'seed';
    $seeder = new DatabaseSeeder();
    
    if ($action === 'clear') {
        echo json_encode($seeder->clear());
    } else {
        $options = [
            'schools' => intval($_GET['schools'] ?? 3),
            'students' => intval($_GET['students'] ?? 100),
            'teachers' => intval($_GET['teachers'] ?? 20),
            'parents' => intval($_GET['parents'] ?? 80),
            'staff' => intval($_GET['staff'] ?? 15),
        ];
        echo json_encode($seeder->seed($options));
    }
}
