<?php

/**
 * IdentifierService.php
 * 
 * Handles conversion between frontend identifiers (user_code, school_code, etc.)
 * and backend IDs (auto-increment integers).
 * 
 * This service ensures:
 * - Frontend never sees internal IDs
 * - All lookups use the unique [entity]_code columns
 * - Backend relationships remain unchanged
 * - Security through identifier obfuscation
 */

require_once __DIR__ . '/../config/db.php';

class IdentifierService {
    private $db;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
    }

    /**
     * Get ID from user code
     */
    public function getUserIdByCode($userCode) {
        $stmt = $this->db->prepare("SELECT id FROM users WHERE user_code = ?");
        $stmt->execute([$userCode]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? intval($result['id']) : null;
    }

    /**
     * Get user code from ID
     */
    public function getUserCodeById($userId) {
        $stmt = $this->db->prepare("SELECT user_code FROM users WHERE id = ?");
        $stmt->execute([$userId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? $result['user_code'] : null;
    }

    /**
     * Get ID from school code
     */
    public function getSchoolIdByCode($schoolCode) {
        $stmt = $this->db->prepare("SELECT id FROM schools WHERE school_code = ?");
        $stmt->execute([$schoolCode]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? intval($result['id']) : null;
    }

    /**
     * Get school code from ID
     */
    public function getSchoolCodeById($schoolId) {
        $stmt = $this->db->prepare("SELECT school_code FROM schools WHERE id = ?");
        $stmt->execute([$schoolId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? $result['school_code'] : null;
    }

    /**
     * Get ID from staff code
     */
    public function getStaffIdByCode($staffCode) {
        $stmt = $this->db->prepare("SELECT id FROM staff WHERE staff_code = ?");
        $stmt->execute([$staffCode]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? intval($result['id']) : null;
    }

    /**
     * Get staff code from ID
     */
    public function getStaffCodeById($staffId) {
        $stmt = $this->db->prepare("SELECT staff_code FROM staff WHERE id = ?");
        $stmt->execute([$staffId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? $result['staff_code'] : null;
    }

    /**
     * Get ID from teacher code
     */
    public function getTeacherIdByCode($teacherCode) {
        $stmt = $this->db->prepare("SELECT id FROM teachers WHERE teacher_code = ?");
        $stmt->execute([$teacherCode]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? intval($result['id']) : null;
    }

    /**
     * Get teacher code from ID
     */
    public function getTeacherCodeById($teacherId) {
        $stmt = $this->db->prepare("SELECT teacher_code FROM teachers WHERE id = ?");
        $stmt->execute([$teacherId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? $result['teacher_code'] : null;
    }

    /**
     * Get ID from student code
     */
    public function getStudentIdByCode($studentCode) {
        $stmt = $this->db->prepare("SELECT id FROM students WHERE student_code = ?");
        $stmt->execute([$studentCode]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? intval($result['id']) : null;
    }

    /**
     * Get student code from ID
     */
    public function getStudentCodeById($studentId) {
        $stmt = $this->db->prepare("SELECT student_code FROM students WHERE id = ?");
        $stmt->execute([$studentId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? $result['student_code'] : null;
    }

    /**
     * Get ID from class code
     */
    public function getClassIdByCode($classCode) {
        $stmt = $this->db->prepare("SELECT id FROM classes WHERE class_code = ?");
        $stmt->execute([$classCode]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? intval($result['id']) : null;
    }

    /**
     * Get class code from ID
     */
    public function getClassCodeById($classId) {
        $stmt = $this->db->prepare("SELECT class_code FROM classes WHERE id = ?");
        $stmt->execute([$classId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? $result['class_code'] : null;
    }

    /**
     * Get ID from subject code
     */
    public function getSubjectIdByCode($subjectCode) {
        $stmt = $this->db->prepare("SELECT id FROM subjects WHERE subject_code = ?");
        $stmt->execute([$subjectCode]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? intval($result['id']) : null;
    }

    /**
     * Get subject code from ID
     */
    public function getSubjectCodeById($subjectId) {
        $stmt = $this->db->prepare("SELECT subject_code FROM subjects WHERE id = ?");
        $stmt->execute([$subjectId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? $result['subject_code'] : null;
    }

    /**
     * Get ID from parent code
     */
    public function getParentIdByCode($parentCode) {
        $stmt = $this->db->prepare("SELECT id FROM parents WHERE parent_code = ?");
        $stmt->execute([$parentCode]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? intval($result['id']) : null;
    }

    /**
     * Get parent code from ID
     */
    public function getParentCodeById($parentId) {
        $stmt = $this->db->prepare("SELECT parent_code FROM parents WHERE id = ?");
        $stmt->execute([$parentId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? $result['parent_code'] : null;
    }

    /**
     * Get ID from assignment code
     */
    public function getAssignmentIdByCode($assignmentCode) {
        $stmt = $this->db->prepare("SELECT id FROM assignments WHERE assignment_code = ?");
        $stmt->execute([$assignmentCode]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? intval($result['id']) : null;
    }

    /**
     * Get assignment code from ID
     */
    public function getAssignmentCodeById($assignmentId) {
        $stmt = $this->db->prepare("SELECT assignment_code FROM assignments WHERE id = ?");
        $stmt->execute([$assignmentId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? $result['assignment_code'] : null;
    }

    /**
     * Get ID from invoice code
     */
    public function getInvoiceIdByCode($invoiceCode) {
        $stmt = $this->db->prepare("SELECT id FROM invoices WHERE invoice_code = ?");
        $stmt->execute([$invoiceCode]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? intval($result['id']) : null;
    }

    /**
     * Get invoice code from ID
     */
    public function getInvoiceCodeById($invoiceId) {
        $stmt = $this->db->prepare("SELECT invoice_code FROM invoices WHERE id = ?");
        $stmt->execute([$invoiceId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? $result['invoice_code'] : null;
    }

    /**
     * Get ID from payment code
     */
    public function getPaymentIdByCode($paymentCode) {
        $stmt = $this->db->prepare("SELECT id FROM payments WHERE payment_code = ?");
        $stmt->execute([$paymentCode]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? intval($result['id']) : null;
    }

    /**
     * Get payment code from ID
     */
    public function getPaymentCodeById($paymentId) {
        $stmt = $this->db->prepare("SELECT payment_code FROM payments WHERE id = ?");
        $stmt->execute([$paymentId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? $result['payment_code'] : null;
    }

    /**
     * Get ID from event code
     */
    public function getEventIdByCode($eventCode) {
        $stmt = $this->db->prepare("SELECT id FROM events WHERE event_code = ?");
        $stmt->execute([$eventCode]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? intval($result['id']) : null;
    }

    /**
     * Get event code from ID
     */
    public function getEventCodeById($eventId) {
        $stmt = $this->db->prepare("SELECT event_code FROM events WHERE id = ?");
        $stmt->execute([$eventId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? $result['event_code'] : null;
    }

    /**
     * Get ID from audit log code
     */
    public function getLogIdByCode($logCode) {
        $stmt = $this->db->prepare("SELECT id FROM audit_logs WHERE log_code = ?");
        $stmt->execute([$logCode]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? intval($result['id']) : null;
    }

    /**
     * Get log code from ID
     */
    public function getLogCodeById($logId) {
        $stmt = $this->db->prepare("SELECT log_code FROM audit_logs WHERE id = ?");
        $stmt->execute([$logId]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? $result['log_code'] : null;
    }

    /**
     * Generic method to get ID by code for any table
     * @param string $table Table name
     * @param string $code The code value to lookup
     * @return int|null
     */
    public function getIdByCode($table, $code) {
        $allowed = ['users', 'schools', 'staff', 'teachers', 'students', 'classes', 'subjects', 
                   'parents', 'assignments', 'invoices', 'payments', 'events', 'audit_logs',
                   'roles', 'admissions', 'fee_structures', 'rooms', 'transport_routes', 
                   'transport_vehicles', 'timetables', 'payroll', 'payroll_periods', 'tasks',
                   'alumni', 'bulk_messages', 'refresh_tokens', 'user_roles', 'user_school_access', 'grades', 'exams'];

        if (!in_array($table, $allowed)) {
            return null;
        }

        // Convert table name to singular: admissions->admission, invoices->invoice, etc.
        $codeColumn = ['staff'=>'staff_code','classes'=>'class_code','transport_routes'=>'route_code','transport_vehicles'=>'vehicle_code','health_records'=>'health_code','discipline_records'=>'discipline_code','library_books'=>'book_code'][$table] ?? rtrim($table, 's') . '_code';
        
        $stmt = $this->db->prepare("SELECT id FROM `{$table}` WHERE `{$codeColumn}` = ? LIMIT 1");
        $stmt->execute([$code]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? intval($result['id']) : null;
    }

    /**
     * Generic method to get code by ID for any table
     * @param string $table Table name
     * @param int $id The ID to lookup
     * @return string|null
     */
    public function getCodeById($table, $id) {
        $allowed = ['users', 'schools', 'staff', 'teachers', 'students', 'classes', 'subjects',
                   'parents', 'assignments', 'invoices', 'payments', 'events', 'audit_logs',
                   'roles', 'admissions', 'fee_structures', 'rooms', 'transport_routes',
                   'transport_vehicles', 'timetables', 'payroll', 'payroll_periods', 'tasks',
                   'alumni', 'bulk_messages', 'refresh_tokens', 'user_roles', 'user_school_access'];

        if (!in_array($table, $allowed)) {
            return null;
        }

        // Mapping for code column names (handle irregular plurals)
        $codeColumnMapping = [
            'users' => 'user_code',
            'schools' => 'school_code',
            'students' => 'student_code',
            'teachers' => 'teacher_code',
            'parents' => 'parent_code',
            'staff' => 'staff_code',
            'classes' => 'class_code',
            'subjects' => 'subject_code',
            'invoices' => 'invoice_code',
            'payments' => 'payment_code',
            'events' => 'event_code',
            'assignments' => 'assignment_code',
            'roles' => 'role_code',
            'exams' => 'exam_code',
            'grades' => 'grade_code',
            'announcements' => 'announcement_code',
            'attendance' => 'attendance_code',
            'disciplines' => 'discipline_code',
            'timetables' => 'timetable_code',
            'transports' => 'transport_code', 'transport_routes'=>'route_code', 'transport_vehicles'=>'vehicle_code',
            'admissions' => 'admission_code',
            'communications' => 'communication_code',
            'chat_messages' => 'message_code',
        ];

        // Get code column name from mapping, or generate from table name
        if (isset($codeColumnMapping[$table])) {
            $codeColumn = $codeColumnMapping[$table];
        } else {
            // Convert table name to singular: admissions->admission, invoices->invoice, etc.
            $codeColumn = ['staff'=>'staff_code','classes'=>'class_code','transport_routes'=>'route_code','transport_vehicles'=>'vehicle_code','health_records'=>'health_code','discipline_records'=>'discipline_code','library_books'=>'book_code'][$table] ?? rtrim($table, 's') . '_code';
        }

        $stmt = $this->db->prepare("SELECT `{$codeColumn}` FROM `{$table}` WHERE id = ? LIMIT 1");
        $stmt->execute([$id]);
        $result = $stmt->fetch(PDO::FETCH_ASSOC);
        return $result ? $result[$codeColumn] : null;
    }

    /**
     * Add codes to array of records
     * Converts all IDs to their corresponding codes
     */
    public function addCodesToRecords($table, &$records) {
        if (!is_array($records)) {
            return $records;
        }

        // Convert table name to singular: admissions->admission, invoices->invoice, etc.
        $codeColumn = ['staff'=>'staff_code','classes'=>'class_code','transport_routes'=>'route_code','transport_vehicles'=>'vehicle_code','health_records'=>'health_code','discipline_records'=>'discipline_code','library_books'=>'book_code'][$table] ?? rtrim($table, 's') . '_code';

        foreach ($records as &$record) {
            if (is_array($record) && isset($record['id'])) {
                $code = $this->getCodeById($table, $record['id']);
                if ($code) {
                    $record[$codeColumn] = $code;
                }
            }
        }

        return $records;
    }
}
