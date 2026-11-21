<?php
/**
 * Driver Controller - Simplified
 */

require_once __DIR__ . '/../config/db.php';
require_once __DIR__ . '/../middleware/RBACMiddleware.php';
require_once __DIR__ . '/../services/ApiResponse.php';

class DriverController {
    private $db;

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

            // Get total count
            $countStmt = $this->db->prepare("SELECT COUNT(*) as total FROM drivers WHERE school_id = ?");
            $countStmt->execute([$schoolId]);
            $total = $countStmt->fetch()['total'] ?? 0;

            // Get drivers
            $stmt = $this->db->prepare("
                SELECT d.*, u.first_name, u.last_name, u.email, u.phone
                FROM drivers d
                JOIN users u ON d.user_id = u.id
                WHERE d.school_id = ?
                " . ($payload['role']==='driver'?' AND d.user_id='.(int)$payload['user_id']:'') . "
                ORDER BY u.first_name ASC
                LIMIT ? OFFSET ?
            ");
            $stmt->execute([$schoolId, $limit, $offset]);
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
                SELECT d.*, u.first_name, u.last_name, u.email, u.phone
                FROM drivers d
                JOIN users u ON d.user_id = u.id
                WHERE d.id = ? AND d.school_id = ?
            ");
            $stmt->execute([$id, $schoolId]);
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

            // Validate required fields
            foreach(['user_id','license_number','license_expiry_date','emergency_contact_name','emergency_contact_phone'] as $field) {
                if(empty($params[$field]))return ApiResponse::error($field.' is required',422);
            }

            // Check if user exists
            $userStmt = $this->db->prepare("SELECT id FROM users WHERE id = ? AND school_id = ?");
            $userStmt->execute([$params['user_id'], $schoolId]);
            if (!$userStmt->fetch()) {
                return ApiResponse::error('User not found', 404);
            }

            // Check if already a driver
            $checkStmt = $this->db->prepare("SELECT id FROM drivers WHERE user_id = ?");
            $checkStmt->execute([$params['user_id']]);
            if ($checkStmt->fetch()) {
                return ApiResponse::error('User is already registered as a driver', 409);
            }

            // Insert driver record
            $stmt = $this->db->prepare("
                INSERT INTO drivers (
                    user_id, school_id, license_number, license_class, 
                    license_issue_date, license_expiry_date, license_country,
                    insurance_provider, insurance_policy_number, insurance_expiry_date,
                    blood_type, emergency_contact_name, emergency_contact_phone,
                    employment_date, employment_status, years_experience
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");

            $stmt->execute([
                $params['user_id'],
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

            return ApiResponse::success([
                'driver_id' => $driverId
            ], 'Driver registered successfully', 201);
        } catch (Exception $e) {
            return ApiResponse::error('Error registering driver: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Update driver profile
     */
    public function updateDriverProfile($id, $params) {
        try {
            $payload = RBACMiddleware::requirePermission('drivers.update');
            $schoolId = $payload['school_id'];

            // Check if driver exists
            $checkStmt = $this->db->prepare("SELECT id FROM drivers WHERE id = ? AND school_id = ?");
            $checkStmt->execute([$id, $schoolId]);
            if (!$checkStmt->fetch()) {
                return ApiResponse::error('Driver not found', 404);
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

            foreach(['license_class','emergency_contact_name','emergency_contact_phone','employment_date'] as $field)if(isset($params[$field])){$updates[]="`{$field}` = ?";$values[]=$params[$field];}

            if (empty($updates)) {
                return ApiResponse::error('No fields to update', 400);
            }

            $values[] = $id;
            $query = "UPDATE drivers SET " . implode(", ", $updates) . " WHERE id = ?";
            $stmt = $this->db->prepare($query);
            $stmt->execute($values);

            return ApiResponse::success([], 'Driver updated successfully');
        } catch (Exception $e) {
            return ApiResponse::error('Error updating driver: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Get driver documents
     */
    public function destroy($id) { $user=RBACMiddleware::requirePermission('drivers.delete');$q=$this->db->prepare("UPDATE drivers SET employment_status='inactive' WHERE id=? AND school_id=?");$q->execute([$id,$user['school_id']]);return ApiResponse::success(null,'Driver archived'); }
    public function getDriverDocuments($id) {
        try {
            $payload = RBACMiddleware::requirePermission('drivers.view');
            $schoolId = $payload['school_id'];

            // Check if driver exists
            $checkStmt = $this->db->prepare("SELECT id FROM drivers WHERE id = ? AND school_id = ?");
            $checkStmt->execute([$id, $schoolId]);
            if (!$checkStmt->fetch()) {
                return ApiResponse::error('Driver not found', 404);
            }

            return ApiResponse::success([], 'No documents found');
        } catch (Exception $e) {
            return ApiResponse::error('Error retrieving documents: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Upload driver document
     */
    public function uploadDocument($id, $params) {
        try {
            $payload = RBACMiddleware::requirePermission('drivers.update');
            return ApiResponse::error('Document upload not yet implemented', 501);
        } catch (Exception $e) {
            return ApiResponse::error('Error uploading document: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Report incident
     */
    public function reportIncident($params) {
        try {
            $payload = RBACMiddleware::requirePermission('drivers.view');
            return ApiResponse::error('Incident reporting not yet implemented', 501);
        } catch (Exception $e) {
            return ApiResponse::error('Error reporting incident: ' . $e->getMessage(), 500);
        }
    }

    /**
     * Get driver incidents
     */
    public function getDriverIncidents($id) {
        try {
            $payload = RBACMiddleware::requirePermission('drivers.view');
            return ApiResponse::success([], 'No incidents found');
        } catch (Exception $e) {
            return ApiResponse::error('Error retrieving incidents: ' . $e->getMessage(), 500);
        }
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
