<?php
/**
 * Admission Controller
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';

class AdmissionController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
        $this->rbac = new RBACMiddleware();
    }

    public function index($params = []) {
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $status = isset($params['status']) ? trim($params['status']) : '';
        $schoolId = isset($params['school_id']) ? (int)$params['school_id'] : null;

        $where = "WHERE 1=1";
        $bindParams = [];
        $types = "";

        if ($schoolId) {
            $where .= " AND school_id = ?";
            $bindParams[] = $schoolId;
            $types .= "i";
        }

        if ($status) {
            $where .= " AND status = ?";
            $bindParams[] = $status;
            $types .= "s";
        }

        $countSql = "SELECT COUNT(*) as total FROM admissions {$where}";
        $countStmt = $this->db->prepare($countSql);
        if (!empty($bindParams)) {
            $countStmt->bind_param($types, ...$bindParams);
        }
        $countStmt->execute();
        $total = $countStmt->get_result()->fetch_assoc()['total'];

        $sql = "SELECT * FROM admissions {$where} ORDER BY created_at DESC LIMIT ? OFFSET ?";
        $bindParams[] = $limit;
        $bindParams[] = $offset;
        $types .= "ii";

        $stmt = $this->db->prepare($sql);
        $stmt->bind_param($types, ...$bindParams);
        $stmt->execute();
        $result = $stmt->get_result();
        
        $admissions = [];
        while ($row = $result->fetch_assoc()) {
            $row['documents'] = json_decode($row['documents'], true);
            $admissions[] = $row;
        }

        return $this->success([
            'admissions' => $admissions,
            'pagination' => ['total' => $total, 'page' => $page, 'limit' => $limit, 'pages' => ceil($total / $limit)]
        ]);
    }

    public function show($id) {
        $sql = "SELECT a.*, CONCAT(u.first_name, ' ', u.last_name) as decision_by_name
                FROM admissions a
                LEFT JOIN users u ON a.decision_by = u.id
                WHERE a.id = ?";
        
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $admission = $stmt->get_result()->fetch_assoc();

        if (!$admission) {
            return $this->error('Application not found', 404);
        }

        $admission['documents'] = json_decode($admission['documents'], true);
        return $this->success($admission);
    }

    public function store($data) {
        $applicationNumber = 'APP' . date('Y') . str_pad(rand(1, 99999), 5, '0', STR_PAD_LEFT);

        $sql = "INSERT INTO admissions (school_id, application_number, first_name, last_name, date_of_birth, gender, grade_applying, academic_year, parent_name, parent_email, parent_phone, address, previous_school, documents, status)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')";
        
        $stmt = $this->db->prepare($sql);
        $documents = json_encode($data['documents'] ?? []);
        $stmt->bind_param("issssssissssss",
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
            $documents
        );

        if ($stmt->execute()) {
            return $this->show($this->db->insert_id);
        }

        return $this->error('Failed to submit application', 500);
    }

    public function updateStatus($id, $data) {
        $this->rbac->requirePermission('admissions.update');
        $user = $this->auth->authenticate();

        $allowedStatuses = ['pending', 'under_review', 'interview_scheduled', 'accepted', 'rejected', 'waitlisted', 'enrolled'];
        if (!in_array($data['status'], $allowedStatuses)) {
            return $this->error('Invalid status', 400);
        }

        $sql = "UPDATE admissions SET status = ?, decision_date = CURDATE(), decision_by = ?, notes = CONCAT(IFNULL(notes, ''), '\n', ?), updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $note = date('Y-m-d H:i') . " - Status changed to: " . $data['status'] . ($data['notes'] ? " - " . $data['notes'] : "");
        $stmt->bind_param("sisi", $data['status'], $user['user_id'], $note, $id);

        if ($stmt->execute()) {
            $this->logAudit('admission.status_changed', 'admissions', $id, $user['user_id']);
            return $this->show($id);
        }

        return $this->error('Failed to update status', 500);
    }

    public function scheduleInterview($id, $data) {
        $this->rbac->requirePermission('admissions.update');

        $sql = "UPDATE admissions SET interview_date = ?, status = 'interview_scheduled', updated_at = NOW() WHERE id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->bind_param("si", $data['interview_date'], $id);

        if ($stmt->execute()) {
            return $this->show($id);
        }

        return $this->error('Failed to schedule interview', 500);
    }

    public function enroll($id) {
        $this->rbac->requirePermission('admissions.enroll');
        $user = $this->auth->authenticate();

        $stmt = $this->db->prepare("SELECT * FROM admissions WHERE id = ? AND status = 'accepted'");
        $stmt->bind_param("i", $id);
        $stmt->execute();
        $admission = $stmt->get_result()->fetch_assoc();

        if (!$admission) {
            return $this->error('Application not found or not accepted', 404);
        }

        $this->db->begin_transaction();

        try {
            // Create student
            $studentId = 'STU' . date('Y') . str_pad(rand(1, 99999), 5, '0', STR_PAD_LEFT);
            
            $sql = "INSERT INTO students (student_id, school_id, first_name, last_name, date_of_birth, gender, grade, address, previous_school, admission_date, status)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), 'active')";
            
            $stmt = $this->db->prepare($sql);
            $stmt->bind_param("sissssss",
                $studentId,
                $admission['school_id'],
                $admission['first_name'],
                $admission['last_name'],
                $admission['date_of_birth'],
                $admission['gender'],
                $admission['grade_applying'],
                $admission['address'],
                $admission['previous_school']
            );
            $stmt->execute();
            $newStudentId = $this->db->insert_id;

            // Update admission status
            $stmt = $this->db->prepare("UPDATE admissions SET status = 'enrolled', updated_at = NOW() WHERE id = ?");
            $stmt->bind_param("i", $id);
            $stmt->execute();

            $this->db->commit();
            $this->logAudit('admission.enrolled', 'admissions', $id, $user['user_id']);

            return $this->success(['student_id' => $newStudentId], 'Student enrolled successfully');

        } catch (Exception $e) {
            $this->db->rollback();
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
        $stmt->bind_param("ii", $schoolId, $year);
        $stmt->execute();
        $stats = $stmt->get_result()->fetch_assoc();

        return $this->success($stats);
    }

    private function logAudit($action, $entityType, $entityId, $userId) {
        $stmt = $this->db->prepare("INSERT INTO audit_logs (user_id, action, entity_type, entity_id, ip_address) VALUES (?, ?, ?, ?, ?)");
        $ip = $_SERVER['REMOTE_ADDR'] ?? null;
        $stmt->bind_param("issis", $userId, $action, $entityType, $entityId, $ip);
        $stmt->execute();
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
