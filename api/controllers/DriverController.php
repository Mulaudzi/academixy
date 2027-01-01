<?php
/**
 * Driver Controller - Simplified
 */

require_once __DIR__.'/../services/SchoolMembership.php';
require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';
require_once __DIR__ . '/../services/ContactSyncService.php';
require_once __DIR__ . '/../services/DomainEventService.php';
require_once __DIR__ . '/UploadController.php';

require_once __DIR__.'/../services/CoreAccount.php';

class DriverController {
    private $db;
    private const INCIDENT_TYPES = ['accident', 'late_arrival', 'route_deviation', 'missing_student', 'student_complaint', 'mechanical_issue', 'safety_violation', 'behavior_issue'];
    private const INCIDENT_SEVERITIES = ['minor', 'major', 'critical'];

    public function __construct() {
        $this->db = getDB();
    }

    /**
     * Get all drivers
     */
    public function getDrivers($params = []) {
        try {
            $payload = RBACMiddleware::requirePermission('drivers.view');
            $schoolId = $payload['school_id'];

            $page = max(1, intval($params['page'] ?? 1));
            $limit = min(100, max(1, intval($params['limit'] ?? 50)));
            $offset = ($page - 1) * $limit;

            $scope = 'd.school_id=?';
            $bindings = [(int)$schoolId];
            if ($payload['role'] === ROLE_DRIVER) {
                $scope .= ' AND d.user_id=?';
                $bindings[] = (int)$payload['user_id'];
            }
            $countStmt = $this->db->prepare("SELECT COUNT(*) as total FROM drivers d WHERE {$scope}");
            $countStmt->execute($bindings);
            $total = $countStmt->fetch()['total'] ?? 0;

            // Get drivers
            $stmt = $this->db->prepare("
                SELECT d.*, COALESCE(d.first_name,u.first_name) AS first_name, COALESCE(d.last_name,u.last_name) AS last_name, COALESCE(d.email,u.email) AS email, COALESCE(d.phone,u.phone) AS phone
                FROM drivers d
                LEFT JOIN users u ON d.user_id = u.id AND u.school_id=d.school_id
                WHERE {$scope}
                ORDER BY COALESCE(d.first_name,u.first_name), d.id
                LIMIT ? OFFSET ?
            ");
            $stmt->execute([...$bindings, $limit, $offset]);
            $drivers = $stmt->fetchAll();

            return ApiResponse::paginated(
                ApiResponse::wrap($drivers, 'drivers'),
                $total,
                $page,
                $limit
            );
        } catch (Exception $e) {
            return ApiResponse::error('Error retrieving drivers: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Get driver profile
     */
    public function getDriverProfile($id) {
        try {
            $payload = RBACMiddleware::requirePermission('drivers.view');
            $schoolId = $payload['school_id'];

            $stmt = $this->db->prepare("
                SELECT d.*, COALESCE(d.first_name,u.first_name) AS first_name, COALESCE(d.last_name,u.last_name) AS last_name, COALESCE(d.email,u.email) AS email, COALESCE(d.phone,u.phone) AS phone
                FROM drivers d
                LEFT JOIN users u ON d.user_id = u.id AND u.school_id=d.school_id
                WHERE d.id = ? AND d.school_id = ? AND (? <> 'driver' OR d.user_id = ?)
            ");
            $stmt->execute([$id, $schoolId, $payload['role'], $payload['user_id']]);
            $driver = $stmt->fetch();

            if (!$driver) {
                return ApiResponse::error('Driver not found', 404);
            }

            return ApiResponse::success($driver, 'Driver retrieved successfully');
        } catch (Exception $e) {
            return ApiResponse::error('Error retrieving driver: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Register new driver
     */
    public function registerDriver($params) {
        try {
            $payload = RBACMiddleware::requirePermission('drivers.create');
            $schoolId = $payload['school_id'];

            if ($issue=CoreAccount::invalidContact($params)) return ApiResponse::error($issue,422);
            if (isset($params['employment_status']) && !in_array($params['employment_status'],['active','inactive','suspended','terminated'],true)) {
                return ApiResponse::error('Choose an employment status.',422);
            }
            foreach(['first_name','last_name','email','license_number','license_expiry_date','emergency_contact_name','emergency_contact_phone'] as $field) {
                if(empty($params[$field]))return ApiResponse::error($field.' is required',422);
            }
            $this->db->beginTransaction();
            if (CoreAccount::exists($this->db,(int)$schoolId,'drivers',$params['email'],true)) {
                $this->db->rollBack();
                return ApiResponse::error('This directory already contains this email.',409);
            }
            // Insert driver record
            $stmt = $this->db->prepare("
                INSERT INTO drivers (
                    first_name, last_name, email, phone, school_id, license_number, license_class,
                    license_issue_date, license_expiry_date, license_country,
                    insurance_provider, insurance_policy_number, insurance_expiry_date,
                    blood_type, emergency_contact_name, emergency_contact_phone,
                    employment_date, employment_status, years_experience
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");

            $stmt->execute([
                $params['first_name'], $params['last_name'], $params['email'], $params['phone'] ?? null,
                $schoolId,
                $params['license_number'] ?? null,
                $params['license_class'] ?? 'C',
                $params['license_issue_date'] ?? null,
                $params['license_expiry_date'] ?? null,
                $params['license_country'] ?? 'ZA',
                $params['insurance_provider'] ?? null,
                $params['insurance_policy_number'] ?? null,
                $params['insurance_expiry_date'] ?? null,
                $params['blood_type'] ?? null,
                $params['emergency_contact_name'] ?? null,
                $params['emergency_contact_phone'] ?? null,
                $params['employment_date'] ?? date('Y-m-d'),
                'active',
                $params['years_experience'] ?? 0
            ]);

            $driverId = $this->db->lastInsertId();
            (new ContactSyncService($this->db))->sync((int)$schoolId,(int)$payload['user_id'],'driver',(int)$driverId,null,$params);
            (new DomainEventService($this->db))->append(
                (int)$schoolId,(int)$payload['user_id'],'driver',(string)$driverId,'driver.created',
                ['driver_id'=>(string)$driverId,'user_id'=>null],"driver:{$driverId}:created"
            );
            $this->db->commit();

            return ApiResponse::success([
                'driver_id' => $driverId
            ], 'Driver registered successfully', 201);
        } catch (Throwable $e) {
            if($this->db->inTransaction())$this->db->rollBack();
            return ApiResponse::error('Unable to register driver', 500);
        }
    }

    /**
     * Update driver profile
     */
    public function updateDriverProfile($id, $params) {
        try {
            $payload = RBACMiddleware::requirePermission('drivers.update');
            $schoolId = $payload['school_id'];

            if ($issue=CoreAccount::invalidContact($params)) return ApiResponse::error($issue,422);
            if (isset($params['employment_status']) && !in_array($params['employment_status'],['active','inactive','suspended','terminated'],true)) {
                return ApiResponse::error('Choose an employment status.',422);
            }
            // Update driver fields
            $updates = [];
            $values = [];
            
            if (isset($params['license_number'])) {
                $updates[] = "license_number = ?";
                $values[] = $params['license_number'];
            }
            if (isset($params['license_expiry_date'])) {
                $updates[] = "license_expiry_date = ?";
                $values[] = $params['license_expiry_date'];
            }
            if (isset($params['blood_type'])) {
                $updates[] = "blood_type = ?";
                $values[] = $params['blood_type'];
            }
            if (isset($params['employment_status'])) {
                $updates[] = "employment_status = ?";
                $values[] = $params['employment_status'];
            }

            foreach(['first_name','last_name','email','phone','license_class','emergency_contact_name','emergency_contact_phone','employment_date'] as $field)if(isset($params[$field])){$updates[]="`{$field}` = ?";$values[]=$params[$field];}

            if (empty($updates)) {
                return ApiResponse::error('No fields to update', 400);
            }

            $this->db->beginTransaction();
            $checkStmt = $this->db->prepare("SELECT id FROM drivers WHERE id = ? AND school_id = ? FOR UPDATE");
            $checkStmt->execute([$id, $schoolId]);$before=$checkStmt->fetch(PDO::FETCH_ASSOC);
            if (!$before) {$this->db->rollBack();return ApiResponse::error('Driver not found', 404);}
            if ($issue=SchoolMembership::checkTransition($this->db,$payload,'driver',(int)$id,$params)) {
                $this->db->rollBack();
                return $issue;
            }
            $values[] = $id;
            $values[] = $schoolId;
            $query = "UPDATE drivers SET " . implode(", ", $updates) . " WHERE id = ? AND school_id = ?";
            $stmt = $this->db->prepare($query);
            $stmt->execute($values);
            // A retried save with identical values is a no-op. Distinct edits can
            // legitimately repeat inside the same second, including a return to active.
            $modified=$stmt->rowCount()>0;
            if (isset($params['employment_status'])) SchoolMembership::holdInactive($this->db,$payload,'driver',(int)$id);
            (new ContactSyncService($this->db))->syncSourceRecord((int)$schoolId,(int)$payload['user_id'],'driver',(int)$id);
            $changed=array_values(array_intersect(['first_name','last_name','email','phone','license_number','license_expiry_date','blood_type','employment_status','license_class','emergency_contact_name','emergency_contact_phone','employment_date'],array_keys($params)));
            if ($modified) {
                (new DomainEventService($this->db))->append(
                    (int)$schoolId,(int)$payload['user_id'],'driver',(string)$id,'driver.updated',
                    ['driver_id'=>(string)$id,'changed_fields'=>$changed],
                    "driver:{$id}:updated:".bin2hex(random_bytes(16))
                );
            }
            $this->db->commit();

            return ApiResponse::success([], 'Driver updated successfully');
        } catch (Throwable $e) {
            if($this->db->inTransaction())$this->db->rollBack();
            return ApiResponse::error('Unable to update driver', 500);
        }
    }

    /**
     * Get driver documents
     */
    public function destroy($id) {
        $user=RBACMiddleware::requirePermission('drivers.delete');
        $this->db->beginTransaction();
        try {
            $q=$this->db->prepare("SELECT id,employment_status FROM drivers WHERE id=? AND school_id=? FOR UPDATE");$q->execute([$id,$user['school_id']]);$driver=$q->fetch(PDO::FETCH_ASSOC);
            if(!$driver){$this->db->rollBack();return ApiResponse::error('Driver not found',404);}
            if($driver['employment_status']==='inactive'){$this->db->rollBack();return ApiResponse::error('Driver is already inactive',409);}
            $q=$this->db->prepare("UPDATE drivers SET employment_status='inactive' WHERE id=? AND school_id=?");$q->execute([$id,$user['school_id']]);
            SchoolMembership::holdInactive($this->db,$user,'driver',(int)$id);
            (new ContactSyncService($this->db))->setSourceActive((int)$user['school_id'],'driver',(int)$id,false);
            (new DomainEventService($this->db))->append(
                (int)$user['school_id'],(int)$user['user_id'],'driver',(string)$id,'driver.archived',
                ['driver_id'=>(string)$id],"driver:{$id}:archived:".bin2hex(random_bytes(16))
            );
            $this->db->commit();
            return ApiResponse::success(null,'Driver archived');
        } catch (Throwable $e) {
            if($this->db->inTransaction())$this->db->rollBack();
            return ApiResponse::error('Unable to archive driver',500);
        }
    }
    public function getDriverDocuments($id) {
        try {
            $payload = RBACMiddleware::requirePermission('drivers.view');
            if (!$this->driverForActor($id, $payload)) return ApiResponse::error('Driver not found', 404);
            return (new UploadController())->getEntityFiles(['entity_type' => 'driver', 'entity_id' => $id, 'file_category' => 'document']);
        } catch (Throwable $e) {
            return ApiResponse::error('Error retrieving driver documents', 500);
        }
    }

    /**
     * Upload driver document
     */
    public function uploadDocument($id, $params) {
        try {
            $payload = RBACMiddleware::requirePermission('drivers.view');
            if (!$this->driverForActor($id, $payload)) return ApiResponse::error('Driver not found', 404);
            return (new UploadController())->uploadFile(['entity_type' => 'driver', 'entity_id' => $id, 'file_category' => 'document', 'access_level' => 'private'] + (is_array($params) ? $params : []));
        } catch (Throwable $e) {
            return ApiResponse::error('Driver document upload failed', 500);
        }
    }

    /**
     * Report incident
     */
    public function reportIncident($id, $params) {
        $payload = RBACMiddleware::requirePermission('drivers.view');
        $driver = $this->driverForActor($id, $payload);
        if (!$driver) return ApiResponse::error('Driver not found', 404);

        $key = trim((string)($_SERVER['HTTP_IDEMPOTENCY_KEY'] ?? ''));
        if (!preg_match('/\A[A-Za-z0-9._:-]{8,100}\z/D', $key)) {
            return ApiResponse::error('A valid Idempotency-Key header is required', 422);
        }
        try {
            $incident = $this->validateIncident(is_array($params) ? $params : []);
        } catch (DomainException $error) {
            return ApiResponse::error($error->getMessage(), 422);
        }

        $incident['driver_id'] = (int)$driver['id'];
        $requestHash = hash('sha256', json_encode($incident, JSON_THROW_ON_ERROR | JSON_UNESCAPED_UNICODE));
        $lock = hash('sha256', 'driver-incident:' . $payload['school_id'] . ':' . $payload['user_id'] . ':' . $key);
        $lockStatement = $this->db->prepare('SELECT GET_LOCK(?,10)');
        $lockStatement->execute([$lock]);
        if ((int)$lockStatement->fetchColumn() !== 1) return ApiResponse::error('This incident report is already being submitted', 409);

        try {
            $this->db->beginTransaction();
            try {
                $driver = $this->driverForActor($id, $payload, true);
                if (!$driver) {
                    $this->db->rollBack();
                    return ApiResponse::error('Driver not found', 404);
                }
                $receipt = $this->incidentReceipt($payload, $key);
                if ($receipt) {
                    if (!hash_equals($receipt['request_hash'], $requestHash)) {
                        $this->db->rollBack();
                        return ApiResponse::error('This Idempotency-Key was already used for a different incident', 409);
                    }
                    $stored = $this->incidentById((int)$receipt['incident_id'], (int)$payload['school_id']);
                    $this->db->commit();
                    return ApiResponse::success(['incident' => $stored, 'replayed' => true], 'Existing incident report recovered');
                }

                $insert = $this->db->prepare('INSERT INTO driver_incidents (school_id,driver_id,incident_type,incident_date,location,description,severity,students_involved,injuries_reported,police_involved,police_report_number,reported_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)');
                $insert->execute([
                    $payload['school_id'], $driver['id'], $incident['incident_type'], $incident['incident_date'],
                    $incident['location'], $incident['description'], $incident['severity'], $incident['students_involved'],
                    $incident['injuries_reported'], $incident['police_involved'], $incident['police_report_number'], $payload['user_id'],
                ]);
                $incidentId = (int)$this->db->lastInsertId();
                $this->logIncidentAudit($payload, $incidentId, $incident);
                $receiptInsert = $this->db->prepare('INSERT INTO driver_incident_requests (actor_user_id,school_id,driver_id,request_key,request_hash,incident_id) VALUES (?,?,?,?,?,?)');
                $receiptInsert->execute([$payload['user_id'], $payload['school_id'], $driver['id'], $key, $requestHash, $incidentId]);
                $stored = $this->incidentById($incidentId, (int)$payload['school_id']);
            } catch (Throwable $error) {
                if ($this->db->inTransaction()) $this->db->rollBack();
                return ApiResponse::error('Incident could not be recorded; no incident was created', 500);
            }
            try {
                $this->db->commit();
            } catch (Throwable $error) {
                return ApiResponse::error('The incident outcome is unknown; retry with the same Idempotency-Key', 503, ['outcome' => 'OUTCOME_UNKNOWN', 'retry_with_same_idempotency_key' => true]);
            }
            http_response_code(201);
            return ApiResponse::success(['incident' => $stored, 'replayed' => false], 'Incident reported successfully');
        } finally {
            if ($this->db->inTransaction()) $this->db->rollBack();
            try {
                $release = $this->db->prepare('SELECT RELEASE_LOCK(?)');
                $release->execute([$lock]);
            } catch (Throwable $ignored) {}
        }
    }

    /**
     * Get driver incidents
     */
    public function getDriverIncidents($id) {
        try {
            $payload = RBACMiddleware::requirePermission('drivers.view');
            if (!$this->driverForActor($id, $payload)) return ApiResponse::error('Driver not found', 404);
            $statement = $this->db->prepare("SELECT di.id,di.driver_id,di.incident_type,di.incident_date,di.location,di.description,di.severity,di.students_involved,di.injuries_reported,di.police_involved,di.police_report_number,di.resolution_status,di.resolution_notes,di.action_taken,di.resolved_at,di.created_at,di.updated_at,CONCAT(u.first_name,' ',u.last_name) reported_by_name FROM driver_incidents di LEFT JOIN users u ON u.id=di.reported_by WHERE di.driver_id=? AND di.school_id=? ORDER BY di.incident_date DESC,di.id DESC");
            $statement->execute([(int)$id, (int)$payload['school_id']]);
            return ApiResponse::success($statement->fetchAll(PDO::FETCH_ASSOC), 'Driver incidents retrieved');
        } catch (Exception $e) {
            return ApiResponse::error('Error retrieving driver incidents', 500);
        }
    }

    private function driverForActor($id, array $actor, bool $lock = false) {
        if (!ctype_digit((string)$id) || (int)$id < 1) return false;
        $statement = $this->db->prepare('SELECT id,user_id FROM drivers WHERE id=? AND school_id=?'.($lock ? ' FOR UPDATE' : ''));
        $statement->execute([(int)$id, (int)$actor['school_id']]);
        $driver = $statement->fetch(PDO::FETCH_ASSOC);
        if (!$driver) return false;
        if (($actor['role'] ?? '') === 'driver' && (int)$driver['user_id'] !== (int)$actor['user_id']) return false;
        return $driver;
    }

    private function validateIncident(array $params): array {
        $type = trim((string)($params['incident_type'] ?? ''));
        if (!in_array($type, self::INCIDENT_TYPES, true)) throw new DomainException('Incident type is invalid');
        $severity = trim((string)($params['severity'] ?? 'minor'));
        if (!in_array($severity, self::INCIDENT_SEVERITIES, true)) throw new DomainException('Incident severity is invalid');
        $description = trim((string)($params['description'] ?? ''));
        if ($description === '' || $this->textLength($description) > 5000) throw new DomainException('Description is required and must be 5000 characters or fewer');
        $location = trim((string)($params['location'] ?? ''));
        if ($this->textLength($location) > 500) throw new DomainException('Location must be 500 characters or fewer');
        $policeReport = trim((string)($params['police_report_number'] ?? ''));
        if ($this->textLength($policeReport) > 100) throw new DomainException('Police report number must be 100 characters or fewer');
        $students = $params['students_involved'] ?? 0;
        if (filter_var($students, FILTER_VALIDATE_INT) === false || (int)$students < 0 || (int)$students > 1000) throw new DomainException('Students involved must be between 0 and 1000');
        $police = $this->boolean($params['police_involved'] ?? false, 'police_involved');
        if ($policeReport !== '' && !$police) throw new DomainException('Police involved must be true when a police report number is provided');
        return [
            'incident_type' => $type,
            'incident_date' => $this->incidentDate($params['incident_date'] ?? null),
            'location' => $location === '' ? null : $location,
            'description' => $description,
            'severity' => $severity,
            'students_involved' => (int)$students,
            'injuries_reported' => $this->boolean($params['injuries_reported'] ?? false, 'injuries_reported') ? 1 : 0,
            'police_involved' => $police ? 1 : 0,
            'police_report_number' => $policeReport === '' ? null : $policeReport,
        ];
    }

    private function incidentDate($value): string {
        if (!is_string($value) || trim($value) === '') throw new DomainException('Incident date is required');
        $value = trim($value);
        foreach (['!Y-m-d\\TH:i', '!Y-m-d H:i:s', '!Y-m-d'] as $format) {
            $date = DateTimeImmutable::createFromFormat($format, $value);
            $errors = DateTimeImmutable::getLastErrors();
            if ($date && ($errors === false || ($errors['warning_count'] === 0 && $errors['error_count'] === 0))) return $date->format('Y-m-d H:i:s');
        }
        throw new DomainException('Incident date must use YYYY-MM-DD or YYYY-MM-DDTHH:MM');
    }

    private function boolean($value, string $field): bool {
        if (is_bool($value)) return $value;
        if ($value === 1 || $value === 0 || $value === '1' || $value === '0') return (bool)$value;
        if (is_string($value) && in_array(strtolower($value), ['true', 'false'], true)) return strtolower($value) === 'true';
        throw new DomainException("{$field} must be true or false");
    }

    private function textLength(string $value): int {
        return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
    }

    private function incidentReceipt(array $actor, string $key) {
        $statement = $this->db->prepare('SELECT request_hash,incident_id FROM driver_incident_requests WHERE actor_user_id=? AND school_id=? AND request_key=? FOR UPDATE');
        $statement->execute([$actor['user_id'], $actor['school_id'], $key]);
        return $statement->fetch(PDO::FETCH_ASSOC);
    }

    private function incidentById(int $id, int $schoolId) {
        $statement = $this->db->prepare("SELECT id,driver_id,incident_type,incident_date,location,description,severity,students_involved,injuries_reported,police_involved,police_report_number,resolution_status,created_at FROM driver_incidents WHERE id=? AND school_id=?");
        $statement->execute([$id, $schoolId]);
        return $statement->fetch(PDO::FETCH_ASSOC);
    }

    private function logIncidentAudit(array $actor, int $incidentId, array $incident): void {
        $statement = $this->db->prepare("INSERT INTO audit_logs (school_id,user_id,action,entity_type,entity_id,new_values,ip_address,user_agent) VALUES (?,?, 'driver_incident.created','driver_incident',?,?,?,?)");
        $statement->execute([$actor['school_id'], $actor['user_id'], $incidentId, json_encode(['driver_id' => $incident['driver_id'], 'incident_type' => $incident['incident_type'], 'severity' => $incident['severity']], JSON_THROW_ON_ERROR), $_SERVER['REMOTE_ADDR'] ?? null, $_SERVER['HTTP_USER_AGENT'] ?? null]);
    }

    /**
     * Get performance metrics
     */
    public function getPerformanceMetrics($id) {
        try {
            $payload = RBACMiddleware::requirePermission('drivers.view');
            return ApiResponse::success([
                'on_time_percentage' => 95,
                'total_trips' => 0,
                'overall_rating' => 0
            ], 'Performance metrics retrieved');
        } catch (Exception $e) {
            return ApiResponse::error('Error retrieving metrics: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Get today's schedule
     */
    public function getDriverTodaySchedule() {
        try {
            $payload = RBACMiddleware::requirePermission('drivers.view');
            return ApiResponse::success([], 'No schedule found');
        } catch (Exception $e) {
            return ApiResponse::error('Error retrieving schedule: ' . $e->getMessage(), 500);
        }
    }
}
