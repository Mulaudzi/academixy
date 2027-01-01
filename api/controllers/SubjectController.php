<?php
/**
 * Subject Controller
 * Handles academic subjects management - PDO version
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';
require_once __DIR__ . '/../services/CampusReadScope.php';

class SubjectController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('subjects.view');
        
        $search = isset($params['search']) ? trim($params['search']) : '';

        // MANDATORY: Use school_id from authenticated payload
        $where = "WHERE s.school_id = ?";
        $bindParams = [$payload['school_id']];

        if ($search) {
            $where .= " AND (s.name LIKE ? OR s.code LIKE ?)";
            $searchTerm = "%{$search}%";
            $bindParams[] = $searchTerm;
            $bindParams[] = $searchTerm;
        }

        [$scope, $scopeBindings] = $this->readScope($payload);
        $where .= $scope;
        array_push($bindParams, ...$scopeBindings);
        $sql = "SELECT s.* FROM subjects s {$where} ORDER BY s.name";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $subjects = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::wrap($subjects, 'subjects');
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('subjects.view');
        
        $sql = "SELECT s.*, sch.name as school_name
                FROM subjects s
                LEFT JOIN schools sch ON s.school_id = sch.id
                WHERE s.id = ? AND s.school_id = ?";
        
        [$scope, $scopeBindings] = $this->readScope($payload);
        $stmt = $this->db->prepare($sql.$scope);
        $stmt->execute([$id, $payload['school_id'], ...$scopeBindings]);
        $subject = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$subject) {
            return $this->error('Access denied',403);
        }

        if (CampusReadScope::isFamily($payload)) {
            return ApiResponse::wrap($subject, 'subjects');
        }

        // Get teachers for this subject.
        $sql = "SELECT t.id, t.first_name, t.last_name
                FROM teachers t
                INNER JOIN teacher_subjects ts ON t.id = ts.teacher_id
                WHERE ts.subject_id = ? AND t.school_id = ?";
        $stmt = $this->db->prepare($sql);
        $stmt->execute([$id, $payload['school_id']]);
        $subject['teachers'] = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::wrap($subject, 'subjects');
    }

    private function readScope(array $actor): array {
        if (!CampusReadScope::isFamily($actor)) return ['', []];

        [$scope, $bindings] = CampusReadScope::learner($actor, "(
            EXISTS (SELECT 1 FROM academic_course_subjects module
                WHERE module.class_id=scope_student.class_id AND module.subject_id=s.id)
            OR EXISTS (SELECT 1 FROM teacher_classes teaching JOIN teachers educator ON educator.id=teaching.teacher_id
                WHERE teaching.class_id=scope_student.class_id AND teaching.subject_id=s.id
                AND educator.school_id=scope_student.school_id AND educator.status='active')
            OR EXISTS (SELECT 1 FROM timetables lesson WHERE lesson.class_id=scope_student.class_id
                AND lesson.subject_id=s.id AND lesson.school_id=scope_student.school_id)
            OR EXISTS (SELECT 1 FROM assignments task WHERE task.class_id=scope_student.class_id
                AND task.subject_id=s.id AND task.school_id=scope_student.school_id AND task.status<>'draft')
            OR EXISTS (SELECT 1 FROM exams exam WHERE exam.class_id=scope_student.class_id
                AND exam.subject_id=s.id AND exam.school_id=scope_student.school_id)
        )");
        return [" AND $scope", $bindings];
    }

    public function store($data) {
        $payload = RBACMiddleware::requirePermission('subjects.create');
        
        $required = ['name'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        $this->db->beginTransaction();
        try {
            $sql = "INSERT INTO subjects (school_id, name, code, subject_code, description, credits, is_elective, status)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)";
            $subjectCode=$this->generateCode();
            $stmt = $this->db->prepare($sql);
            $stmt->execute([
                $payload['school_id'], $data['name'], $data['code'] ?? null, $subjectCode,
                $data['description'] ?? null, $data['credits'] ?? 1,
                (int)($data['is_elective'] ?? false), $data['status'] ?? 'active'
            ]);
            $insertId=(int)$this->db->lastInsertId();
            (new DomainEventService($this->db))->append(
                (int)$payload['school_id'],(int)$payload['user_id'],'subject',(string)$insertId,'subject.created',
                ['subject_id'=>$insertId,'subject_code'=>$subjectCode,'source'=>'manual'],"subject:$insertId:created"
            );
            $this->db->commit();
            return $this->show($insertId);
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    public function update($id, $data) {
        $payload = RBACMiddleware::requirePermission('subjects.update');
        
        $stmt = $this->db->prepare("SELECT id FROM subjects WHERE id = ? AND school_id = ?");
        $stmt->execute([$id, $payload['school_id']]);
        if (!$stmt->fetch()) {
            return $this->error('Access denied',403);
        }

        $fields = [];
        $values = [];

        $allowedFields = ['name', 'code', 'description', 'credits', 'is_elective', 'status'];

        foreach ($allowedFields as $field) {
            if (isset($data[$field])) {
                $fields[] = "{$field} = ?";
                $values[] = $data[$field];
            }
        }

        if (empty($fields)) {
            return $this->error('No valid fields to update', 400);
        }

        $this->db->beginTransaction();
        try {
            $values[]=$id;$values[]=$payload['school_id'];
            $sql = "UPDATE subjects SET " . implode(", ", $fields) . ", updated_at = NOW() WHERE id = ? AND school_id = ?";
            $stmt=$this->db->prepare($sql);$stmt->execute($values);
            (new DomainEventService($this->db))->append(
                (int)$payload['school_id'],(int)$payload['user_id'],'subject',(string)$id,'subject.updated',
                ['subject_id'=>(int)$id,'changed_fields'=>array_values(array_keys(array_intersect_key($data,array_flip($allowedFields))))],
                'subject:'.$id.':updated:'.bin2hex(random_bytes(8))
            );
            $this->db->commit();
            return $this->show($id);
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            throw $e;
        }
    }

    public function destroy($id) {
        $payload=RBACMiddleware::requirePermission('subjects.delete');
        $stmt=$this->db->prepare('SELECT id FROM subjects WHERE id=? AND school_id=?');$stmt->execute([$id,$payload['school_id']]);
        if(!$stmt->fetchColumn())return $this->error('Access denied',403);
        $this->db->beginTransaction();
        try {
            $this->db->prepare("UPDATE subjects SET status='inactive',updated_at=NOW() WHERE id=? AND school_id=?")->execute([$id,$payload['school_id']]);
            (new DomainEventService($this->db))->append(
                (int)$payload['school_id'],(int)$payload['user_id'],'subject',(string)$id,'subject.archived',
                ['subject_id'=>(int)$id],"subject:$id:archived"
            );
            $this->db->commit();
            return $this->success(null,'Subject archived successfully');
        } catch (Throwable $e) {
            if($this->db->inTransaction())$this->db->rollBack();
            throw $e;
        }
    }

    public function assignTeacher($subjectId, $teacherId) {
        $payload=RBACMiddleware::requirePermission('subjects.update');
        if(!$this->sameSchoolPair($subjectId,$teacherId,(int)$payload['school_id']))return $this->error('Subject or teacher not found',404);
        $this->db->beginTransaction();
        try {
            $stmt=$this->db->prepare('INSERT IGNORE INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)');$stmt->execute([$teacherId,$subjectId]);
            if($stmt->rowCount())(new DomainEventService($this->db))->append(
                (int)$payload['school_id'],(int)$payload['user_id'],'subject',(string)$subjectId,'subject.teacher_assigned',
                ['subject_id'=>(int)$subjectId,'teacher_id'=>(int)$teacherId],"subject:$subjectId:teacher:$teacherId:assigned"
            );
            $this->db->commit();return $this->success(null,'Teacher assigned successfully');
        } catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    public function removeTeacher($subjectId, $teacherId) {
        $payload=RBACMiddleware::requirePermission('subjects.update');
        if(!$this->sameSchoolPair($subjectId,$teacherId,(int)$payload['school_id']))return $this->error('Subject or teacher not found',404);
        $this->db->beginTransaction();
        try {
            $stmt=$this->db->prepare('DELETE FROM teacher_subjects WHERE teacher_id=? AND subject_id=?');$stmt->execute([$teacherId,$subjectId]);
            if($stmt->rowCount())(new DomainEventService($this->db))->append(
                (int)$payload['school_id'],(int)$payload['user_id'],'subject',(string)$subjectId,'subject.teacher_removed',
                ['subject_id'=>(int)$subjectId,'teacher_id'=>(int)$teacherId],
                'subject:'.$subjectId.':teacher:'.$teacherId.':removed:'.bin2hex(random_bytes(8))
            );
            $this->db->commit();return $this->success(null,'Teacher removed successfully');
        } catch(Throwable $e){if($this->db->inTransaction())$this->db->rollBack();throw $e;}
    }

    private function sameSchoolPair($subjectId,$teacherId,int $schoolId): bool {
        $stmt=$this->db->prepare('SELECT 1 FROM subjects s JOIN teachers t ON t.school_id=s.school_id WHERE s.id=? AND t.id=? AND s.school_id=?');
        $stmt->execute([$subjectId,$teacherId,$schoolId]);return (bool)$stmt->fetchColumn();
    }

    private function generateCode() {
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
    }

    private function success($data, $message = 'Success', $code = 200) {
        http_response_code($code);
        return ['success' => true, 'message' => $message, 'data' => $data];
    }

    private function error($message, $code = 400) {
        http_response_code($code);
        return ['success' => false, 'message' => $message, 'data' => null];
    }
}
