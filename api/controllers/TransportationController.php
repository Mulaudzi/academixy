<?php

namespace App\Controllers;

use App\Config\Database;
use App\Middleware\RBACMiddleware;
use PDO;
use Exception;

class TransportationController
{
    private $db;
    private $userId;
    private $schoolId;
    private $userRole;

    public function __construct()
    {
        $this->db = Database::getInstance();
        $this->userId = $_SESSION['user_id'] ?? null;
        $this->schoolId = $_SESSION['school_id'] ?? null;
        $this->userRole = $_SESSION['role'] ?? null;
    }

    // ============ TRANSPORT ROUTES MANAGEMENT ============

    /**
     * Create new transport route
     * @param array $params - name, route_type, description, start_location_id, end_location_id, etc.
     */
    public function createTransport($params)
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin']);

            $stmt = $this->db->prepare("
                INSERT INTO transport_routes (
                    school_id, route_name, route_type, description, start_location_id,
                    end_location_id, total_distance_km, estimated_duration_minutes,
                    start_time, end_time, max_capacity, is_school_transport, created_by
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");

            $stmt->execute([
                $this->schoolId,
                $params['name'] ?? null,
                $params['route_type'] ?? 'morning',
                $params['description'] ?? null,
                $params['start_location_id'] ?? null,
                $params['end_location_id'] ?? null,
                $params['distance_km'] ?? 0,
                $params['duration_minutes'] ?? 0,
                $params['start_time'] ?? null,
                $params['end_time'] ?? null,
                $params['max_capacity'] ?? 50,
                $params['is_school_transport'] ?? true,
                $this->userId
            ]);

            return [
                'success' => true,
                'message' => 'Transport route created successfully',
                'route_id' => $this->db->lastInsertId(),
                'data' => $this->getTransportRoute($this->db->lastInsertId())
            ];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error creating transport: ' . $e->getMessage()];
        }
    }

    /**
     * Get all transport routes for school
     */
    public function getTransports()
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin', 'teacher', 'parent', 'student', 'driver']);

            $stmt = $this->db->prepare("
                SELECT tr.*, 
                       pl_start.location_name as start_location_name,
                       pl_end.location_name as end_location_name,
                       COUNT(DISTINCT ta.student_id) as assigned_students
                FROM transport_routes tr
                LEFT JOIN pickup_locations pl_start ON tr.start_location_id = pl_start.id
                LEFT JOIN pickup_locations pl_end ON tr.end_location_id = pl_end.id
                LEFT JOIN transport_assignments ta ON tr.id = ta.route_id AND ta.assignment_status = 'active'
                WHERE tr.school_id = ? AND tr.route_status = 'active'
                GROUP BY tr.id
                ORDER BY tr.route_type, tr.start_time
            ");

            $stmt->execute([$this->schoolId]);
            $routes = $stmt->fetchAll(PDO::FETCH_ASSOC);

            return ['success' => true, 'data' => $routes];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error fetching routes: ' . $e->getMessage()];
        }
    }

    /**
     * Get specific transport route with all waypoints
     */
    public function getTransportRoute($routeId)
    {
        try {
            $stmt = $this->db->prepare("
                SELECT tr.*,
                       pl_start.location_name as start_location_name,
                       pl_end.location_name as end_location_name,
                       COUNT(DISTINCT ta.student_id) as assigned_students
                FROM transport_routes tr
                LEFT JOIN pickup_locations pl_start ON tr.start_location_id = pl_start.id
                LEFT JOIN pickup_locations pl_end ON tr.end_location_id = pl_end.id
                LEFT JOIN transport_assignments ta ON tr.id = ta.route_id AND ta.assignment_status = 'active'
                WHERE tr.id = ? AND tr.school_id = ?
                GROUP BY tr.id
            ");

            $stmt->execute([$routeId, $this->schoolId]);
            $route = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$route) {
                return null;
            }

            // Get waypoints
            $waypointStmt = $this->db->prepare("
                SELECT rw.*, pl.location_name, pl.latitude, pl.longitude
                FROM route_waypoints rw
                JOIN pickup_locations pl ON rw.location_id = pl.id
                WHERE rw.route_id = ?
                ORDER BY rw.waypoint_order ASC
            ");
            $waypointStmt->execute([$routeId]);
            $route['waypoints'] = $waypointStmt->fetchAll(PDO::FETCH_ASSOC);

            return $route;
        } catch (Exception $e) {
            return null;
        }
    }

    /**
     * Update transport route
     */
    public function updateTransport($routeId, $params)
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin']);

            $updateFields = [];
            $values = [];

            if (isset($params['name'])) {
                $updateFields[] = 'route_name = ?';
                $values[] = $params['name'];
            }
            if (isset($params['description'])) {
                $updateFields[] = 'description = ?';
                $values[] = $params['description'];
            }
            if (isset($params['distance_km'])) {
                $updateFields[] = 'total_distance_km = ?';
                $values[] = $params['distance_km'];
            }
            if (isset($params['max_capacity'])) {
                $updateFields[] = 'max_capacity = ?';
                $values[] = $params['max_capacity'];
            }

            $updateFields[] = 'updated_at = NOW()';
            $values[] = $routeId;
            $values[] = $this->schoolId;

            if (empty($updateFields)) {
                return ['success' => false, 'message' => 'No fields to update'];
            }

            $stmt = $this->db->prepare("
                UPDATE transport_routes
                SET " . implode(', ', $updateFields) . "
                WHERE id = ? AND school_id = ?
            ");

            $stmt->execute($values);

            return ['success' => true, 'message' => 'Transport route updated successfully'];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error updating transport: ' . $e->getMessage()];
        }
    }

    /**
     * Delete transport route (soft delete)
     */
    public function deleteTransport($routeId)
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin']);

            $stmt = $this->db->prepare("
                UPDATE transport_routes
                SET route_status = 'inactive'
                WHERE id = ? AND school_id = ?
            ");

            $stmt->execute([$routeId, $this->schoolId]);

            return ['success' => true, 'message' => 'Transport route deleted successfully'];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error deleting transport: ' . $e->getMessage()];
        }
    }

    // ============ ROUTE WAYPOINTS ============

    /**
     * Add waypoint to route
     */
    public function addWaypoint($routeId, $params)
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin']);

            // Verify route belongs to school
            $routeStmt = $this->db->prepare("SELECT id FROM transport_routes WHERE id = ? AND school_id = ?");
            $routeStmt->execute([$routeId, $this->schoolId]);
            if (!$routeStmt->fetch()) {
                return ['success' => false, 'message' => 'Route not found'];
            }

            $stmt = $this->db->prepare("
                INSERT INTO route_waypoints (
                    route_id, waypoint_order, location_id, arrival_time, departure_time,
                    is_pickup, is_dropoff, expected_students_count
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            ");

            $stmt->execute([
                $routeId,
                $params['waypoint_order'] ?? 1,
                $params['location_id'] ?? null,
                $params['arrival_time'] ?? null,
                $params['departure_time'] ?? null,
                $params['is_pickup'] ?? true,
                $params['is_dropoff'] ?? false,
                $params['expected_students'] ?? 0
            ]);

            return [
                'success' => true,
                'message' => 'Waypoint added successfully',
                'waypoint_id' => $this->db->lastInsertId()
            ];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error adding waypoint: ' . $e->getMessage()];
        }
    }

    /**
     * Get route waypoints
     */
    public function getRouteWaypoints($routeId)
    {
        try {
            $stmt = $this->db->prepare("
                SELECT rw.*, pl.location_name, pl.latitude, pl.longitude, pl.address
                FROM route_waypoints rw
                JOIN pickup_locations pl ON rw.location_id = pl.id
                WHERE rw.route_id = ?
                ORDER BY rw.waypoint_order ASC
            ");

            $stmt->execute([$routeId]);
            return ['success' => true, 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error fetching waypoints: ' . $e->getMessage()];
        }
    }

    // ============ STUDENT ASSIGNMENTS ============

    /**
     * Assign student to transport
     */
    public function assignStudentToTransport($params)
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin']);

            // Check if assignment already exists
            $checkStmt = $this->db->prepare("
                SELECT id FROM transport_assignments
                WHERE school_id = ? AND student_id = ? AND route_id = ? AND assignment_status = 'active'
            ");
            $checkStmt->execute([$this->schoolId, $params['student_id'], $params['route_id']]);
            if ($checkStmt->fetch()) {
                return ['success' => false, 'message' => 'Student already assigned to this route'];
            }

            $stmt = $this->db->prepare("
                INSERT INTO transport_assignments (
                    school_id, student_id, route_id, pickup_location_id, dropoff_location_id,
                    priority_order, assignment_start_date, special_instructions, 
                    allergy_information, medical_notes, backup_contact_name, backup_contact_phone,
                    photo_on_file
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");

            $stmt->execute([
                $this->schoolId,
                $params['student_id'] ?? null,
                $params['route_id'] ?? null,
                $params['pickup_location_id'] ?? null,
                $params['dropoff_location_id'] ?? null,
                $params['priority_order'] ?? 1,
                $params['start_date'] ?? date('Y-m-d'),
                $params['special_instructions'] ?? null,
                $params['allergy_info'] ?? null,
                $params['medical_notes'] ?? null,
                $params['backup_contact_name'] ?? null,
                $params['backup_contact_phone'] ?? null,
                $params['photo_on_file'] ?? false
            ]);

            return [
                'success' => true,
                'message' => 'Student assigned to transport successfully',
                'assignment_id' => $this->db->lastInsertId()
            ];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error assigning student: ' . $e->getMessage()];
        }
    }

    /**
     * Get transport assignments by route
     */
    public function getRouteAssignments($routeId)
    {
        try {
            $stmt = $this->db->prepare("
                SELECT ta.*, u.first_name, u.last_name, u.email, u.phone_number,
                       pl_pickup.location_name as pickup_location,
                       pl_dropoff.location_name as dropoff_location
                FROM transport_assignments ta
                JOIN users u ON ta.student_id = u.id
                LEFT JOIN pickup_locations pl_pickup ON ta.pickup_location_id = pl_pickup.id
                LEFT JOIN pickup_locations pl_dropoff ON ta.dropoff_location_id = pl_dropoff.id
                WHERE ta.route_id = ? AND ta.school_id = ? AND ta.assignment_status = 'active'
                ORDER BY ta.priority_order ASC
            ");

            $stmt->execute([$routeId, $this->schoolId]);
            return ['success' => true, 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error fetching assignments: ' . $e->getMessage()];
        }
    }

    /**
     * Get student's transport assignment
     */
    public function getStudentTransportAssignment($studentId)
    {
        try {
            $stmt = $this->db->prepare("
                SELECT ta.*, tr.route_name, tr.route_type, tr.start_time, tr.end_time,
                       pl_pickup.location_name as pickup_location,
                       pl_dropoff.location_name as dropoff_location,
                       d.user_id as driver_user_id, u_driver.first_name as driver_first_name,
                       u_driver.last_name as driver_last_name, u_driver.phone_number as driver_phone
                FROM transport_assignments ta
                JOIN transport_routes tr ON ta.route_id = tr.id
                LEFT JOIN pickup_locations pl_pickup ON ta.pickup_location_id = pl_pickup.id
                LEFT JOIN pickup_locations pl_dropoff ON ta.dropoff_location_id = pl_dropoff.id
                LEFT JOIN transport_schedules ts ON tr.id = ts.route_id
                LEFT JOIN drivers d ON ts.driver_id = d.id
                LEFT JOIN users u_driver ON d.user_id = u_driver.id
                WHERE ta.student_id = ? AND ta.school_id = ? AND ta.assignment_status = 'active'
                LIMIT 1
            ");

            $stmt->execute([$studentId, $this->schoolId]);
            $assignment = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$assignment) {
                return ['success' => false, 'message' => 'No active transport assignment found'];
            }

            return ['success' => true, 'data' => $assignment];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error fetching assignment: ' . $e->getMessage()];
        }
    }

    /**
     * Update student assignment
     */
    public function updateStudentAssignment($assignmentId, $params)
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin']);

            $updateFields = [];
            $values = [];

            if (isset($params['pickup_location_id'])) {
                $updateFields[] = 'pickup_location_id = ?';
                $values[] = $params['pickup_location_id'];
            }
            if (isset($params['dropoff_location_id'])) {
                $updateFields[] = 'dropoff_location_id = ?';
                $values[] = $params['dropoff_location_id'];
            }
            if (isset($params['special_instructions'])) {
                $updateFields[] = 'special_instructions = ?';
                $values[] = $params['special_instructions'];
            }
            if (isset($params['allergy_info'])) {
                $updateFields[] = 'allergy_information = ?';
                $values[] = $params['allergy_info'];
            }

            $updateFields[] = 'updated_at = NOW()';
            $values[] = $assignmentId;
            $values[] = $this->schoolId;

            if (count($updateFields) <= 1) {
                return ['success' => false, 'message' => 'No fields to update'];
            }

            $stmt = $this->db->prepare("
                UPDATE transport_assignments
                SET " . implode(', ', $updateFields) . "
                WHERE id = ? AND school_id = ?
            ");

            $stmt->execute($values);

            return ['success' => true, 'message' => 'Assignment updated successfully'];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error updating assignment: ' . $e->getMessage()];
        }
    }

    // ============ PICKUP/DROPOFF TRACKING ============

    /**
     * Log pickup event
     */
    public function logPickup($params)
    {
        try {
            // Driver only - verify assignment
            $driverStmt = $this->db->prepare("SELECT id FROM drivers WHERE user_id = ?");
            $driverStmt->execute([$this->userId]);
            $driver = $driverStmt->fetch();

            if (!$driver) {
                return ['success' => false, 'message' => 'Driver profile not found'];
            }

            $stmt = $this->db->prepare("
                INSERT INTO pickup_dropoff_logs (
                    school_id, schedule_id, driver_id, student_id, vehicle_id,
                    event_type, pickup_location_id, gps_latitude, gps_longitude,
                    gps_accuracy, photo_proof_path, notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");

            $stmt->execute([
                $this->schoolId,
                $params['schedule_id'] ?? null,
                $driver['id'],
                $params['student_id'] ?? null,
                $params['vehicle_id'] ?? null,
                'student_picked_up',
                $params['location_id'] ?? null,
                $params['latitude'] ?? null,
                $params['longitude'] ?? null,
                $params['gps_accuracy'] ?? null,
                $params['photo_path'] ?? null,
                $params['notes'] ?? null
            ]);

            return [
                'success' => true,
                'message' => 'Pickup logged successfully',
                'log_id' => $this->db->lastInsertId()
            ];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error logging pickup: ' . $e->getMessage()];
        }
    }

    /**
     * Log dropoff event
     */
    public function logDropoff($params)
    {
        try {
            $driverStmt = $this->db->prepare("SELECT id FROM drivers WHERE user_id = ?");
            $driverStmt->execute([$this->userId]);
            $driver = $driverStmt->fetch();

            if (!$driver) {
                return ['success' => false, 'message' => 'Driver profile not found'];
            }

            $stmt = $this->db->prepare("
                INSERT INTO pickup_dropoff_logs (
                    school_id, schedule_id, driver_id, student_id, vehicle_id,
                    event_type, dropoff_location_id, gps_latitude, gps_longitude,
                    gps_accuracy, photo_proof_path, notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");

            $stmt->execute([
                $this->schoolId,
                $params['schedule_id'] ?? null,
                $driver['id'],
                $params['student_id'] ?? null,
                $params['vehicle_id'] ?? null,
                'student_dropped_off',
                $params['location_id'] ?? null,
                $params['latitude'] ?? null,
                $params['longitude'] ?? null,
                $params['gps_accuracy'] ?? null,
                $params['photo_path'] ?? null,
                $params['notes'] ?? null
            ]);

            return [
                'success' => true,
                'message' => 'Dropoff logged successfully',
                'log_id' => $this->db->lastInsertId()
            ];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error logging dropoff: ' . $e->getMessage()];
        }
    }

    /**
     * Get pickup/dropoff logs for verification
     */
    public function getPickupDropoffLogs($params)
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin', 'teacher']);

            $whereConditions = ['school_id = ?'];
            $values = [$this->schoolId];

            if (isset($params['schedule_id'])) {
                $whereConditions[] = 'schedule_id = ?';
                $values[] = $params['schedule_id'];
            }
            if (isset($params['driver_id'])) {
                $whereConditions[] = 'driver_id = ?';
                $values[] = $params['driver_id'];
            }
            if (isset($params['student_id'])) {
                $whereConditions[] = 'student_id = ?';
                $values[] = $params['student_id'];
            }
            if (isset($params['date'])) {
                $whereConditions[] = 'DATE(event_timestamp) = ?';
                $values[] = $params['date'];
            }

            $stmt = $this->db->prepare("
                SELECT pdl.*, u_student.first_name as student_first_name, u_student.last_name as student_last_name,
                       u_driver.first_name as driver_first_name, u_driver.last_name as driver_last_name
                FROM pickup_dropoff_logs pdl
                JOIN users u_student ON pdl.student_id = u_student.id
                JOIN drivers d ON pdl.driver_id = d.id
                JOIN users u_driver ON d.user_id = u_driver.id
                WHERE " . implode(' AND ', $whereConditions) . "
                ORDER BY pdl.event_timestamp DESC
            ");

            $stmt->execute($values);
            return ['success' => true, 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error fetching logs: ' . $e->getMessage()];
        }
    }

    // ============ SCHEDULES ============

    /**
     * Create transport schedule
     */
    public function createSchedule($params)
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin']);

            $stmt = $this->db->prepare("
                INSERT INTO transport_schedules (
                    school_id, route_id, driver_id, vehicle_id, schedule_date,
                    day_of_week, is_recurring, start_date, end_date, start_time,
                    end_time, status, notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");

            $stmt->execute([
                $this->schoolId,
                $params['route_id'] ?? null,
                $params['driver_id'] ?? null,
                $params['vehicle_id'] ?? null,
                $params['schedule_date'] ?? date('Y-m-d'),
                $params['day_of_week'] ?? null,
                $params['is_recurring'] ?? false,
                $params['start_date'] ?? date('Y-m-d'),
                $params['end_date'] ?? null,
                $params['start_time'] ?? null,
                $params['end_time'] ?? null,
                'scheduled',
                $params['notes'] ?? null
            ]);

            return [
                'success' => true,
                'message' => 'Schedule created successfully',
                'schedule_id' => $this->db->lastInsertId()
            ];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error creating schedule: ' . $e->getMessage()];
        }
    }

    /**
     * Get today's schedules
     */
    public function getTodaySchedules()
    {
        try {
            $stmt = $this->db->prepare("
                SELECT ts.*, tr.route_name, tr.route_type,
                       d.user_id as driver_user_id, u_driver.first_name as driver_first_name,
                       u_driver.last_name as driver_last_name, u_driver.phone_number as driver_phone,
                       tv.registration_number as vehicle_reg, tv.model as vehicle_model,
                       COUNT(DISTINCT ta.student_id) as assigned_students
                FROM transport_schedules ts
                JOIN transport_routes tr ON ts.route_id = tr.id
                LEFT JOIN drivers d ON ts.driver_id = d.id
                LEFT JOIN users u_driver ON d.user_id = u_driver.id
                LEFT JOIN transport_vehicles tv ON ts.vehicle_id = tv.id
                LEFT JOIN transport_assignments ta ON tr.id = ta.route_id
                WHERE ts.school_id = ? AND ts.schedule_date = CURDATE()
                GROUP BY ts.id
                ORDER BY ts.start_time ASC
            ");

            $stmt->execute([$this->schoolId]);
            return ['success' => true, 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error fetching schedules: ' . $e->getMessage()];
        }
    }
}
