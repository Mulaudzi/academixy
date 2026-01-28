<?php
/**
 * Admission Controller - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class AdmissionController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    public function index($params = []) {
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $status = isset($params['status']) ? trim($params['status']) : '';
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;

        $where = "WHERE 1=1";
        $bindParams = [];

        if ($schoolId) {
            $where .= " AND school_id = ?";
            $bindParams[] = $schoolId;
        }

        if ($status) {
            $where .= " AND status = ?";
            $bindParams[] = $status;
        }

        $countSql = "SELECT COUNT(*) as total FROM admissions {$where}";
        $countStmt = $this->db->prepare($countSql);
        $countStmt->execute($bindParams);
        $total = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];

        $sql = "SELECT * FROM admissions {$where} ORDER BY created_at DESC LIMIT {$limit} OFFSET {$offset}";
        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $results = $stmt->fetchAll(PDO::FETCH_ASSOC);
        
        $admissions = [];
        foreach ($results as $row) {
            $row['documents'] = json_decode($row['documents'], true);
            $admissions[] = $row;
        }

        return ApiResponse::wrap(['admissions' => $admissions,
            'pagination' => ['total' => $total, 'page' => $page, 'limit' => $limit, 'pages' => ceil($total / $limit)]
        ]);
    }

    public function show($id) {
        $sql = "SELECT a.*, CONCAT(u.first_name, ' ', u.last_name) as decision_by_name
                FROM admissions a
                LEFT JOIN users u ON a.decision_by = u.id
                WHERE a.id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id]);
        $admission = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$admission) {
            return $this->error('Application not found', 404);
        }

        $admission['documents'] = json_decode($admission['documents'], true);
        return ApiResponse::wrap($admission, 'admissions');
    }

    public function store($data) {
        $applicationNumber = 'APP' . date('Y') . str_pad(rand(1, 99999), 5, '0', STR_PAD_LEFT);
        $admissionCode = $this->generateCode();

        $sql = "INSERT INTO admissions (school_id, application_number, first_name, last_name, date_of_birth, gender, grade_applying, academic_year, parent_name, parent_email, parent_phone, address, previous_school, documents, admission_code, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')";
        
        $stmt = $this->db->prepare($sql);
        $documents = json_encode($data['documents'] ?? []);
        $stmt->execute([
            $data['school_id'],
            $applicationNumber,
            $data['first_name'],
            $data['last_name'],
            $data['date_of_birth'] ?? null,
            $data['gender'] ?? null,
            $data['grade_applying'],
            $data['academic_year'] ?? date('Y'),
            $data['parent_name'],
            $data['parent_email'] ?? null,
            $data['parent_phone'],
            $data['address'] ?? null,
            $data['previous_school'] ?? null,
            $documents,
            $admissionCode
        ]);

        $insertId = $this->db->lastInsertId();
        if ($insertId) {
            return $this->show($insertId);
        }

        return $this->error('Failed to submit application', 500);
    }

    public function updateStatus($id, $data) {
        RBACMiddleware::requirePermission('admissions.update');
        $user = AuthMiddleware::authenticate();

        // SECURITY: school_id is MANDATORY
        if (!isset($data['school_id']) || empty($data['school_id'])) {
            return $this->error('school_id is required', 400);
        }
        
        $schoolId = (int)$data['school_id'];
        
        // Verify application belongs to this school
        $stmt = $this->db->prepare("SELECT id FROM admissions WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $schoolId]);
        if (!$stmt->fetch()) {
            return $this->error('Application not found or does not belong to your school', 403);
        }

        $allowedStatuses = ['pending', 'under_review', 'interview_scheduled', 'accepted', 'rejected', 'waitlisted', 'enrolled'];
        if (!in_array($data['status'], $allowedStatuses)) {
            return $this->error('Invalid status', 400);
        }

        $note = date('Y-m-d H:i') . " - Status changed to: " . $data['status'] . ($data['notes'] ? " - " . $data['notes'] : "");
        $sql = "UPDATE admissions SET status = ?, decision_date = CURDATE(), decision_by = ?, notes = CONCAT(IFNULL(notes, ''), '\n', ?), updated_at = NOW() WHERE id = ? AND school_id = ?";
        $stmt = $this->db->prepare($sql);

        if ($stmt->execute([$data['status'], $user['user_id'], $note, $id, $schoolId])) {
            $this->logAudit('admission.status_changed', 'admissions', $id, $user['user_id']);
            return $this->show($id);
        }

        return $this->error('Failed to update status', 500);
    }

    public function destroy($id, $schoolId = null) {
        RBACMiddleware::requirePermission('admissions.delete');
        
        // SECURITY: Verify school_id ownership if provided
        if ($schoolId) {
            $stmt = $this->db->prepare("DELETE FROM admissions WHERE id = ? AND school_id = ?");
            if ($stmt->execute([$id, $schoolId])) {
                return $this->success(null, 'Admission deleted successfully');
            }
        } else {
            $stmt = $this->db->prepare("DELETE FROM admissions WHERE id = ?");
            if ($stmt->execute([$id])) {
                return $this->success(null, 'Admission deleted successfully');
            }
        }

        return $this->error('Failed to delete admission', 500);
    }

    public function scheduleInterview($id, $data) {
        RBACMiddleware::requirePermission('admissions.update');

        // SECURITY: school_id is MANDATORY
        if (!isset($data['school_id']) || empty($data['school_id'])) {
            return $this->error('school_id is required', 400);
        }
        
        $schoolId = (int)$data['school_id'];

        $sql = "UPDATE admissions SET interview_date = ?, status = 'interview_scheduled', updated_at = NOW() WHERE id = ? AND school_id = ?";
        $stmt = $this->db->prepare($sql);

        if ($stmt->execute([$data['interview_date'], $id, $schoolId])) {
            return $this->show($id);
        }

        return $this->error('Failed to schedule interview', 500);
    }

    public function enroll($id, $schoolId = null) {
        RBACMiddleware::requirePermission('admissions.enroll');
        $user = AuthMiddleware::authenticate();

        // SECURITY: Verify school_id ownership if provided
        if ($schoolId) {
            $stmt = $this->db->prepare("SELECT * FROM admissions WHERE id = ? AND status = 'accepted' AND school_id = ?");
            $stmt->execute([$id, $schoolId]);
        } else {
            $stmt = $this->db->prepare("SELECT * FROM admissions WHERE id = ? AND status = 'accepted'");
            $stmt->execute([$id]);
        }
        
        $admission = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$admission) {
            return $this->error('Application not found or not accepted', 404);
        }

        // VALIDATION: Check enrollment prerequisites
        $validation = $this->validateEnrollmentPrerequisites($admission);
        if (!$validation['valid']) {
            return $this->error('Enrollment prerequisite failed: ' . $validation['reason'], 400);
        }

        $this->db->beginTransaction();

        try {
            // Create student with standardized 13-character code
            $studentCode = $this->generateCode();
            
            $sql = "INSERT INTO students (student_code, school_id, first_name, last_name, date_of_birth, gender, grade, address, previous_school, admission_date, status)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), 'active')";
            
            $stmt = $this->db->prepare($sql);
            $stmt->execute([
                $studentCode,
                $admission['school_id'],
                $admission['first_name'],
                $admission['last_name'],
                $admission['date_of_birth'],
                $admission['gender'],
                $admission['grade_applying'],
                $admission['address'],
                $admission['previous_school']
            ]);
            $newStudentId = $this->db->lastInsertId();

            // Update admission status
            $stmt = $this->db->prepare("UPDATE admissions SET status = 'enrolled', updated_at = NOW() WHERE id = ?");
            $stmt->execute([$id]);

            $this->db->commit();
            $this->logAudit('admission.enrolled', 'admissions', $id, $user['user_id']);

            return ApiResponse::wrap(['student_id' => $newStudentId], 'Student enrolled successfully');

        } catch (Exception $e) {
            $this->db->rollBack();
            return $this->error($e->getMessage(), 500);
        }
    }

    public function getStats($schoolId) {
        $sql = "SELECT 
                COUNT(*) as total,
                COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending,
                COUNT(CASE WHEN status = 'under_review' THEN 1 END) as under_review,
                COUNT(CASE WHEN status = 'interview_scheduled' THEN 1 END) as interviews,
                COUNT(CASE WHEN status = 'accepted' THEN 1 END) as accepted,
                COUNT(CASE WHEN status = 'rejected' THEN 1 END) as rejected,
                COUNT(CASE WHEN status = 'enrolled' THEN 1 END) as enrolled
                FROM admissions WHERE school_id = ? AND academic_year = ?";
        
        $stmt = $this->db->prepare($sql);
        $year = date('Y');
        $stmt->execute([$schoolId, $year]);
        $stats = $stmt->fetch(PDO::FETCH_ASSOC);

        return ApiResponse::wrap($stats, 'admissions');
    }

    private function validateEnrollmentPrerequisites($admission) {
        // Check if student already exists (duplicate prevention)
        $stmt = $this->db->prepare("SELECT COUNT(*) as count FROM students WHERE first_name = ? AND last_name = ? AND date_of_birth = ? AND school_id = ?");
        $stmt->execute([$admission['first_name'], $admission['last_name'], $admission['date_of_birth'], $admission['school_id']]);
        if ($stmt->fetch()['count'] > 0) {
            return ['valid' => false, 'reason' => 'Student already enrolled'];
        }

        // Check grade availability and capacity
        $stmt = $this->db->prepare("
            SELECT COUNT(*) as enrolled_count, 
                   (SELECT capacity FROM grades WHERE name = ? AND school_id = ? LIMIT 1) as capacity
            FROM students 
            WHERE grade = ? AND school_id = ?
        ");
        $stmt->execute([$admission['grade_applying'], $admission['school_id'], $admission['grade_applying'], $admission['school_id']]);
        $gradeInfo = $stmt->fetch();

        if ($gradeInfo['capacity'] && $gradeInfo['enrolled_count'] >= $gradeInfo['capacity']) {
            return ['valid' => false, 'reason' => 'Grade capacity reached'];
        }

        // Check age appropriateness for grade
        $dateOfBirth = new DateTime($admission['date_of_birth']);
        $today = new DateTime();
        $age = $today->diff($dateOfBirth)->y;

        $gradeAges = ['K' => 5, 'Grade 1' => 6, 'Grade 2' => 7, 'Grade 3' => 8, 'Grade 4' => 9, 'Grade 5' => 10, 'Grade 6' => 11, 'Grade 7' => 12];
        $expectedAge = $gradeAges[$admission['grade_applying']] ?? null;

        if ($expectedAge && abs($age - $expectedAge) > 2) {
            return ['valid' => false, 'reason' => 'Student age does not match grade requirements'];
        }

        // If all checks pass
        return ['valid' => true];
    }

    private function logAudit($action, $entityType, $entityId, $userId) {
        // Generate unique identifier (13 characters: alphanumeric)
        $logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
        
        $stmt = $this->db->prepare("INSERT INTO audit_logs (log_code, user_id, action, entity_type, entity_id, ip_address) VALUES (?, ?, ?, ?, ?, ?)");
        $ip = $_SERVER['REMOTE_ADDR'] ?? null;
        $stmt->execute([$logCode, $userId, $action, $entityType, $entityId, $ip]);
    }

    private function generateCode() {
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
    }

    private function success($data, $message = 'Success') {
        http_response_code(200);
        return ['success' => true, 'message' => $message, 'data' => $data];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'message' => $message, 'data' => null];
    }
}
