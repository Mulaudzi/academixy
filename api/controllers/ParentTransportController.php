<?php

namespace App\Controllers;

use App\Config\Database;
use App\Middleware\RBACMiddleware;
use PDO;
use Exception;

class ParentTransportController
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

    // ============ PARENT TRANSPORT REQUESTS ============

    /**
     * Create parent transport request ("do not pick up today" or other requests)
     */
    public function createTransportRequest($params)
    {
        try {
            RBACMiddleware::authorize(['parent', 'admin', 'super_admin']);

            // If parent, ensure they're requesting for their own child
            if ($this->userRole === 'parent') {
                $childStmt = $this->db->prepare("
                    SELECT id FROM users
                    WHERE id = ? AND parent_id = ? AND school_id = ?
                ");
                $childStmt->execute([$params['student_id'] ?? null, $this->userId, $this->schoolId]);
                if (!$childStmt->fetch()) {
                    return ['success' => false, 'message' => 'Unauthorized - not parent of this student'];
                }
            }

            // Get active transport assignment
            $assignmentStmt = $this->db->prepare("
                SELECT id, route_id FROM transport_assignments
                WHERE student_id = ? AND school_id = ? AND assignment_status = 'active'
                LIMIT 1
            ");
            $assignmentStmt->execute([$params['student_id'], $this->schoolId]);
            $assignment = $assignmentStmt->fetch();

            if (!$assignment) {
                return ['success' => false, 'message' => 'No active transport assignment found'];
            }

            // Calculate expiry time (by default, until end of school day or specified time)
            $expiryTime = $params['expiry_time'] ?? date('Y-m-d 16:00:00');

            $stmt = $this->db->prepare("
                INSERT INTO parent_transport_requests (
                    school_id, student_id, parent_id, transport_assignment_id,
                    request_type, request_date, request_start_time, request_end_time,
                    reason, request_status, expiry_date, is_recurring, recurring_days
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");

            $stmt->execute([
                $this->schoolId,
                $params['student_id'],
                $this->userRole === 'parent' ? $this->userId : ($params['parent_id'] ?? null),
                $assignment['id'],
                $params['request_type'] ?? 'no_pickup_today',
                $params['request_date'] ?? date('Y-m-d'),
                $params['request_start_time'] ?? date('Y-m-d H:i:s'),
                $params['request_end_time'] ?? $expiryTime,
                $params['reason'] ?? null,
                'pending',
                $expiryTime,
                $params['is_recurring'] ?? false,
                $params['recurring_days'] ? json_encode($params['recurring_days']) : null
            ]);

            $requestId = $this->db->lastInsertId();

            // Send notification to driver
            $this->notifyDriverAboutRequest($requestId, $assignment['route_id']);

            return [
                'success' => true,
                'message' => 'Transport request created successfully',
                'request_id' => $requestId
            ];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error creating request: ' . $e->getMessage()];
        }
    }

    /**
     * Get parent's transport requests
     */
    public function getParentTransportRequests()
    {
        try {
            RBACMiddleware::authorize(['parent', 'admin', 'super_admin']);

            $parentId = $this->userRole === 'parent' ? $this->userId : null;

            if (!$parentId) {
                return ['success' => false, 'message' => 'Not a parent user'];
            }

            $stmt = $this->db->prepare("
                SELECT ptr.*, u_student.first_name as student_first_name,
                       u_student.last_name as student_last_name,
                       tr.route_name,
                       u_driver.first_name as driver_first_name,
                       u_driver.last_name as driver_last_name
                FROM parent_transport_requests ptr
                JOIN users u_student ON ptr.student_id = u_student.id
                LEFT JOIN transport_assignments ta ON ptr.transport_assignment_id = ta.id
                LEFT JOIN transport_routes tr ON ta.route_id = tr.id
                LEFT JOIN transport_schedules ts ON tr.id = ts.route_id
                LEFT JOIN drivers d ON ts.driver_id = d.id
                LEFT JOIN users u_driver ON d.user_id = u_driver.id
                WHERE ptr.parent_id = ? AND ptr.school_id = ?
                ORDER BY ptr.created_at DESC
            ");

            $stmt->execute([$parentId, $this->schoolId]);
            return ['success' => true, 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error fetching requests: ' . $e->getMessage()];
        }
    }

    /**
     * Cancel parent transport request
     */
    public function cancelTransportRequest($requestId)
    {
        try {
            // Verify ownership
            $requestStmt = $this->db->prepare("
                SELECT parent_id, school_id FROM parent_transport_requests WHERE id = ?
            ");
            $requestStmt->execute([$requestId]);
            $request = $requestStmt->fetch();

            if (!$request) {
                return ['success' => false, 'message' => 'Request not found'];
            }

            if ($this->userRole === 'parent' && $request['parent_id'] !== $this->userId) {
                return ['success' => false, 'message' => 'Unauthorized'];
            }

            $stmt = $this->db->prepare("
                UPDATE parent_transport_requests
                SET request_status = 'cancelled'
                WHERE id = ?
            ");

            $stmt->execute([$requestId]);

            return ['success' => true, 'message' => 'Request cancelled successfully'];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error cancelling request: ' . $e->getMessage()];
        }
    }

    /**
     * Get outstanding requests for driver
     */
    public function getDriverPendingRequests()
    {
        try {
            RBACMiddleware::authorize(['driver']);

            $driverStmt = $this->db->prepare("SELECT id FROM drivers WHERE user_id = ?");
            $driverStmt->execute([$this->userId]);
            $driver = $driverStmt->fetch();

            if (!$driver) {
                return ['success' => false, 'message' => 'Driver profile not found'];
            }

            $stmt = $this->db->prepare("
                SELECT ptr.*, u_student.first_name as student_first_name,
                       u_student.last_name as student_last_name,
                       u_parent.first_name as parent_first_name,
                       u_parent.last_name as parent_last_name,
                       u_parent.phone_number as parent_phone,
                       tr.route_name
                FROM parent_transport_requests ptr
                JOIN users u_student ON ptr.student_id = u_student.id
                JOIN users u_parent ON ptr.parent_id = u_parent.id
                JOIN transport_assignments ta ON ptr.transport_assignment_id = ta.id
                JOIN transport_routes tr ON ta.route_id = tr.id
                JOIN transport_schedules ts ON tr.id = ts.route_id
                WHERE ts.driver_id = ? AND ptr.school_id = ?
                    AND ptr.request_status IN ('pending', 'approved')
                    AND (ptr.expiry_date IS NULL OR ptr.expiry_date >= NOW())
                    AND DATE(ptr.request_date) = CURDATE()
                ORDER BY ptr.created_at DESC
            ");

            $stmt->execute([$driver['id'], $this->schoolId]);
            return ['success' => true, 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error fetching requests: ' . $e->getMessage()];
        }
    }

    /**
     * Driver acknowledges parent request
     */
    public function acknowledgeRequest($requestId)
    {
        try {
            RBACMiddleware::authorize(['driver']);

            $stmt = $this->db->prepare("
                UPDATE parent_transport_requests
                SET driver_acknowledged = TRUE, driver_acknowledged_at = NOW()
                WHERE id = ?
            ");

            $stmt->execute([$requestId]);

            return ['success' => true, 'message' => 'Request acknowledged'];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error acknowledging request: ' . $e->getMessage()];
        }
    }

    // ============ PARENT TRANSPORT CONFIRMATIONS ============

    /**
     * Parent confirms child is ready for pickup
     */
    public function confirmChildReady($params)
    {
        try {
            RBACMiddleware::authorize(['parent', 'admin', 'super_admin']);

            if ($this->userRole === 'parent') {
                // Verify child belongs to parent
                $childStmt = $this->db->prepare("
                    SELECT id FROM users
                    WHERE id = ? AND parent_id = ? AND school_id = ?
                ");
                $childStmt->execute([$params['student_id'] ?? null, $this->userId, $this->schoolId]);
                if (!$childStmt->fetch()) {
                    return ['success' => false, 'message' => 'Unauthorized'];
                }
            }

            // Get active assignment
            $assignmentStmt = $this->db->prepare("
                SELECT id FROM transport_assignments
                WHERE student_id = ? AND school_id = ? AND assignment_status = 'active'
                LIMIT 1
            ");
            $assignmentStmt->execute([$params['student_id'], $this->schoolId]);
            $assignment = $assignmentStmt->fetch();

            if (!$assignment) {
                return ['success' => false, 'message' => 'No active assignment found'];
            }

            $stmt = $this->db->prepare("
                INSERT INTO parent_transport_confirmations (
                    school_id, student_id, parent_id, transport_assignment_id,
                    schedule_id, confirmation_date, status, parent_notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    status = VALUES(status),
                    parent_notes = VALUES(parent_notes),
                    confirmation_time = NOW()
            ");

            $stmt->execute([
                $this->schoolId,
                $params['student_id'],
                $this->userRole === 'parent' ? $this->userId : ($params['parent_id'] ?? null),
                $assignment['id'],
                $params['schedule_id'] ?? null,
                date('Y-m-d'),
                $params['status'] ?? 'confirmed_ready',
                $params['notes'] ?? null
            ]);

            return ['success' => true, 'message' => 'Confirmation recorded successfully'];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error recording confirmation: ' . $e->getMessage()];
        }
    }

    /**
     * Get parent's transport confirmations
     */
    public function getTransportConfirmations()
    {
        try {
            RBACMiddleware::authorize(['parent']);

            $stmt = $this->db->prepare("
                SELECT ptc.*, u_student.first_name as student_first_name,
                       u_student.last_name as student_last_name,
                       tr.route_name, tr.start_time, tr.end_time
                FROM parent_transport_confirmations ptc
                JOIN users u_student ON ptc.student_id = u_student.id
                JOIN transport_assignments ta ON ptc.transport_assignment_id = ta.id
                JOIN transport_routes tr ON ta.route_id = tr.id
                WHERE ptc.parent_id = ? AND ptc.school_id = ?
                ORDER BY ptc.confirmation_date DESC
            ");

            $stmt->execute([$this->userId, $this->schoolId]);
            return ['success' => true, 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error fetching confirmations: ' . $e->getMessage()];
        }
    }

    // ============ PARENT TRANSPORT VIEW ============

    /**
     * Get children's transport information for parent
     */
    public function getChildrenTransportInfo()
    {
        try {
            RBACMiddleware::authorize(['parent']);

            $stmt = $this->db->prepare("
                SELECT ta.*, u_student.first_name, u_student.last_name, u_student.id_number,
                       tr.route_name, tr.route_type, tr.start_time, tr.end_time,
                       pl_pickup.location_name as pickup_location,
                       pl_dropoff.location_name as dropoff_location,
                       d.user_id as driver_user_id, u_driver.first_name as driver_first_name,
                       u_driver.last_name as driver_last_name, u_driver.phone_number as driver_phone,
                       tv.registration_number as vehicle_reg, tv.model, tv.color,
                       ts.schedule_date, ts.status as schedule_status
                FROM transport_assignments ta
                JOIN users u_student ON ta.student_id = u_student.id
                JOIN transport_routes tr ON ta.route_id = tr.id
                LEFT JOIN pickup_locations pl_pickup ON ta.pickup_location_id = pl_pickup.id
                LEFT JOIN pickup_locations pl_dropoff ON ta.dropoff_location_id = pl_dropoff.id
                LEFT JOIN transport_schedules ts ON tr.id = ts.route_id AND ts.schedule_date = CURDATE()
                LEFT JOIN drivers d ON ts.driver_id = d.id
                LEFT JOIN users u_driver ON d.user_id = u_driver.id
                LEFT JOIN transport_vehicles tv ON ts.vehicle_id = tv.id
                WHERE u_student.parent_id = ? AND u_student.school_id = ?
                    AND ta.assignment_status = 'active'
            ");

            $stmt->execute([$this->userId, $this->schoolId]);
            $children = $stmt->fetchAll(PDO::FETCH_ASSOC);

            // For each child, get today's confirmation status
            foreach ($children as &$child) {
                $confirmStmt = $this->db->prepare("
                    SELECT status, parent_notes FROM parent_transport_confirmations
                    WHERE student_id = ? AND confirmation_date = CURDATE()
                ");
                $confirmStmt->execute([$child['student_id']]);
                $child['today_confirmation'] = $confirmStmt->fetch(PDO::FETCH_ASSOC);

                // Get today's pending requests
                $requestStmt = $this->db->prepare("
                    SELECT * FROM parent_transport_requests
                    WHERE student_id = ? AND request_date = CURDATE()
                        AND request_status IN ('pending', 'approved')
                        AND (expiry_date IS NULL OR expiry_date >= NOW())
                ");
                $requestStmt->execute([$child['student_id']]);
                $child['today_requests'] = $requestStmt->fetchAll(PDO::FETCH_ASSOC);
            }

            return ['success' => true, 'data' => $children];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error fetching transport info: ' . $e->getMessage()];
        }
    }

    // ============ NOTIFICATIONS ============

    /**
     * Notify driver about parent request
     */
    private function notifyDriverAboutRequest($requestId, $routeId)
    {
        try {
            // Get driver for this route
            $driverStmt = $this->db->prepare("
                SELECT DISTINCT d.user_id, u.phone_number, u.email
                FROM transport_schedules ts
                JOIN drivers d ON ts.driver_id = d.id
                JOIN users u ON d.user_id = u.id
                WHERE ts.route_id = ? AND ts.schedule_date = CURDATE()
                LIMIT 1
            ");
            $driverStmt->execute([$routeId]);
            $driver = $driverStmt->fetch(PDO::FETCH_ASSOC);

            if ($driver) {
                // Get request details
                $requestStmt = $this->db->prepare("
                    SELECT ptr.*, u_student.first_name, u_student.last_name,
                           u_parent.phone_number
                    FROM parent_transport_requests ptr
                    JOIN users u_student ON ptr.student_id = u_student.id
                    JOIN users u_parent ON ptr.parent_id = u_parent.id
                    WHERE ptr.id = ?
                ");
                $requestStmt->execute([$requestId]);
                $request = $requestStmt->fetch(PDO::FETCH_ASSOC);

                // Send SMS notification
                if ($driver['phone_number'] && $request) {
                    $message = "Transport Alert: {$request['first_name']} {$request['last_name']} " .
                               "- {$request['request_type']}. " .
                               "Parent: {$request['phone_number']}";
                    // TODO: Integrate SMS service
                }
            }
        } catch (Exception $e) {
            // Log but don't fail operation
            error_log('Error notifying driver: ' . $e->getMessage());
        }
    }

    /**
     * Send pickup notification to parent
     */
    public function sendPickupNotification($studentId, $eventType = 'picked_up')
    {
        try {
            // Get student and parent
            $stmt = $this->db->prepare("
                SELECT u_student.id, u_student.first_name as student_first_name,
                       u_parent.phone_number, u_parent.email
                FROM users u_student
                JOIN users u_parent ON u_student.parent_id = u_parent.id
                WHERE u_student.id = ?
            ");
            $stmt->execute([$studentId]);
            $info = $stmt->fetch();

            if ($info && $info['phone_number']) {
                $message = $eventType === 'picked_up'
                    ? "{$info['student_first_name']} has been picked up by transport."
                    : "{$info['student_first_name']} has been dropped off at their destination.";

                // TODO: Integrate SMS service
            }
        } catch (Exception $e) {
            error_log('Error sending notification: ' . $e->getMessage());
        }
    }
}
