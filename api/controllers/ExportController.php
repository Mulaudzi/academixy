<?php
/**
 * Export Controller
 * Handles PDF and CSV exports for all modules
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/PDFService.php';

// PDF class for TCPDF customization
class ExportPDFClass extends TCPDF {
    private $titleText = '';
    private $schoolName = '';
    
    public function __construct($title, $school) {
        parent::__construct();
        $this->titleText = $title;
        $this->schoolName = $school['name'] ?? 'School';
    }
    
    public function Header() {
        $this->SetFont('helvetica', 'B', 15);
        $this->Cell(0, 10, $this->schoolName, 0, false, 'C', false, '', 0, false, 'M', 'M');
        $this->Ln();
        $this->SetFont('helvetica', '', 10);
        $this->Cell(0, 5, $this->titleText, 0, false, 'C', false, '', 0, false, 'M', 'M');
        $this->Ln(10);
    }
    
    public function Footer() {
        $this->SetY(-15);
        $this->SetFont('helvetica', 'I', 8);
        $this->Cell(0, 10, 'Page ' . $this->getAliasNumPage() . '/' . $this->getAliasNbPages(), 0, false, 'C', false, '', 0, false, 'T', 'M');
    }
}

class ExportController {
    private $db;

    public function __construct() {
        $this->db = getDB();
    }

    // ===================== STUDENTS =====================
    public function exportStudentsPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('students.view');
        $data = $this->getStudentsData($payload, $params);
        
        return $this->generatePDF('Students Report', $data, [
            'Student ID', 'Name', 'Grade', 'Class', 'Status', 'Admission Date'
        ], function($row) {
            return [
                $row['student_id'],
                $row['first_name'] . ' ' . $row['last_name'],
                $row['grade'],
                $row['class_name'] ?? 'N/A',
                ucfirst($row['status']),
                date('Y-m-d', strtotime($row['admission_date']))
            ];
        }, $payload['school_id']);
    }

    public function exportStudentsCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('students.view');
        $data = $this->getStudentsData($payload, $params);
        
        return $this->generateCSV('students', $data, [
            'student_id', 'first_name', 'last_name', 'grade', 'class_name', 'status', 'admission_date', 'email'
        ]);
    }

    private function getStudentsData($payload, $params) {
        $where = ["s.school_id = ?", "s.status != 'deleted'"];
        $bindings = [$payload['school_id']];
        
        if (!empty($params['grade'])) {
            $where[] = "s.grade = ?";
            $bindings[] = $params['grade'];
        }
        if (!empty($params['status'])) {
            $where[] = "s.status = ?";
            $bindings[] = $params['status'];
        }
        
        $whereClause = implode(' AND ', $where);
        $stmt = $this->db->prepare("
            SELECT s.*, u.email, c.name as class_name
            FROM students s
            LEFT JOIN users u ON s.user_id = u.id
            LEFT JOIN classes c ON s.class_id = c.id
            WHERE {$whereClause}
            ORDER BY s.last_name, s.first_name
        ");
        $stmt->execute($bindings);
        return $stmt->fetchAll();
    }

    // ===================== TEACHERS =====================
    public function exportTeachersPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('teachers.view');
        $data = $this->getTeachersData($payload, $params);
        
        return $this->generatePDF('Teachers Report', $data, [
            'Staff ID', 'Name', 'Department', 'Specialization', 'Status', 'Join Date'
        ], function($row) {
            return [
                $row['staff_id'],
                $row['first_name'] . ' ' . $row['last_name'],
                $row['department'] ?? 'N/A',
                $row['specialization'] ?? 'N/A',
                ucfirst($row['status']),
                date('Y-m-d', strtotime($row['join_date']))
            ];
        }, $payload['school_id']);
    }

    public function exportTeachersCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('teachers.view');
        $data = $this->getTeachersData($payload, $params);
        
        return $this->generateCSV('teachers', $data, [
            'staff_id', 'first_name', 'last_name', 'department', 'specialization', 'status', 'join_date', 'email'
        ]);
    }

    private function getTeachersData($payload, $params) {
        $stmt = $this->db->prepare("
            SELECT t.*, u.email
            FROM teachers t
            LEFT JOIN users u ON t.user_id = u.id
            WHERE t.school_id = ? AND t.status != 'deleted'
            ORDER BY t.last_name, t.first_name
        ");
        $stmt->execute([$payload['school_id']]);
        return $stmt->fetchAll();
    }

    // ===================== PARENTS =====================
    public function exportParentsPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('parents.view');
        $data = $this->getParentsData($payload, $params);
        
        return $this->generatePDF('Parents Report', $data, [
            'Name', 'Email', 'Phone', 'Address', 'Children Count'
        ], function($row) {
            return [
                $row['first_name'] . ' ' . $row['last_name'],
                $row['email'] ?? 'N/A',
                $row['phone'] ?? 'N/A',
                $row['address'] ?? 'N/A',
                $row['children_count']
            ];
        }, $payload['school_id']);
    }

    public function exportParentsCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('parents.view');
        $data = $this->getParentsData($payload, $params);
        
        return $this->generateCSV('parents', $data, [
            'first_name', 'last_name', 'email', 'phone', 'address', 'occupation', 'children_count'
        ]);
    }

    private function getParentsData($payload, $params) {
        $stmt = $this->db->prepare("
            SELECT p.*, u.email, u.phone,
                   (SELECT COUNT(*) FROM student_parents sp WHERE sp.parent_id = p.id) as children_count
            FROM parents p
            LEFT JOIN users u ON p.user_id = u.id
            WHERE p.school_id = ?
            ORDER BY p.last_name, p.first_name
        ");
        $stmt->execute([$payload['school_id']]);
        return $stmt->fetchAll();
    }

    // ===================== STAFF =====================
    public function exportStaffPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('staff.view');
        $data = $this->getStaffData($payload, $params);
        
        return $this->generatePDF('Staff Report', $data, [
            'Staff ID', 'Name', 'Position', 'Department', 'Status', 'Join Date'
        ], function($row) {
            return [
                $row['staff_id'],
                $row['first_name'] . ' ' . $row['last_name'],
                $row['position'] ?? 'N/A',
                $row['department'] ?? 'N/A',
                ucfirst($row['status']),
                date('Y-m-d', strtotime($row['join_date']))
            ];
        }, $payload['school_id']);
    }

    public function exportStaffCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('staff.view');
        $data = $this->getStaffData($payload, $params);
        
        return $this->generateCSV('staff', $data, [
            'staff_id', 'first_name', 'last_name', 'position', 'department', 'status', 'join_date', 'email'
        ]);
    }

    private function getStaffData($payload, $params) {
        $stmt = $this->db->prepare("
            SELECT s.*, u.email
            FROM staff s
            LEFT JOIN users u ON s.user_id = u.id
            WHERE s.school_id = ? AND s.status != 'deleted'
            ORDER BY s.last_name, s.first_name
        ");
        $stmt->execute([$payload['school_id']]);
        return $stmt->fetchAll();
    }

    // ===================== CLASSES =====================
    public function exportClassesPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('classes.view');
        $data = $this->getClassesData($payload, $params);
        
        return $this->generatePDF('Classes Report', $data, [
            'Class Name', 'Grade', 'Section', 'Teacher', 'Students', 'Capacity'
        ], function($row) {
            return [
                $row['name'],
                $row['grade'],
                $row['section'] ?? 'N/A',
                $row['teacher_name'] ?? 'N/A',
                $row['student_count'],
                $row['capacity'] ?? 'N/A'
            ];
        }, $payload['school_id']);
    }

    public function exportClassesCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('classes.view');
        $data = $this->getClassesData($payload, $params);
        
        return $this->generateCSV('classes', $data, [
            'name', 'grade', 'section', 'teacher_name', 'student_count', 'capacity', 'room_number'
        ]);
    }

    private function getClassesData($payload, $params) {
        $stmt = $this->db->prepare("
            SELECT c.*, 
                   CONCAT(t.first_name, ' ', t.last_name) as teacher_name,
                   (SELECT COUNT(*) FROM students s WHERE s.class_id = c.id) as student_count
            FROM classes c
            LEFT JOIN teachers t ON c.teacher_id = t.id
            WHERE c.school_id = ?
            ORDER BY c.grade, c.name
        ");
        $stmt->execute([$payload['school_id']]);
        return $stmt->fetchAll();
    }

    // ===================== SUBJECTS =====================
    public function exportSubjectsPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('subjects.view');
        $data = $this->getSubjectsData($payload, $params);
        
        return $this->generatePDF('Subjects Report', $data, [
            'Code', 'Name', 'Department', 'Grade Level', 'Credits', 'Status'
        ], function($row) {
            return [
                $row['code'] ?? 'N/A',
                $row['name'],
                $row['department'] ?? 'N/A',
                $row['grade_level'] ?? 'All',
                $row['credits'] ?? 1,
                ucfirst($row['status'] ?? 'active')
            ];
        }, $payload['school_id']);
    }

    public function exportSubjectsCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('subjects.view');
        $data = $this->getSubjectsData($payload, $params);
        
        return $this->generateCSV('subjects', $data, [
            'code', 'name', 'department', 'grade_level', 'credits', 'status', 'description'
        ]);
    }

    private function getSubjectsData($payload, $params) {
        $stmt = $this->db->prepare("
            SELECT s.*
            FROM subjects s
            WHERE s.school_id = ?
            ORDER BY s.name
        ");
        $stmt->execute([$payload['school_id']]);
        return $stmt->fetchAll();
    }

    // ===================== EXAMS =====================
    public function exportExamsPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('exams.view');
        $data = $this->getExamsData($payload, $params);
        
        return $this->generatePDF('Exams Report', $data, [
            'Exam Name', 'Subject', 'Class', 'Date', 'Total Marks', 'Status'
        ], function($row) {
            return [
                $row['name'],
                $row['subject_name'] ?? 'N/A',
                $row['class_name'] ?? 'N/A',
                date('Y-m-d', strtotime($row['date'])),
                $row['total_marks'],
                ucfirst($row['status'] ?? 'scheduled')
            ];
        }, $payload['school_id']);
    }

    public function exportExamsCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('exams.view');
        $data = $this->getExamsData($payload, $params);
        
        return $this->generateCSV('exams', $data, [
            'name', 'exam_type', 'subject_name', 'class_name', 'date', 'total_marks', 'passing_marks', 'status'
        ]);
    }

    private function getExamsData($payload, $params) {
        $where = ["e.school_id = ?"];
        $bindings = [$payload['school_id']];
        
        if (!empty($params['status'])) {
            $where[] = "e.status = ?";
            $bindings[] = $params['status'];
        }
        if (!empty($params['date_from'])) {
            $where[] = "e.date >= ?";
            $bindings[] = $params['date_from'];
        }
        if (!empty($params['date_to'])) {
            $where[] = "e.date <= ?";
            $bindings[] = $params['date_to'];
        }
        
        $whereClause = implode(' AND ', $where);
        $stmt = $this->db->prepare("
            SELECT e.*, s.name as subject_name, c.name as class_name
            FROM exams e
            LEFT JOIN subjects s ON e.subject_id = s.id
            LEFT JOIN classes c ON e.class_id = c.id
            WHERE {$whereClause}
            ORDER BY e.date DESC
        ");
        $stmt->execute($bindings);
        return $stmt->fetchAll();
    }

    // ===================== GRADES =====================
    public function exportGradesPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('grades.view');
        $data = $this->getGradesData($payload, $params);
        
        return $this->generatePDF('Grades Report', $data, [
            'Student', 'Subject', 'Exam', 'Marks', 'Grade', 'Percentage'
        ], function($row) {
            return [
                $row['student_name'],
                $row['subject_name'] ?? 'N/A',
                $row['exam_name'] ?? 'N/A',
                $row['marks_obtained'] . '/' . ($row['total_marks'] ?? 100),
                $row['grade_letter'],
                is_numeric($row['percentage']) ? number_format((float)$row['percentage'], 1) . '%' : 'â€”'
            ];
        }, $payload['school_id']);
    }

    public function exportGradesCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('grades.view');
        $data = $this->getGradesData($payload, $params);
        
        return $this->generateCSV('grades', $data, [
            'student_name', 'subject_name', 'exam_name', 'marks_obtained', 'grade_letter', 'percentage', 'term'
        ]);
    }

    private function getGradesData($payload, $params) {
        require_once __DIR__.'/../services/CampusReadScope.php';
        [$scope,$bindings]=CampusReadScope::isFamily($payload)
            ? CampusReadScope::learner($payload,'scope_student.id=g.student_id',true)
            : ($payload['role']==='teacher'?CampusReadScope::teacherMarks($payload):['1=1',[]]);
        $stmt = $this->db->prepare("
            SELECT g.*, 
                   CONCAT(st.first_name, ' ', st.last_name) as student_name,
                   s.name as subject_name, e.name as exam_name, e.total_marks
            FROM (SELECT * FROM grades WHERE pending_review IS NULL) g
            JOIN students st ON g.student_id = st.id AND st.school_id = g.school_id
            LEFT JOIN subjects s ON g.subject_id = s.id AND s.school_id = g.school_id
            LEFT JOIN exams e ON g.exam_id = e.id AND e.school_id = g.school_id
            WHERE g.school_id = ? AND $scope
            ORDER BY st.last_name, st.first_name, s.name
        ");
        $stmt->execute([$payload['school_id'],...$bindings]);
        return $stmt->fetchAll();
    }

    // ===================== ATTENDANCE =====================
    public function exportAttendancePdf($params = []) {
        $payload = RBACMiddleware::requirePermission('attendance.view');
        $data = $this->getAttendanceData($payload, $params);
        
        return $this->generatePDF('Attendance Report', $data, [
            'Date', 'Student', 'Class', 'Status', 'Check In', 'Check Out'
        ], function($row) {
            return [
                date('Y-m-d', strtotime($row['date'])),
                $row['student_name'],
                $row['class_name'] ?? 'N/A',
                ucfirst($row['status']),
                $row['check_in_time'] ?? 'N/A',
                $row['check_out_time'] ?? 'N/A'
            ];
        }, $payload['school_id']);
    }

    public function exportAttendanceCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('attendance.view');
        $data = $this->getAttendanceData($payload, $params);
        
        return $this->generateCSV('attendance', $data, [
            'date', 'student_name', 'class_name', 'status', 'check_in_time', 'check_out_time', 'remarks'
        ]);
    }

    private function getAttendanceData($payload, $params) {
        $where = ["a.school_id = ?"];
        $bindings = [$payload['school_id']];
        require_once __DIR__.'/../services/CampusReadScope.php';
        if (CampusReadScope::isFamily($payload)) {
            [$scope,$args]=CampusReadScope::learner($payload,'scope_student.id=a.student_id',true);
            $where[]=$scope;
            array_push($bindings,...$args);
        }
        
        if (!empty($params['date_from'])) {
            $where[] = "a.date >= ?";
            $bindings[] = $params['date_from'];
        }
        if (!empty($params['date_to'])) {
            $where[] = "a.date <= ?";
            $bindings[] = $params['date_to'];
        }
        if (!empty($params['class_id'])) {
            $where[] = "s.class_id = ?";
            $bindings[] = $params['class_id'];
        }
        
        $whereClause = implode(' AND ', $where);
        $stmt = $this->db->prepare("
            SELECT a.*, 
                   CONCAT(s.first_name, ' ', s.last_name) as student_name,
                   c.name as class_name
            FROM attendance a
            LEFT JOIN students s ON a.student_id = s.id
            LEFT JOIN classes c ON s.class_id = c.id
            WHERE {$whereClause}
            ORDER BY a.date DESC, s.last_name
        ");
        $stmt->execute($bindings);
        return $stmt->fetchAll();
    }

    // ===================== INVOICES =====================
    public function exportInvoicesPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('invoices.view');
        $data = $this->getInvoicesData($payload, $params);
        
        return $this->generatePDF('Invoices Report', $data, [
            'Invoice #', 'Student', 'Amount', 'Due Date', 'Status', 'Paid'
        ], function($row) {
            return [
                $row['invoice_number'],
                $row['student_name'],
                number_format($row['total_amount'], 2),
                date('Y-m-d', strtotime($row['due_date'])),
                ucfirst($row['status']),
                number_format($row['paid_amount'] ?? 0, 2)
            ];
        }, $payload['school_id']);
    }

    public function exportInvoicesCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('invoices.view');
        $data = $this->getInvoicesData($payload, $params);
        
        return $this->generateCSV('invoices', $data, [
            'invoice_number', 'student_name', 'total_amount', 'paid_amount', 'due_date', 'status', 'created_at'
        ]);
    }

    private function getInvoicesData($payload, $params) {
        $stmt = $this->db->prepare("
            SELECT i.*, 
                   CONCAT(s.first_name, ' ', s.last_name) as student_name
            FROM invoices i
            LEFT JOIN students s ON i.student_id = s.id
            WHERE i.school_id = ?
            ORDER BY i.created_at DESC
        ");
        $stmt->execute([$payload['school_id']]);
        return $stmt->fetchAll();
    }

    // ===================== HEALTH =====================
    public function exportHealthPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('health.view');
        $data = $this->getHealthData($payload, $params);
        
        return $this->generatePDF('Health Records Report', $data, [
            'Student', 'Blood Type', 'Allergies', 'Conditions', 'Last Checkup'
        ], function($row) {
            return [
                $row['student_name'],
                $row['blood_type'] ?? 'N/A',
                $row['allergies'] ?? 'None',
                $row['medical_conditions'] ?? 'None',
                $row['last_checkup'] ? date('Y-m-d', strtotime($row['last_checkup'])) : 'N/A'
            ];
        }, $payload['school_id']);
    }

    public function exportHealthCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('health.view');
        $data = $this->getHealthData($payload, $params);
        
        return $this->generateCSV('health_records', $data, [
            'student_name', 'blood_type', 'allergies', 'medical_conditions', 'medications', 'emergency_contact', 'last_checkup'
        ]);
    }

    private function getHealthData($payload, $params) {
        require_once __DIR__.'/HealthController.php';
        $result=(new HealthController())->index($params);
        if (!isset($result['data'])) throw new DomainException('Health export unavailable',403);
        return $result['data'];
    }

    // ===================== DISCIPLINE =====================
    public function exportDisciplinePdf($params = []) {
        $payload = RBACMiddleware::requirePermission('discipline.view');
        $data = $this->getDisciplineData($payload, $params);
        
        return $this->generatePDF('Discipline Records', $data, [
            'Date', 'Student', 'Incident Type', 'Description', 'Action', 'Status'
        ], function($row) {
            return [
                date('Y-m-d', strtotime($row['incident_date'])),
                $row['student_name'],
                ucfirst($row['incident_type']),
                substr($row['description'] ?? '', 0, 50),
                $row['action_taken'] ?? 'N/A',
                ucfirst($row['status'])
            ];
        }, $payload['school_id']);
    }

    public function exportDisciplineCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('discipline.view');
        $data = $this->getDisciplineData($payload, $params);
        
        return $this->generateCSV('discipline', $data, [
            'incident_date', 'student_name', 'incident_type', 'description', 'action_taken', 'status', 'reported_by'
        ]);
    }

    private function getDisciplineData($payload, $params) {
        $stmt = $this->db->prepare("
            SELECT d.*, 
                   CONCAT(s.first_name, ' ', s.last_name) as student_name,
                   CONCAT(u.first_name, ' ', u.last_name) as reported_by
            FROM discipline_records d
            LEFT JOIN students s ON d.student_id = s.id
            LEFT JOIN users u ON d.reported_by = u.id
            WHERE d.school_id = ?
            ORDER BY d.incident_date DESC
        ");
        $stmt->execute([$payload['school_id']]);
        return $stmt->fetchAll();
    }

    // ===================== EVENTS =====================
    public function exportEventsPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('events.view');
        $data = $this->getEventsData($payload, $params);
        
        return $this->generatePDF('Events Report', $data, [
            'Title', 'Type', 'Start Date', 'End Date', 'Location', 'Status'
        ], function($row) {
            return [
                $row['title'],
                ucfirst($row['event_type'] ?? 'general'),
                date('Y-m-d', strtotime($row['start_date'])),
                $row['end_date'] ? date('Y-m-d', strtotime($row['end_date'])) : 'N/A',
                $row['location'] ?? 'N/A',
                ucfirst($row['status'] ?? 'active')
            ];
        }, $payload['school_id']);
    }

    public function exportEventsCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('events.view');
        $data = $this->getEventsData($payload, $params);
        
        return $this->generateCSV('events', $data, [
            'title', 'event_type', 'start_date', 'end_date', 'location', 'description', 'status'
        ]);
    }

    private function getEventsData($payload, $params) {
        $stmt = $this->db->prepare("
            SELECT e.*
            FROM events e
            WHERE e.school_id = ?
            ORDER BY e.start_date DESC
        ");
        $stmt->execute([$payload['school_id']]);
        return $stmt->fetchAll();
    }

    // ===================== ALUMNI =====================
    public function exportAlumniPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('alumni.view');
        $data = $this->getAlumniData($payload, $params);
        
        return $this->generatePDF('Alumni Report', $data, [
            'Name', 'Graduation Year', 'Current Position', 'Company', 'Email'
        ], function($row) {
            return [
                $row['first_name'] . ' ' . $row['last_name'],
                $row['graduation_year'],
                $row['current_position'] ?? 'N/A',
                $row['current_company'] ?? 'N/A',
                $row['email'] ?? 'N/A'
            ];
        }, $payload['school_id']);
    }

    public function exportAlumniCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('alumni.view');
        $data = $this->getAlumniData($payload, $params);
        
        return $this->generateCSV('alumni', $data, [
            'first_name', 'last_name', 'graduation_year', 'current_position', 'current_company', 'email', 'phone'
        ]);
    }

    private function getAlumniData($payload, $params) {
        $stmt = $this->db->prepare("
            SELECT a.*, u.email, u.phone
            FROM alumni a
            LEFT JOIN users u ON a.user_id = u.id
            WHERE a.school_id = ?
            ORDER BY a.graduation_year DESC, a.last_name
        ");
        $stmt->execute([$payload['school_id']]);
        return $stmt->fetchAll();
    }

    // ===================== LIBRARY =====================
    public function exportLibraryPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('library.view');
        $data = $this->getLibraryData($payload, $params);
        
        return $this->generatePDF('Library Books', $data, [
            'ISBN', 'Title', 'Author', 'Category', 'Copies', 'Available'
        ], function($row) {
            return [
                $row['isbn'] ?? 'N/A',
                $row['title'],
                $row['author'],
                $row['category'] ?? 'N/A',
                $row['total_copies'] ?? 1,
                $row['available_copies'] ?? 0
            ];
        }, $payload['school_id']);
    }

    public function exportLibraryCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('library.view');
        $data = $this->getLibraryData($payload, $params);
        
        return $this->generateCSV('library_books', $data, [
            'isbn', 'title', 'author', 'publisher', 'category', 'total_copies', 'available_copies', 'location'
        ]);
    }

    private function getLibraryData($payload, $params) {
        $stmt = $this->db->prepare("
            SELECT b.*
            FROM library_books b
            WHERE b.school_id = ?
            ORDER BY b.title
        ");
        $stmt->execute([$payload['school_id']]);
        return $stmt->fetchAll();
    }

    // ===================== TRANSPORT =====================
    public function exportTransportPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('transport.view');
        $data = $this->getTransportData($payload, $params);
        
        return $this->generatePDF('Transport Routes', $data, [
            'Route Name', 'Vehicle', 'Driver', 'Stops', 'Students', 'Status'
        ], function($row) {
            return [
                $row['route_name'],
                $row['vehicle_number'] ?? 'N/A',
                $row['driver_name'] ?? 'N/A',
                $row['stops_count'] ?? 0,
                $row['students_count'] ?? 0,
                ucfirst($row['status'] ?? 'active')
            ];
        }, $payload['school_id']);
    }

    public function exportTransportCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('transport.view');
        $data = $this->getTransportData($payload, $params);
        
        return $this->generateCSV('transport', $data, [
            'route_name', 'vehicle_number', 'driver_name', 'stops_count', 'students_count', 'status'
        ]);
    }

    private function getTransportData($payload, $params) {
        $stmt = $this->db->prepare("
            SELECT r.*, v.vehicle_number,
                   CONCAT(d.first_name, ' ', d.last_name) as driver_name,
                   (SELECT COUNT(*) FROM transport_stops ts WHERE ts.route_id = r.id) as stops_count,
                   (SELECT COUNT(*) FROM student_transport st WHERE st.route_id = r.id) as students_count
            FROM transport_routes r
            LEFT JOIN transport_vehicles v ON r.vehicle_id = v.id
            LEFT JOIN staff d ON r.driver_id = d.id
            WHERE r.school_id = ?
            ORDER BY r.route_name
        ");
        $stmt->execute([$payload['school_id']]);
        return $stmt->fetchAll();
    }

    // ===================== ASSIGNMENTS =====================
    public function exportAssignmentsPdf($params = []) {
        $payload = RBACMiddleware::requirePermission('assignments.view');
        $data = $this->getAssignmentsData($payload, $params);
        
        return $this->generatePDF('Assignments Report', $data, [
            'Title', 'Subject', 'Class', 'Due Date', 'Submissions', 'Status'
        ], function($row) {
            return [
                $row['title'],
                $row['subject_name'] ?? 'N/A',
                $row['class_name'] ?? 'N/A',
                date('Y-m-d', strtotime($row['due_date'])),
                $row['submissions_count'] ?? 0,
                ucfirst($row['status'] ?? 'active')
            ];
        }, $payload['school_id']);
    }

    public function exportAssignmentsCsv($params = []) {
        $payload = RBACMiddleware::requirePermission('assignments.view');
        $data = $this->getAssignmentsData($payload, $params);
        
        return $this->generateCSV('assignments', $data, [
            'title', 'subject_name', 'class_name', 'due_date', 'total_marks', 'submissions_count', 'status'
        ]);
    }

    private function getAssignmentsData($payload, $params) {
        $stmt = $this->db->prepare("
            SELECT a.*, s.name as subject_name, c.name as class_name,
                   (SELECT COUNT(*) FROM assignment_submissions sub WHERE sub.assignment_id = a.id) as submissions_count
            FROM assignments a
            LEFT JOIN subjects s ON a.subject_id = s.id
            LEFT JOIN classes c ON a.class_id = c.id
            WHERE a.school_id = ?
            ORDER BY a.due_date DESC
        ");
        $stmt->execute([$payload['school_id']]);
        return $stmt->fetchAll();
    }

    // ===================== HELPER METHODS =====================

    private function generatePDF($title, $data, $headers, $rowMapper, $schoolId) {
        // Get school info
        $stmt = $this->db->prepare("SELECT name, logo, address, phone, email FROM schools WHERE id = ?");
        $stmt->execute([$schoolId]);
        $school = $stmt->fetch() ?: ['name' => 'School', 'address' => '', 'phone' => '', 'email' => ''];

        // Create PDF object using TCPDF
        require_once __DIR__ . '/../vendor/tecnickcom/tcpdf/tcpdf.php';
        
        $pdf = new ExportPDFClass($title, $school);
        $pdf->AddPage();
        $pdf->SetFont('helvetica', '', 10);
        
        // Add metadata
        $pdf->SetAutoPageBreak(TRUE, 15);
        $pdf->SetFont('helvetica', '', 9);
        $pdf->Cell(0, 5, 'Generated: ' . date('F j, Y H:i'), 0, false, 'L', false, '', 0, false, 'T', 'M');
        $pdf->Ln(5);
        $pdf->Cell(0, 5, 'Total Records: ' . count($data), 0, false, 'L', false, '', 0, false, 'T', 'M');
        $pdf->Ln(10);
        
        // Use the printable width across all columns.
        $margins = $pdf->getMargins();
        $columnWidth = ($pdf->getPageWidth() - $margins['left'] - $margins['right']) / count($headers);
        $pdf->SetFont('helvetica', 'B', 9);
        $pdf->SetFillColor(22, 163, 74); // Green header
        $pdf->SetTextColor(255, 255, 255);
        
        foreach ($headers as $header) {
            $pdf->Cell($columnWidth, 7, $header, 1, 0, 'C', true, '', 1);
        }
        $pdf->Ln();
        
        $pdf->SetFont('helvetica', '', 8);
        $pdf->SetTextColor(0, 0, 0);
        $count = 0;
        
        foreach ($data as $row) {
            $cells = $rowMapper($row);
            $count++;
            
            if ($count % 2 == 0) {
                $pdf->SetFillColor(245, 245, 245);
            } else {
                $pdf->SetFillColor(255, 255, 255);
            }
            
            foreach ($cells as $cell) {
                $pdf->Cell($columnWidth, 6, mb_substr((string)$cell, 0, 100), 1, 0, 'L', true, '', 1);
            }
            $pdf->Ln();
            
            // Check if we need a new page
            if ($pdf->GetY() > 250) {
                $pdf->AddPage();
                $pdf->SetFont('helvetica', 'B', 9);
                $pdf->SetFillColor(22, 163, 74);
                $pdf->SetTextColor(255, 255, 255);
                foreach ($headers as $header) {
                    $pdf->Cell($columnWidth, 7, $header, 1, 0, 'C', true, '', 1);
                }
                $pdf->Ln();
                $pdf->SetFont('helvetica', '', 8);
                $pdf->SetTextColor(0, 0, 0);
            }
        }
        
        // Output PDF
        $filename = str_replace(' ', '_', $title) . '_' . date('Y-m-d_His') . '.pdf';
        $bytes = $pdf->Output('', 'S');
        while (ob_get_level() > 0) ob_end_clean();
        header('Content-Type: application/pdf');
        header('Content-Disposition: attachment; filename="'.rawurlencode($filename).'"');
        header('Content-Length: '.strlen($bytes));
        header('Cache-Control: no-store');
        header('X-Content-Type-Options: nosniff');
        echo $bytes;
        exit;
    }

    private function buildPdfHtml($title, $data, $headers, $rowMapper, $school) {
        $date = date('F j, Y');
        $tableRows = '';
        
        foreach ($data as $row) {
            $cells = $rowMapper($row);
            $tableRows .= '<tr>';
            foreach ($cells as $cell) {
                $tableRows .= '<td>' . htmlspecialchars($cell ?? '') . '</td>';
            }
            $tableRows .= '</tr>';
        }

        $headerCells = '';
        foreach ($headers as $header) {
            $headerCells .= '<th>' . htmlspecialchars($header) . '</th>';
        }

        return <<<HTML
<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>{$title}</title>
    <style>
        body { font-family: Arial, sans-serif; margin: 20px; color: #333; }
        .header { text-align: center; margin-bottom: 30px; border-bottom: 2px solid #16a34a; padding-bottom: 20px; }
        .header h1 { color: #16a34a; margin: 0; font-size: 24px; }
        .header .school-name { font-size: 20px; font-weight: bold; margin-bottom: 5px; }
        .header .school-info { font-size: 12px; color: #666; }
        .report-title { font-size: 18px; margin: 20px 0; text-align: center; }
        table { width: 100%; border-collapse: collapse; margin-top: 20px; }
        th, td { border: 1px solid #ddd; padding: 10px; text-align: left; font-size: 12px; }
        th { background-color: #16a34a; color: white; font-weight: bold; }
        tr:nth-child(even) { background-color: #f9f9f9; }
        tr:hover { background-color: #f5f5f5; }
        .footer { margin-top: 30px; text-align: center; font-size: 11px; color: #666; border-top: 1px solid #ddd; padding-top: 15px; }
        .meta { display: flex; justify-content: space-between; font-size: 11px; color: #666; margin-bottom: 10px; }
        @media print { 
            body { margin: 0; } 
            .no-print { display: none; }
            th { background-color: #16a34a !important; -webkit-print-color-adjust: exact; }
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="school-name">{$school['name']}</div>
        <div class="school-info">{$school['address']} | {$school['phone']} | {$school['email']}</div>
    </div>
    <div class="report-title"><strong>{$title}</strong></div>
    <div class="meta">
        <span>Generated: {$date}</span>
        <span>Total Records: <strong>%d</strong></span>
    </div>
    <table>
        <thead><tr>{$headerCells}</tr></thead>
        <tbody>{$tableRows}</tbody>
    </table>
    <div class="footer">
        <p>This report was generated by Academixy School Management System</p>
        <p>Page 1 of 1</p>
    </div>
    <script class="no-print">window.onload = function() { window.print(); }</script>
</body>
</html>
HTML;
    }

    private function csvCellValue($value) {
        if (is_array($value)) $value = implode('; ', $value);
        // Preserve real numbers and numeric strings, including signed values.
        // Prefix risky text only in the export; do not modify stored content.
        // Byte matching also covers full-width operators without trusting UTF-8.
        if (is_string($value) && !is_numeric($value) && preg_match('/\A(?:[\x00-\x20=+\-@]|\xEF\xBC[\x8B\x8D\x9D\xA0])/', $value) === 1) {
            return "'" . $value;
        }
        return $value;
    }

    private function generateCSV($module, $data, $columns) {
        $filename = $module . '_export_' . date('Y-m-d_His') . '.csv';
        
        while(ob_get_level()>0)ob_end_clean();
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: attachment; filename="' . $filename . '"');
        header('Cache-Control: no-cache, no-store, must-revalidate');
        
        $output = fopen('php://output', 'w');
        
        // UTF-8 BOM for Excel compatibility
        fprintf($output, chr(0xEF).chr(0xBB).chr(0xBF));
        
        // Headers
        fputcsv($output, array_map(function($col) {
            return ucwords(str_replace('_', ' ', $col));
        }, $columns), ',', '"', '');
        
        // Data rows
        foreach ($data as $row) {
            $csvRow = [];
            foreach ($columns as $col) {
                $csvRow[] = $this->csvCellValue($row[$col] ?? '');
            }
            fputcsv($output, $csvRow, ',', '"', '');
        }
        
        fclose($output);
        exit;
    }

    private function logAudit($userId, $action, $details) {
        // Generate unique identifier (13 characters: alphanumeric)
        $logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
        
        $stmt = $this->db->prepare("
            INSERT INTO audit_logs (log_code, user_id, action, details, ip_address, created_at)
            VALUES (?, ?, ?, ?, ?, NOW())
        ");
        $stmt->execute([$logCode, $userId, $action, $details, $_SERVER['REMOTE_ADDR'] ?? 'unknown']);
    }

    private function success($data, $message = 'Success', $code = 200) {
        http_response_code($code);
        return ['success' => true, 'data' => $data, 'message' => $message];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'data' => null, 'message' => $message];
    }
}
