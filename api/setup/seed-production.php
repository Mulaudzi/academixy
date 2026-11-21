<?php
require_once dirname(__DIR__).'/database/LegacyMigrationGuard.php';
rejectLegacyMigrationEntryPoint();
/**
 * Production Database Seeding Script
 * Developer-only: Populates all tables with realistic Faker data
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class ProductionSeeder {
    private $db;
    private $counts = [];
    
    public function __construct($db) {
        $this->db = $db;
    }
    
    public function run($truncate = false) {
        if ($truncate) {
            $this->truncateTables();
        }
        
        // Seed in order of dependencies
        $this->seedSchools();
        $this->seedUsers();
        $this->seedClasses();
        $this->seedSubjects();
        $this->seedTeacherAssignments();
        $this->seedStudents();
        $this->seedParents();
        $this->seedStaff();
        $this->seedTimetable();
        $this->seedExams();
        $this->seedGrades();
        $this->seedAttendance();
        $this->seedAssignments();
        $this->seedInvoices();
        $this->seedPayments();
        $this->seedLibrary();
        $this->seedTransport();
        $this->seedHealth();
        $this->seedDiscipline();
        $this->seedEvents();
        $this->seedAlumni();
        $this->seedTasks();
        $this->seedMessages();
        $this->seedAuditLogs();
        
        return $this->counts;
    }
    
    private function truncateTables() {
        $tables = [
            'audit_logs', 'messages', 'tasks', 'task_collaborators',
            'alumni', 'events', 'discipline_records', 'health_records',
            'transport_assignments', 'transport_routes', 'transport_vehicles',
            'library_issues', 'library_books', 'payments', 'invoice_items',
            'invoices', 'assignment_submissions', 'assignments', 'attendance',
            'grades', 'exam_results', 'exams', 'timetable_slots',
            'teacher_subjects', 'teacher_classes', 'student_parents',
            'staff', 'parents', 'students', 'teachers', 'subjects',
            'classes', 'users', 'schools'
        ];
        
        $this->db->exec('SET FOREIGN_KEY_CHECKS = 0');
        foreach ($tables as $table) {
            $this->db->exec("TRUNCATE TABLE {$table}");
        }
        $this->db->exec('SET FOREIGN_KEY_CHECKS = 1');
    }
    
    private function seedSchools() {
        $schools = [
            ['Greenwood Academy', 'Cape Town', 'Western Cape'],
            ['Sunrise High School', 'Johannesburg', 'Gauteng'],
            ['Riverside College', 'Durban', 'KwaZulu-Natal']
        ];
        
        $stmt = $this->db->prepare("INSERT INTO schools (name, address, city, province, phone, email, status) VALUES (?, ?, ?, ?, ?, ?, 'active')");
        
        foreach ($schools as $school) {
            $stmt->execute([
                $school[0],
                $this->randomAddress(),
                $school[1],
                $school[2],
                $this->randomPhone(),
                strtolower(str_replace(' ', '', $school[0])) . '@edu.za'
            ]);
        }
        $this->counts['schools'] = 3;
    }
    
    private function seedUsers() {
        $roles = ['admin', 'teacher', 'student', 'parent', 'staff'];
        $count = 0;
        
        // Create admin user
        $this->createUser("admin@academixy.com", 'Admin', "User", 'admin', 1);
        $count++;
        
        // Create developer user
        $this->createUser("developer@academixy.com", 'Developer', 'Admin', 'developer', 1);
        $count++;
        
        // Create teacher user
        $this->createUser("teacher@academixy.com", 'Teacher', 'Admin', 'teacher', 1);
        $count++;
        
        // Create student user
        $this->createUser("student@academixy.com", 'Student', 'Admin', 'student', 1);
        $count++;
        
        // Create parent user
        $this->createUser("parent@academixy.com", 'Parent', 'Admin', 'parent', 1);
    
    }

    private function createUser($email, $firstName, $lastName, $role, $schoolId) {
        $stmt = $this->db->prepare("INSERT INTO users (email, password_hash, first_name, last_name, role, school_id, status) VALUES (?, ?, ?, ?, ?, ?, 'active')");
        $stmt->execute([$email, password_hash('password', PASSWORD_DEFAULT), $firstName, $lastName, $role, $schoolId]);
        return $this->db->lastInsertId();
    }
    
    private function seedClasses() {
        $grades = [8, 9, 10, 11, 12];
        $sections = ['A', 'B', 'C'];
        $count = 0;
        
        $stmt = $this->db->prepare("INSERT INTO classes (school_id, name, grade_level, section, capacity, academic_year) VALUES (?, ?, ?, ?, ?, 2024)");
        
        for ($s = 1; $s <= 3; $s++) {
            foreach ($grades as $grade) {
                foreach ($sections as $section) {
                    $stmt->execute([$s, "Grade {$grade}{$section}", $grade, $section, rand(25, 35)]);
                    $count++;
                }
            }
        }
        $this->counts['classes'] = $count;
    }
    
    private function seedSubjects() {
        $subjects = [
            'Mathematics', 'English', 'Physical Sciences', 'Life Sciences',
            'History', 'Geography', 'Accounting', 'Business Studies',
            'Computer Science', 'Art', 'Music', 'Physical Education'
        ];
        $count = 0;
        
        $stmt = $this->db->prepare("INSERT INTO subjects (school_id, name, code, description) VALUES (?, ?, ?, ?)");
        
        for ($s = 1; $s <= 3; $s++) {
            foreach ($subjects as $subject) {
                $code = strtoupper(substr(str_replace(' ', '', $subject), 0, 4));
                $stmt->execute([$s, $subject, $code, "Study of {$subject}"]);
                $count++;
            }
        }
        $this->counts['subjects'] = $count;
    }
    
    private function seedTeacherAssignments() {
        // Create 40 teachers total
        $firstNames = ['Thabo', 'Jennifer', 'James', 'Priya', 'Peter', 'Fatima', 'David', 'Sarah', 'Michael', 'Linda'];
        $lastNames = ['Mokoena', 'Walsh', 'Miller', 'Naidoo', 'Van Wyk', 'Ahmed', 'Smith', 'Johnson', 'Williams', 'Brown'];
        $count = 0;
        
        $userStmt = $this->db->prepare("INSERT INTO users (email, password_hash, first_name, last_name, role, school_id, status) VALUES (?, ?, ?, ?, 'teacher', ?, 'active')");
        $teacherStmt = $this->db->prepare("INSERT INTO teachers (user_id, school_id, employee_code, qualification, specialization, join_date, status) VALUES (?, ?, ?, ?, ?, ?, 'active')");
        
        for ($s = 1; $s <= 3; $s++) {
            for ($t = 0; $t < 13; $t++) {
                $firstName = $firstNames[array_rand($firstNames)];
                $lastName = $lastNames[array_rand($lastNames)];
                $email = strtolower($firstName . '.' . $lastName . $t . $s) . '@school.com';
                
                $userStmt->execute([$email, password_hash('password123', PASSWORD_DEFAULT), $firstName, $lastName, $s]);
                $userId = $this->db->lastInsertId();
                
                $teacherStmt->execute([
                    $userId, $s, 'T' . str_pad($count + 1, 4, '0', STR_PAD_LEFT),
                    'B.Ed', 'Mathematics', date('Y-m-d', strtotime('-' . rand(1, 10) . ' years'))
                ]);
                $count++;
            }
        }
        $this->counts['teachers'] = $count;
    }
    
    private function seedStudents() {
        $firstNames = ['Sipho', 'Nomvula', 'John', 'Mary', 'Thando', 'Lerato', 'David', 'Sarah', 'Bongani', 'Precious'];
        $lastNames = ['Dlamini', 'Nkosi', 'Smith', 'Johnson', 'Molefe', 'Khumalo', 'Williams', 'Brown', 'Zulu', 'Ndlovu'];
        $count = 0;
        
        $userStmt = $this->db->prepare("INSERT INTO users (email, password_hash, first_name, last_name, role, school_id, status) VALUES (?, ?, ?, ?, 'student', ?, 'active')");
        $studentStmt = $this->db->prepare("INSERT INTO students (user_id, school_id, class_id, student_code, date_of_birth, gender, admission_date, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'active')");
        
        for ($s = 1; $s <= 3; $s++) {
            for ($i = 0; $i < 100; $i++) {
                $firstName = $firstNames[array_rand($firstNames)];
                $lastName = $lastNames[array_rand($lastNames)];
                $email = strtolower($firstName . '.' . $lastName . $i . $s) . '@student.school.com';
                $gender = rand(0, 1) ? 'male' : 'female';
                $classId = ($s - 1) * 15 + rand(1, 15);
                
                $userStmt->execute([$email, password_hash('password123', PASSWORD_DEFAULT), $firstName, $lastName, $s]);
                $userId = $this->db->lastInsertId();
                
                $studentStmt->execute([
                    $userId, $s, $classId,
                    'S' . str_pad($count + 1, 5, '0', STR_PAD_LEFT),
                    date('Y-m-d', strtotime('-' . rand(13, 18) . ' years')),
                    $gender, date('Y-m-d', strtotime('-' . rand(1, 5) . ' years'))
                ]);
                $count++;
            }
        }
        $this->counts['students'] = $count;
    }
    
    private function seedParents() {
        $firstNames = ['Robert', 'Elizabeth', 'William', 'Patricia', 'Joseph', 'Margaret', 'Charles', 'Dorothy', 'Thomas', 'Helen'];
        $lastNames = ['Dlamini', 'Nkosi', 'Smith', 'Johnson', 'Molefe', 'Khumalo', 'Williams', 'Brown', 'Zulu', 'Ndlovu'];
        $count = 0;
        
        $userStmt = $this->db->prepare("INSERT INTO users (email, password_hash, first_name, last_name, role, school_id, status) VALUES (?, ?, ?, ?, 'parent', ?, 'active')");
        $parentStmt = $this->db->prepare("INSERT INTO parents (user_id, school_id, phone, occupation, address) VALUES (?, ?, ?, ?, ?)");
        $linkStmt = $this->db->prepare("INSERT INTO student_parents (student_id, parent_id, relation) VALUES (?, ?, ?)");
        
        for ($s = 1; $s <= 3; $s++) {
            for ($i = 0; $i < 80; $i++) {
                $firstName = $firstNames[array_rand($firstNames)];
                $lastName = $lastNames[array_rand($lastNames)];
                $email = strtolower($firstName . '.' . $lastName . $i . $s) . '@parent.com';
                
                $userStmt->execute([$email, password_hash('password123', PASSWORD_DEFAULT), $firstName, $lastName, $s]);
                $userId = $this->db->lastInsertId();
                
                $parentStmt->execute([
                    $userId, $s, $this->randomPhone(),
                    ['Engineer', 'Doctor', 'Teacher', 'Accountant', 'Manager'][rand(0, 4)],
                    $this->randomAddress()
                ]);
                $parentId = $this->db->lastInsertId();
                
                // Link to 1-2 students
                $studentOffset = ($s - 1) * 100 + 1;
                $studentId = rand($studentOffset, $studentOffset + 99);
                $linkStmt->execute([$studentId, $parentId, rand(0, 1) ? 'father' : 'mother']);
                
                $count++;
            }
        }
        $this->counts['parents'] = $count;
    }
    
    private function seedStaff() {
        $positions = ['Receptionist', 'Accountant', 'IT Administrator', 'Librarian', 'Security', 'Cleaner', 'Counselor'];
        $count = 0;
        
        $userStmt = $this->db->prepare("INSERT INTO users (email, password_hash, first_name, last_name, role, school_id, status) VALUES (?, ?, ?, ?, 'staff', ?, 'active')");
        $staffStmt = $this->db->prepare("INSERT INTO staff (user_id, school_id, employee_code, position, department, join_date, status) VALUES (?, ?, ?, ?, ?, ?, 'active')");
        
        for ($s = 1; $s <= 3; $s++) {
            foreach ($positions as $position) {
                $firstName = ['John', 'Jane', 'Mike', 'Lisa', 'Tom'][rand(0, 4)];
                $lastName = ['Smith', 'Doe', 'Brown', 'Wilson', 'Taylor'][rand(0, 4)];
                $email = strtolower($firstName . '.' . $lastName . $count) . '@staff.school.com';
                
                $userStmt->execute([$email, password_hash('password123', PASSWORD_DEFAULT), $firstName, $lastName, $s]);
                $userId = $this->db->lastInsertId();
                
                $staffStmt->execute([
                    $userId, $s, 'ST' . str_pad($count + 1, 4, '0', STR_PAD_LEFT),
                    $position, 'Administration', date('Y-m-d', strtotime('-' . rand(1, 8) . ' years'))
                ]);
                $count++;
            }
        }
        $this->counts['staff'] = $count;
    }
    
    private function seedTimetable() {
        $days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'];
        $times = ['08:00', '09:00', '10:30', '11:30', '13:00', '14:00'];
        $count = 0;
        
        $stmt = $this->db->prepare("INSERT INTO timetable_slots (school_id, class_id, subject_id, teacher_id, day_of_week, start_time, end_time, room) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
        
        for ($s = 1; $s <= 3; $s++) {
            $classOffset = ($s - 1) * 15 + 1;
            $subjectOffset = ($s - 1) * 12 + 1;
            $teacherOffset = ($s - 1) * 13 + 1;
            
            for ($c = $classOffset; $c < $classOffset + 15; $c++) {
                foreach ($days as $day) {
                    foreach ($times as $i => $time) {
                        $endTime = date('H:i', strtotime($time) + 3600);
                        $stmt->execute([
                            $s, $c, rand($subjectOffset, $subjectOffset + 11),
                            rand($teacherOffset, $teacherOffset + 12), $day, $time, $endTime,
                            'Room ' . rand(100, 300)
                        ]);
                        $count++;
                    }
                }
            }
        }
        $this->counts['timetable_slots'] = $count;
    }
    
    private function seedExams() {
        $types = ['mid-term', 'final', 'practical', 'oral'];
        $count = 0;
        
        $stmt = $this->db->prepare("INSERT INTO exams (school_id, class_id, subject_id, name, type, exam_date, start_time, duration, total_marks, pass_marks, venue, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        
        for ($s = 1; $s <= 3; $s++) {
            for ($i = 0; $i < 10; $i++) {
                $type = $types[array_rand($types)];
                $classId = ($s - 1) * 15 + rand(1, 15);
                $subjectId = ($s - 1) * 12 + rand(1, 12);
                
                $stmt->execute([
                    $s, $classId, $subjectId,
                    ucfirst($type) . ' Exam ' . ($i + 1),
                    $type,
                    date('Y-m-d', strtotime('+' . rand(1, 60) . ' days')),
                    ['08:00', '10:00', '14:00'][rand(0, 2)],
                    rand(60, 180), 100, 40,
                    'Hall ' . chr(65 + rand(0, 3)),
                    ['scheduled', 'completed'][rand(0, 1)]
                ]);
                $count++;
            }
        }
        $this->counts['exams'] = $count;
    }
    
    private function seedGrades() {
        $count = 0;
        $stmt = $this->db->prepare("INSERT INTO grades (student_id, subject_id, exam_id, marks_obtained, grade_letter, term, year) VALUES (?, ?, ?, ?, ?, ?, 2024)");
        
        for ($s = 1; $s <= 3; $s++) {
            $studentOffset = ($s - 1) * 100 + 1;
            $subjectOffset = ($s - 1) * 12 + 1;
            $examOffset = ($s - 1) * 10 + 1;
            
            for ($st = $studentOffset; $st < $studentOffset + 100; $st++) {
                for ($term = 1; $term <= 2; $term++) {
                    $marks = rand(30, 100);
                    $grade = $marks >= 80 ? 'A' : ($marks >= 60 ? 'B' : ($marks >= 50 ? 'C' : ($marks >= 40 ? 'D' : 'F')));
                    $stmt->execute([$st, rand($subjectOffset, $subjectOffset + 11), rand($examOffset, $examOffset + 9), $marks, $grade, $term]);
                    $count++;
                }
            }
        }
        $this->counts['grades'] = $count;
    }
    
    private function seedAttendance() {
        $count = 0;
        $statuses = ['present', 'absent', 'late', 'excused'];
        $stmt = $this->db->prepare("INSERT INTO attendance (student_id, class_id, date, status, remarks) VALUES (?, ?, ?, ?, ?)");
        
        for ($day = 0; $day < 30; $day++) {
            $date = date('Y-m-d', strtotime("-{$day} days"));
            for ($st = 1; $st <= 300; $st++) {
                $status = $statuses[rand(0, 100) < 85 ? 0 : rand(1, 3)];
                $classId = (int)(($st - 1) / 20) + 1;
                $stmt->execute([$st, $classId, $date, $status, $status !== 'present' ? 'Auto-generated' : null]);
                $count++;
            }
        }
        $this->counts['attendance'] = $count;
    }
    
    private function seedAssignments() {
        $count = 0;
        $stmt = $this->db->prepare("INSERT INTO assignments (school_id, class_id, subject_id, teacher_id, title, description, due_date, total_marks, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')");
        
        for ($s = 1; $s <= 3; $s++) {
            for ($i = 0; $i < 20; $i++) {
                $stmt->execute([
                    $s, ($s - 1) * 15 + rand(1, 15), ($s - 1) * 12 + rand(1, 12), ($s - 1) * 13 + rand(1, 13),
                    'Assignment ' . ($i + 1), 'Complete the following exercises', date('Y-m-d', strtotime('+' . rand(7, 30) . ' days')), rand(20, 50)
                ]);
                $count++;
            }
        }
        $this->counts['assignments'] = $count;
    }
    
    private function seedInvoices() {
        $count = 0;
        $statuses = ['paid', 'pending', 'overdue', 'partial'];
        $stmt = $this->db->prepare("INSERT INTO invoices (school_id, student_id, invoice_number, amount, due_date, status, issued_date) VALUES (?, ?, ?, ?, ?, ?, ?)");
        
        for ($s = 1; $s <= 3; $s++) {
            $studentOffset = ($s - 1) * 100 + 1;
            for ($i = 0; $i < 50; $i++) {
                $studentId = $studentOffset + ($i % 100);
                $status = $statuses[rand(0, 3)];
                $stmt->execute([
                    $s, $studentId, 'INV' . str_pad($count + 1, 6, '0', STR_PAD_LEFT),
                    rand(5000, 25000), date('Y-m-d', strtotime('+' . rand(-30, 30) . ' days')),
                    $status, date('Y-m-d', strtotime('-' . rand(1, 60) . ' days'))
                ]);
                $count++;
            }
        }
        $this->counts['invoices'] = $count;
    }
    
    private function seedPayments() {
        $count = 0;
        $methods = ['cash', 'card', 'eft', 'mobile'];
        $stmt = $this->db->prepare("INSERT INTO payments (invoice_id, amount, payment_method, payment_date, reference, status) VALUES (?, ?, ?, ?, ?, 'completed')");
        
        for ($i = 1; $i <= 150; $i++) {
            if (rand(0, 1)) {
                $stmt->execute([
                    $i, rand(1000, 10000), $methods[rand(0, 3)],
                    date('Y-m-d', strtotime('-' . rand(1, 30) . ' days')),
                    'PAY' . str_pad($count + 1, 8, '0', STR_PAD_LEFT)
                ]);
                $count++;
            }
        }
        $this->counts['payments'] = $count;
    }
    
    private function seedLibrary() {
        $categories = ['Fiction', 'Non-Fiction', 'Science', 'Mathematics', 'History', 'Literature'];
        $count = 0;
        
        $bookStmt = $this->db->prepare("INSERT INTO library_books (school_id, title, author, isbn, category, copies_total, copies_available) VALUES (?, ?, ?, ?, ?, ?, ?)");
        
        for ($s = 1; $s <= 3; $s++) {
            for ($i = 0; $i < 200; $i++) {
                $copies = rand(3, 10);
                $bookStmt->execute([
                    $s, 'Book Title ' . ($i + 1), 'Author ' . rand(1, 50),
                    '978-' . rand(1000000000, 9999999999),
                    $categories[array_rand($categories)], $copies, rand(1, $copies)
                ]);
                $count++;
            }
        }
        $this->counts['library_books'] = $count;
    }
    
    private function seedTransport() {
        $count = 0;
        
        $vehicleStmt = $this->db->prepare("INSERT INTO transport_vehicles (school_id, registration, type, capacity, driver_name, driver_phone, status) VALUES (?, ?, ?, ?, ?, ?, 'active')");
        $routeStmt = $this->db->prepare("INSERT INTO transport_routes (school_id, vehicle_id, name, stops, departure_time, arrival_time) VALUES (?, ?, ?, ?, ?, ?)");
        
        for ($s = 1; $s <= 3; $s++) {
            for ($v = 0; $v < 5; $v++) {
                $vehicleStmt->execute([
                    $s, 'CA ' . rand(100, 999) . '-' . rand(100, 999),
                    ['Bus', 'Van', 'Minibus'][rand(0, 2)], rand(20, 50),
                    'Driver ' . ($v + 1), $this->randomPhone()
                ]);
                $vehicleId = $this->db->lastInsertId();
                
                $routeStmt->execute([
                    $s, $vehicleId, 'Route ' . chr(65 + $v),
                    json_encode(['Stop 1', 'Stop 2', 'Stop 3', 'School']),
                    '07:' . str_pad(rand(0, 30), 2, '0', STR_PAD_LEFT),
                    '08:00'
                ]);
                $count++;
            }
        }
        $this->counts['vehicles'] = 15;
        $this->counts['routes'] = $count;
    }
    
    private function seedHealth() {
        $conditions = ['Asthma', 'Diabetes', 'Allergies', 'ADHD', null, null, null];
        $count = 0;
        
        $stmt = $this->db->prepare("INSERT INTO health_records (student_id, blood_type, allergies, medical_conditions, emergency_contact, last_checkup) VALUES (?, ?, ?, ?, ?, ?)");
        
        for ($st = 1; $st <= 300; $st++) {
            if (rand(0, 100) < 30) {
                $stmt->execute([
                    $st, ['A+', 'B+', 'O+', 'AB+', 'A-', 'B-', 'O-'][rand(0, 6)],
                    rand(0, 1) ? 'Peanuts, Dust' : null,
                    $conditions[array_rand($conditions)],
                    $this->randomPhone(),
                    date('Y-m-d', strtotime('-' . rand(30, 365) . ' days'))
                ]);
                $count++;
            }
        }
        $this->counts['health_records'] = $count;
    }
    
    private function seedDiscipline() {
        $types = ['warning', 'detention', 'suspension', 'merit'];
        $categories = ['Late arrival', 'Disruptive behavior', 'Academic excellence', 'Fighting', 'Dress code'];
        $count = 0;
        
        $stmt = $this->db->prepare("INSERT INTO discipline_records (student_id, school_id, date, type, category, description, reported_by, action_taken, demerit_points, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
        
        for ($s = 1; $s <= 3; $s++) {
            for ($i = 0; $i < 15; $i++) {
                $type = $types[array_rand($types)];
                $points = $type === 'merit' ? -rand(1, 5) : rand(1, 10);
                $stmt->execute([
                    ($s - 1) * 100 + rand(1, 100), $s,
                    date('Y-m-d', strtotime('-' . rand(1, 90) . ' days')),
                    $type, $categories[array_rand($categories)],
                    'Auto-generated discipline record', 'Teacher Name',
                    'Action taken as per school policy', $points,
                    ['pending', 'resolved'][rand(0, 1)]
                ]);
                $count++;
            }
        }
        $this->counts['discipline_records'] = $count;
    }
    
    private function seedEvents() {
        $types = ['academic', 'sports', 'cultural', 'meeting', 'holiday'];
        $count = 0;
        
        $stmt = $this->db->prepare("INSERT INTO events (school_id, title, description, event_type, start_date, end_date, location, status) VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled')");
        
        for ($s = 1; $s <= 3; $s++) {
            for ($i = 0; $i < 7; $i++) {
                $startDate = date('Y-m-d', strtotime('+' . rand(1, 60) . ' days'));
                $stmt->execute([
                    $s, 'Event ' . ($i + 1), 'Description for event',
                    $types[array_rand($types)], $startDate, $startDate,
                    'Main Hall'
                ]);
                $count++;
            }
        }
        $this->counts['events'] = $count;
    }
    
    private function seedAlumni() {
        $count = 0;
        $stmt = $this->db->prepare("INSERT INTO alumni (school_id, first_name, last_name, graduation_year, email, phone, current_occupation, company) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
        
        $firstNames = ['Sipho', 'Nomvula', 'John', 'Mary', 'Thando'];
        $lastNames = ['Dlamini', 'Nkosi', 'Smith', 'Johnson', 'Molefe'];
        
        for ($s = 1; $s <= 3; $s++) {
            for ($i = 0; $i < 25; $i++) {
                $firstName = $firstNames[array_rand($firstNames)];
                $lastName = $lastNames[array_rand($lastNames)];
                $stmt->execute([
                    $s, $firstName, $lastName, rand(2010, 2023),
                    strtolower($firstName . '.' . $lastName . $i) . '@alumni.com',
                    $this->randomPhone(),
                    ['Engineer', 'Doctor', 'Teacher', 'Lawyer', 'Entrepreneur'][rand(0, 4)],
                    ['Company A', 'Company B', 'Self-employed', 'Hospital', 'School'][rand(0, 4)]
                ]);
                $count++;
            }
        }
        $this->counts['alumni'] = $count;
    }
    
    private function seedTasks() {
        $count = 0;
        $priorities = ['low', 'medium', 'high'];
        $statuses = ['pending', 'in_progress', 'completed'];
        
        $stmt = $this->db->prepare("INSERT INTO tasks (school_id, assigned_to, title, description, due_date, priority, status) VALUES (?, ?, ?, ?, ?, ?, ?)");
        
        for ($s = 1; $s <= 3; $s++) {
            for ($i = 0; $i < 20; $i++) {
                $stmt->execute([
                    $s, rand(1, 50), 'Task ' . ($i + 1),
                    'Complete this task by the due date',
                    date('Y-m-d', strtotime('+' . rand(1, 30) . ' days')),
                    $priorities[rand(0, 2)], $statuses[rand(0, 2)]
                ]);
                $count++;
            }
        }
        $this->counts['tasks'] = $count;
    }
    
    private function seedMessages() {
        $count = 0;
        $stmt = $this->db->prepare("INSERT INTO messages (sender_id, recipient_id, subject, body, sent_at, read_at) VALUES (?, ?, ?, ?, ?, ?)");
        
        for ($i = 0; $i < 50; $i++) {
            $sentAt = date('Y-m-d H:i:s', strtotime('-' . rand(1, 30) . ' days'));
            $stmt->execute([
                rand(1, 50), rand(1, 50), 'Message Subject ' . ($i + 1),
                'This is the body of the message.', $sentAt,
                rand(0, 1) ? date('Y-m-d H:i:s', strtotime($sentAt . ' +' . rand(1, 24) . ' hours')) : null
            ]);
            $count++;
        }
        $this->counts['messages'] = $count;
    }
    
    private function seedAuditLogs() {
        $count = 0;
        $actions = ['login', 'logout', 'create', 'update', 'delete', 'view'];
        $entities = ['student', 'teacher', 'class', 'exam', 'invoice'];
        
        $stmt = $this->db->prepare("INSERT INTO audit_logs (user_id, action, entity_type, entity_id, details, ip_address, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)");
        
        for ($i = 0; $i < 100; $i++) {
            $stmt->execute([
                rand(1, 50), $actions[array_rand($actions)],
                $entities[array_rand($entities)], rand(1, 100),
                json_encode(['auto_generated' => true]),
                '192.168.1.' . rand(1, 255),
                date('Y-m-d H:i:s', strtotime('-' . rand(1, 90) . ' days'))
            ]);
            $count++;
        }
        $this->counts['audit_logs'] = $count;
    }
    
    private function randomPhone() {
        return '0' . rand(71, 84) . ' ' . rand(100, 999) . ' ' . rand(1000, 9999);
    }
    
    private function randomAddress() {
        return rand(1, 999) . ' ' . ['Main', 'Oak', 'Pine', 'Church', 'High'][rand(0, 4)] . ' Street, ' . ['Cape Town', 'Johannesburg', 'Durban'][rand(0, 2)];
    }
}

// Execute seeding
header('Content-Type: application/json');

try {
    $auth = new AuthMiddleware();
    $user = $auth->authenticate();
    
    if (!$user || $user['role'] !== 'developer') {
        http_response_code(403);
        echo json_encode(['success' => false, 'message' => 'Developer access required']);
        exit;
    }
    
    $truncate = isset($_GET['truncate']) && $_GET['truncate'] === 'true';
    
    $seeder = new ProductionSeeder($db);
    $counts = $seeder->run($truncate);
    
    echo json_encode([
        'success' => true,
        'message' => 'Production data seeded successfully',
        'seeded' => $counts
    ]);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'message' => $e->getMessage()]);
}
