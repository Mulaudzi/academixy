<?php
/**
 * Assignment Controller - PDO version
 * Handles homework and assignments management
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/AuthMiddleware.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/IdentifierService.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/DomainEventService.php';
require_once __DIR__ . '/../services/LearningPdf.php';
require_once __DIR__ . '/../services/CampusReadScope.php';

class AssignmentController {
    private $db;
    private $auth;
    private $rbac;

    public function __construct() {
        $this->db = Database::getInstance()->getConnection();
        $this->auth = new AuthMiddleware();
    }

    public function index($params = []) {
        $payload = RBACMiddleware::requirePermission('assignments.view');
        
        $page = isset($params['page']) ? (int)$params['page'] : 1;
        $limit = isset($params['limit']) ? min((int)$params['limit'], 100) : 20;
        $offset = ($page - 1) * $limit;
        $classCode = isset($params['class_code']) ? trim($params['class_code']) : null;
        $subjectCode = isset($params['subject_code']) ? trim($params['subject_code']) : null;
        $status = isset($params['status']) ? trim($params['status']) : '';

        // MANDATORY: Always enforce school_id from authenticated payload
        $schoolId = $payload['school_id'];

        $where = "WHERE a.school_id = ?";
        $bindParams = [$schoolId];

        if ($classCode) {
            $where .= " AND c.class_code = ?";
            $bindParams[] = $classCode;
        }

        if ($subjectCode) {
            $where .= " AND s.subject_code = ?";
            $bindParams[] = $subjectCode;
        }

        if ($status) {
            $where .= " AND a.status = ?";
            $bindParams[] = $status;
        }

        [$scope, $scopeBindings] = CampusReadScope::assignment($payload);
        $where .= $scope;
        array_push($bindParams, ...$scopeBindings);

        $countSql = "SELECT COUNT(*) as total FROM assignments a LEFT JOIN classes c ON c.id=a.class_id LEFT JOIN subjects s ON s.id=a.subject_id {$where}";
        $countStmt = $this->db->prepare($countSql);
        $countStmt->execute($bindParams);
        $total = $countStmt->fetch(PDO::FETCH_ASSOC)['total'];

        $progress = CampusReadScope::isFamily($payload) ? 'NULL AS graded_count, NULL AS submissions_count'
          : '(SELECT COUNT(*) FROM assignment_submissions x WHERE x.assignment_id=a.id AND x.marks_obtained IS NOT NULL) AS graded_count,
             (SELECT COUNT(*) FROM assignment_submissions x WHERE x.assignment_id=a.id) AS submissions_count';
        $sql = "SELECT a.*, 
                s.name as subject_name, c.name as class_name,
                CONCAT(t.first_name, ' ', t.last_name) as teacher_name,
                {$progress}
                FROM assignments a
                LEFT JOIN subjects s ON a.subject_id = s.id
                LEFT JOIN classes c ON a.class_id = c.id
                LEFT JOIN teachers t ON a.teacher_id = t.id
                {$where}
                ORDER BY a.due_date DESC
                LIMIT {$limit} OFFSET {$offset}";

        $stmt = $this->db->prepare($sql);
        $stmt->execute($bindParams);
        $assignments = $stmt->fetchAll(PDO::FETCH_ASSOC);

        return ApiResponse::wrap(['assignments' => $assignments,
            'pagination' => [
                'total' => $total,
                'page' => $page,
                'limit' => $limit,
                'pages' => ceil($total / $limit)
            ]
        ], 'Assignments retrieved successfully');
    }

    public function show($id) {
        $payload = RBACMiddleware::requirePermission('assignments.view');
        
        $sql = "SELECT a.*, s.name as subject_name, c.name as class_name,
                CONCAT(t.first_name, ' ', t.last_name) as teacher_name
                FROM assignments a
                LEFT JOIN subjects s ON a.subject_id = s.id
                LEFT JOIN classes c ON a.class_id = c.id
                LEFT JOIN teachers t ON a.teacher_id = t.id
                WHERE a.id = ? AND a.school_id = ?";
        
        [$scope, $scopeBindings] = CampusReadScope::assignment($payload);
        $stmt = $this->db->prepare($sql.$scope);
        $stmt->execute([$id, $payload['school_id'], ...$scopeBindings]);
        $assignment = $stmt->fetch(PDO::FETCH_ASSOC);

        if (!$assignment) {
            return $this->error('Access denied',403);
        }

        // Get submissions
        $sql = "SELECT asub.*, CONCAT(st.first_name, ' ', st.last_name) as student_name,
                EXISTS(SELECT 1 FROM assignment_submission_documents d WHERE d.submission_id=asub.id) AS has_document
                FROM assignment_submissions asub
                INNER JOIN students st ON asub.student_id = st.id
                WHERE asub.assignment_id = ? AND st.school_id=?
                ORDER BY asub.submitted_at DESC";
        
        $values=[$id,$payload['school_id']];
        if (CampusReadScope::isFamily($payload)) {
            [$submissionScope, $scopeBindings] = CampusReadScope::learner($payload, 'scope_student.id=st.id', true);
            $sql = str_replace('ORDER BY asub.submitted_at DESC', "AND $submissionScope ORDER BY asub.submitted_at DESC", $sql);
            array_push($values, ...$scopeBindings);
        }
        $stmt = $this->db->prepare($sql);
        $stmt->execute($values);
        $assignment['submissions'] = $stmt->fetchAll(PDO::FETCH_ASSOC);
        if (CampusReadScope::isFamily($payload)) {
            foreach ($assignment['submissions'] as &$submission) {
                if (!empty($submission['pending_review'])) {
                    foreach (['marks_obtained','feedback','graded_at','graded_by'] as $key) $submission[$key]=null;
                    $submission['status']='submitted';
                }
                unset($submission['pending_review']);
            }
            unset($submission);
        }

        return ApiResponse::wrap($assignment, 'assignments');
    }

    public function store($data) {
        $payload = RBACMiddleware::requirePermission('assignments.create');
        if (!$this->validRubric($data)) return $this->error('Rubric must be text up to 6000 characters',422);
        if (array_key_exists('total_marks', $data) && $data['total_marks'] !== null) {
            $units = $this->markUnits($data['total_marks'], false);
            if ($units === null) return $this->error('Total marks must be a positive value representable to two decimals', 422);
            $data['total_marks'] = $this->markValue($units);
        }
        
        $required = ['title', 'subject_id', 'class_id', 'teacher_id', 'due_date'];
        foreach ($required as $field) {
            if (empty($data[$field])) {
                return $this->error("Field '{$field}' is required", 400);
            }
        }

        $result = $this->assignmentTransaction(function() use ($data, $payload) {
        if (!$this->validReferences($data, (int)$payload['school_id'], (int)$payload['user_id'], (string)$payload['role'])) {
            return $this->error('Subject, class or teacher is not available in this school', 422);
        }
        // Use school_id from authenticated payload, not from request.
        $sql = "INSERT INTO assignments (school_id, subject_id, class_id, teacher_id, title,
                description, due_date, due_time, total_marks, attachment, assignment_code, term, academic_year, status, rubric)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";
        
        $stmt = $this->db->prepare($sql);
        $stmt->execute([
            $payload['school_id'],
            $data['subject_id'],
            $data['class_id'],
            $data['teacher_id'],
            $data['title'],
            $data['description'] ?? null,
            $data['due_date'],
            $data['due_time'] ?? null,
            $data['total_marks'] ?? null,
            $data['attachment'] ?? null,
            $this->generateCode(),
            $data['term'] ?? 1,
            $data['academic_year'] ?? date('Y'),
            $data['status'] ?? 'draft',
            $data['rubric'] ?? null
        ]);

        $insertId = $this->db->lastInsertId();
        if (!$insertId) return $this->error('Failed to create assignment', 500);
        (new DomainEventService($this->db))->append(
            (int)$payload['school_id'],(int)$payload['user_id'],'assignment',(string)$insertId,'assignment.created',
            ['assignment_id'=>(string)$insertId,'class_id'=>(string)$data['class_id'],'subject_id'=>(string)$data['subject_id'],'teacher_id'=>(string)$data['teacher_id'],'status'=>(string)($data['status']??'draft')],
            "assignment:{$insertId}:created"
        );
        return $this->success(['id'=>(string)$insertId], 'Assignment created successfully');
        });
        return ($result['success'] ?? false) ? $this->show($result['data']['id']) : $result;
    }

    public function update($id, $data) {
        $user = RBACMiddleware::requirePermission('assignments.update');
        if (!$this->validRubric($data)) return $this->error('Rubric must be text up to 6000 characters',422);
        $newTotal = null;
        if (array_key_exists('total_marks', $data)) {
            $newTotal = $this->markUnits($data['total_marks'], false);
            if ($newTotal === null) return $this->error('Total marks must be a positive value representable to two decimals', 422);
            $data['total_marks'] = $this->markValue($newTotal);
        }
        $result = $this->assignmentTransaction(function() use ($id, $data, $user, $newTotal) {
            [$scope,$bindings]=CampusReadScope::assignment($user);
            $q = $this->db->prepare("SELECT * FROM assignments a WHERE a.id=? AND a.school_id=? $scope FOR UPDATE");
            $q->execute([$id, $user['school_id'],...$bindings]);
            $current = $q->fetch(PDO::FETCH_ASSOC);
            if (!$current) return $this->error('Access denied',403);
            $references=[
                'subject_id'=>$data['subject_id']??$current['subject_id'],
                'class_id'=>$data['class_id']??$current['class_id'],
                'teacher_id'=>$data['teacher_id']??$current['teacher_id'],
            ];
            if (!$this->validReferences($references, (int)$user['school_id'], (int)$user['user_id'], (string)$user['role'])) {
                return $this->error('Subject, class or teacher is not available in this school', 422);
            }
            $q = $this->db->prepare('SELECT id,marks_obtained FROM assignment_submissions WHERE assignment_id=? ORDER BY id FOR UPDATE');
            $q->execute([$id]);
            $submissions = $q->fetchAll(PDO::FETCH_ASSOC);
            if ($submissions && ((isset($data['class_id']) && (int)$data['class_id'] !== (int)$current['class_id']) || (isset($data['subject_id']) && (int)$data['subject_id'] !== (int)$current['subject_id']))) {
                return $this->error('Class and subject cannot change after submissions exist', 409);
            }
            if ($newTotal !== null) foreach ($submissions as $submission) {
                if ($submission['marks_obtained'] !== null) {
                    $recorded = $this->markUnits($submission['marks_obtained'], true);
                    if ($recorded === null || $newTotal < $recorded) return $this->error('Total marks cannot be below a recorded grade', 422);
                }
            }
            $fields = []; $values = [];
            foreach (['subject_id','class_id','teacher_id','title','description','due_date','due_time','total_marks','attachment','status','rubric'] as $field) {
                if (isset($data[$field])) { $fields[] = "{$field} = ?"; $values[] = $data[$field]; }
            }
            if (!$fields) return $this->error('No valid fields to update', 400);
            $values[] = $id; $values[] = $user['school_id'];
            $q = $this->db->prepare('UPDATE assignments SET ' . implode(', ', $fields) . ', updated_at=NOW() WHERE id=? AND school_id=?');
            $q->execute($values);
            $event=(($current['status']??null)!=='published'&&($data['status']??null)==='published')?'assignment.published':'assignment.updated';
            (new DomainEventService($this->db))->append(
                (int)$user['school_id'],(int)$user['user_id'],'assignment',(string)$id,$event,
                ['assignment_id'=>(string)$id,'changed_fields'=>array_values(array_keys(array_intersect_key($data,array_flip(['subject_id','class_id','teacher_id','title','description','due_date','due_time','total_marks','attachment','status'])))),'status'=>(string)($data['status']??$current['status'])],
                "assignment:{$id}:{$event}:".bin2hex(random_bytes(8))
            );
            return $this->success(null, 'Assignment updated successfully');
        });
        return ($result['success'] ?? false) ? $this->show($id) : $result;
    }

    public function destroy($id) {
        $user=RBACMiddleware::requirePermission('assignments.delete');
        return $this->assignmentTransaction(function() use ($id,$user) {
            [$scope,$bindings]=CampusReadScope::assignment($user);
            $stmt=$this->db->prepare("SELECT id,status FROM assignments a WHERE a.id=? AND a.school_id=? $scope FOR UPDATE");
            $stmt->execute([$id,$user['school_id'],...$bindings]);$assignment=$stmt->fetch(PDO::FETCH_ASSOC);
            if(!$assignment)return $this->error('Access denied',403);
            if($assignment['status']!=='closed'){
                $stmt=$this->db->prepare("UPDATE assignments SET status='closed',updated_at=NOW() WHERE id=? AND school_id=?");
                $stmt->execute([$id,$user['school_id']]);
                (new DomainEventService($this->db))->append(
                    (int)$user['school_id'],(int)$user['user_id'],'assignment',(string)$id,'assignment.archived',
                    ['assignment_id'=>(string)$id,'previous_status'=>(string)$assignment['status']],
                    "assignment:{$id}:archived"
                );
            }
            return $this->success(null,'Assignment archived successfully');
        });
    }

    public function submit($assignmentId, $data) {
        $user = RBACMiddleware::requirePermission('assignments.submit');
        if (empty($data['student_id'])) return $this->error('student_id is required', 400);
        try {
            $document = LearningPdf::upload('document');
        } catch (DomainException $error) {
            return $this->error($error->getMessage(),$error->getCode());
        }
        $answer = $data['submission_text'] ?? '';
        $legacyAttachment = $data['attachment'] ?? null;
        if ($legacyAttachment !== null && (!is_string($legacyAttachment) || strlen($legacyAttachment) > 255)) return $this->error('Invalid attachment',422);
        if (!is_string($answer) || (trim($answer) === '' && $document === null && empty($legacyAttachment))) {
            return $this->error('Enter an answer or upload a PDF',422);
        }
        return $this->assignmentTransaction(function() use ($assignmentId, $data, $user, $document, $answer, $legacyAttachment) {
            $q = $this->db->prepare('SELECT * FROM assignments WHERE id=? AND school_id=? FOR UPDATE');
            $q->execute([$assignmentId, $user['school_id']]);
            $assignment = $q->fetch(PDO::FETCH_ASSOC);
            if (!$assignment || $assignment['status'] !== 'published') return $this->error('Assignment not found or not published', 404);
            $q = $this->db->prepare("SELECT id FROM students WHERE id=? AND user_id=? AND class_id=? AND school_id=? AND status='active' FOR UPDATE");
            $q->execute([$data['student_id'], $user['user_id'], $assignment['class_id'], $user['school_id']]);
            if (!$q->fetch()) return $this->error('Student is not enrolled in the assignment class', 422);
            $q = $this->db->prepare('SELECT id FROM assignment_submissions WHERE assignment_id=? AND student_id=? FOR UPDATE');
            $q->execute([$assignmentId, $data['student_id']]);
            if ($q->fetch()) return $this->error('Already submitted', 409);
            $late = strtotime($assignment['due_date'] . ' ' . ($assignment['due_time'] ?: '23:59:59')) < time();
            $q = $this->db->prepare('INSERT INTO assignment_submissions (assignment_id,student_id,submission_text,attachment,status) VALUES (?,?,?,?,?)');
            $q->execute([$assignmentId, $data['student_id'], $answer, $legacyAttachment, $late ? 'late' : 'submitted']);
            $submissionId=(string)$this->db->lastInsertId();
            if ($document !== null) {
                $this->db->prepare('INSERT INTO assignment_submission_documents (submission_id,pdf) VALUES (?,?)')
                    ->execute([$submissionId,$document]);
            }
            (new DomainEventService($this->db))->append(
                (int)$user['school_id'],(int)$user['user_id'],'assignment_submission',$submissionId,'assignment.submitted',
                ['assignment_id'=>(string)$assignmentId,'submission_id'=>$submissionId,'student_id'=>(string)$data['student_id'],'status'=>$late?'late':'submitted'],
                "assignment-submission:{$submissionId}:created"
            );
            return $this->success(null, 'Assignment submitted successfully');
        });
    }

    public function grade($submissionId, $data) {
        $user = RBACMiddleware::requirePermission('assignments.grade');
        if (isset($data['release'])) {
            if ($user['role']!=='teacher'||!is_string($data['release'])) return $this->error('Teacher review required',403);
            return $this->assignmentTransaction(function()use($submissionId,$user,$data){
                [$scope,$bindings]=CampusReadScope::assignment($user);
                $q=$this->db->prepare("UPDATE assignment_submissions sub JOIN assignments a ON a.id=sub.assignment_id
                    SET sub.pending_review=NULL WHERE sub.id=? AND BINARY sub.pending_review=? AND a.school_id=? $scope");
                $q->execute([$submissionId,$data['release'],$user['school_id'],...$bindings]);
                if (!$q->rowCount()) return $this->error('Review the current submission before release.',409);
                (new DomainEventService($this->db))->append((int)$user['school_id'],(int)$user['user_id'],'assignment_submission',(string)$submissionId,'assignment.released',
                    ['submission_id'=>(string)$submissionId],'assignment-release:'.$submissionId.':'.$data['release']);
                return $this->success(null,'Result released');
            });
        }
        if (!isset($data['marks_obtained'])) return $this->error('marks_obtained is required', 400);
        $marks = $this->markUnits($data['marks_obtained'], true);
        if ($marks === null) return $this->error('Invalid marks', 422);
        return $this->assignmentTransaction(function() use ($submissionId, $data, $user, $marks) {
            // Discover identity without taking a child lock, then use the common parent-first order.
            $q = $this->db->prepare('SELECT assignment_id FROM assignment_submissions WHERE id=?');
            $q->execute([$submissionId]); $assignmentId = $q->fetchColumn();
            if (!$assignmentId) return $this->error('Access denied',403);
            [$scope,$bindings]=CampusReadScope::assignment($user);
            $q = $this->db->prepare("SELECT total_marks,class_id FROM assignments a WHERE a.id=? AND a.school_id=? $scope FOR UPDATE");
            $q->execute([$assignmentId, $user['school_id'],...$bindings]); $assignment = $q->fetch(PDO::FETCH_ASSOC);
            if (!$assignment) return $this->error('Access denied',403);
            $q = $this->db->prepare('SELECT id FROM assignment_submissions WHERE id=? AND assignment_id=? FOR UPDATE');
            $q->execute([$submissionId, $assignmentId]);
            if (!$q->fetch()) return $this->error('Access denied',403);
            $total = $this->markUnits($assignment['total_marks'], false);
            if ($total === null) return $this->error('Assignment does not have a positive marking total', 422);
            if ($marks > $total) return $this->error('Invalid marks', 422);
            $q = $this->db->prepare("UPDATE assignment_submissions SET pending_review=MD5(UUID()),marks_obtained=?,feedback=?,graded_at=NOW(),graded_by=?,status='graded' WHERE id=? AND assignment_id=?");
            $q->execute([$this->markValue($marks), $data['feedback'] ?? null, $user['user_id'], $submissionId, $assignmentId]);
            (new DomainEventService($this->db))->append(
                (int)$user['school_id'],(int)$user['user_id'],'assignment_submission',(string)$submissionId,'assignment.graded',
                ['assignment_id'=>(string)$assignmentId,'submission_id'=>(string)$submissionId,'status'=>'graded'],
                "assignment-submission:{$submissionId}:graded:".bin2hex(random_bytes(8))
            );
            return $this->success(null, 'Submission graded successfully');
        });
    }

    public function downloadSubmission($assignment, $submission): array {
        $actor = RBACMiddleware::requirePermission('assignments.view');
        if (!ctype_digit((string)$submission)) return $this->error('Access denied',403);
        $sql = "SELECT d.pdf FROM assignment_submission_documents d
            JOIN assignment_submissions a ON a.id=d.submission_id JOIN assignments w ON w.id=a.assignment_id
            JOIN students s ON s.id=a.student_id AND s.school_id=w.school_id
            WHERE w.school_id=? AND w.id=? AND a.id=?";
        $values = [$actor['school_id'],$assignment,$submission];
        if (CampusReadScope::isFamily($actor)) {
            [$scope,$bindings]=CampusReadScope::learner($actor,'scope_student.id=s.id',true);
            $sql.=" AND w.status<>'draft' AND s.class_id=w.class_id AND $scope";
            array_push($values,...$bindings);
        } elseif ($actor['role']==='teacher') {
            [$scope,$bindings]=CampusReadScope::assignment($actor);
            $sql.=" AND EXISTS (SELECT 1 FROM assignments a WHERE a.id=w.id $scope)";
            array_push($values,...$bindings);
        } elseif (!in_array($actor['role'],['admin','master'],true)) {
            return $this->error('Access denied',403);
        }
        $query = $this->db->prepare($sql);
        $query->execute($values);
        $bytes = $query->fetchColumn();
        if (!is_string($bytes)) return $this->error('Access denied',403);
        LearningPdf::download($bytes,'assignment-submission.pdf');
    }

    private function validRubric(array $data): bool {
        return !array_key_exists('rubric',$data)
            || (is_string($data['rubric']) && mb_strlen($data['rubric']) <= 6000);
    }

    private function validReferences(array $data, int $schoolId, int $userId, string $role): bool {
        $stmt=$this->db->prepare('SELECT 1 FROM subjects s JOIN classes c ON c.school_id=s.school_id JOIN teachers t ON t.school_id=s.school_id WHERE s.id=? AND c.id=? AND t.id=? AND s.school_id=? AND (?<>\'teacher\' OR t.user_id=?)');
        $stmt->execute([$data['subject_id'],$data['class_id'],$data['teacher_id'],$schoolId,$role,$userId]);
        return (bool)$stmt->fetchColumn();
    }

    private function assignmentTransaction(callable $work) {
        try {
            $this->db->beginTransaction(); $response = $work();
            if (($response['success'] ?? true) === false) { $this->db->rollBack(); return $response; }
            $this->db->commit(); return $response;
        } catch (Throwable $e) {
            if ($this->db->inTransaction()) $this->db->rollBack();
            $code = $e instanceof PDOException ? (int)($e->errorInfo[1] ?? 0) : 0;
            if (in_array($code, [1205,1213], true)) return $this->error('Assignment changed; reload before retrying', 409);
            if ($e instanceof PDOException && $e->getCode() === '23000') return $this->error('Assignment conflicts with linked data', 409);
            if ($e instanceof PDOException && str_starts_with((string)$e->getCode(), '22')) return $this->error('Invalid assignment data', 422);
            return $this->error('Unable to update assignment', 500);
        }
    }

    // Exact DECIMAL(6,2) storage validation; no academic rounding, percentages or rubric is selected.
    private function markUnits($value, bool $allowZero): ?int {
        if (!is_int($value) && !is_float($value) && !is_string($value)) return null;
        if (is_float($value) && !is_finite($value)) return null;
        if (!is_numeric($value)) return null;
        $raw = is_float($value) ? json_encode($value, JSON_PRESERVE_ZERO_FRACTION) : trim((string)$value);
        if (!is_string($raw) || !preg_match('/^([+-]?)(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/D', $raw, $parts, PREG_UNMATCHED_AS_NULL)) return null;
        $whole = $parts[2] ?? '0'; $fraction = $parts[3] ?? $parts[4] ?? '';
        $digits = ltrim($whole . $fraction, '0');
        if ($digits === '') return $allowZero ? 0 : null;
        if ($parts[1] === '-') return null;
        $exponent = (int)($parts[5] ?? 0);
        if ($exponent > strlen($raw) + 10 || $exponent < -strlen($raw) - 10) return null;
        $power = $exponent - strlen($fraction) + 2;
        if ($power >= 0) {
            if (strlen($digits) + $power > 6) return null;
            $units = (int)$digits * (10 ** $power);
        } else {
            $zeros = -$power;
            if ($zeros >= strlen($digits) || substr($digits, -$zeros) !== str_repeat('0', $zeros)) return null;
            $digits = substr($digits, 0, -$zeros);
            if (strlen($digits) > 6) return null;
            $units = (int)$digits;
        }
        if ($units > 999999 || (!$allowZero && $units < 1)) return null;
        return $units;
    }

    private function markValue(int $units): string {
        return sprintf('%d.%02d', intdiv($units, 100), $units % 100);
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
