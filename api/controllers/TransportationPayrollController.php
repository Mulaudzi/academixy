<?php

namespace App\Controllers;

use App\Config\Database;
use App\Middleware\RBACMiddleware;
use PDO;
use Exception;

/**
 * Transportation-specific Payroll Management
 * Handles driver payroll with trip-based calculations, bonuses, and allowances
 */
class TransportationPayrollController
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

    // ============ DRIVER PAYROLL CALCULATION ============

    /**
     * Calculate driver payroll for a period based on trips and performance
     */
    public function calculateDriverPayroll($driverId, $month, $year)
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin', 'accountant']);

            // Get driver details
            $driverStmt = $this->db->prepare("
                SELECT pe.*, d.id as driver_id, d.years_experience,
                       u.first_name, u.last_name
                FROM payroll_employees pe
                JOIN drivers d ON pe.user_id = (SELECT user_id FROM drivers WHERE id = pe.user_id)
                WHERE pe.user_id = ? AND pe.school_id = ?
            ");
            $driverStmt->execute([$driverId, $this->schoolId]);
            $driver = $driverStmt->fetch();

            if (!$driver || $driver['employee_type'] !== 'driver') {
                return ['success' => false, 'message' => 'Invalid driver'];
            }

            // Count completed trips
            $tripsStmt = $this->db->prepare("
                SELECT COUNT(*) as trip_count, SUM(total_distance_km) as distance,
                       SUM(fuel_consumed_liters) as fuel
                FROM driver_trips
                WHERE driver_id = ? AND MONTH(trip_start_time) = ? AND YEAR(trip_start_time) = ?
                    AND trip_status = 'completed'
            ");
            $tripsStmt->execute([$driverId, $month, $year]);
            $trips = $tripsStmt->fetch();

            // Get performance metrics
            $perfStmt = $this->db->prepare("
                SELECT dpm.* FROM driver_performance_metrics dpm
                WHERE dpm.driver_id = ?
            ");
            $perfStmt->execute([$driverId]);
            $performance = $perfStmt->fetch();

            // Get incidents last month
            $incidentsStmt = $this->db->prepare("
                SELECT COUNT(*) as incident_count FROM driver_incidents
                WHERE driver_id = ? AND MONTH(incident_date) = ? AND YEAR(incident_date) = ?
            ");
            $incidentsStmt->execute([$driverId, $month, $year]);
            $incidents = $incidentsStmt->fetch();

            // Calculate payroll components
            $baseSalary = $driver['base_salary'] ?? 0;
            $tripsCompleted = $trips['trip_count'] ?? 0;
            $distanceTraveled = $trips['distance'] ?? 0;
            $fuelConsumed = $trips['fuel'] ?? 0;

            // Trip-based bonus (e.g., R50 per trip)
            $tripBonus = $tripsCompleted * 50;

            // Performance bonus (on-time percentage)
            $onTimePercentage = $performance['on_time_percentage'] ?? 100;
            $performanceBonus = ($onTimePercentage / 100) * 500; // Max R500

            // Safety bonus (no incidents = R200)
            $safetyBonus = ($incidents['incident_count'] == 0) ? 200 : max(0, 200 - ($incidents['incident_count'] * 50));

            // Distance allowance (R5 per km)
            $distanceAllowance = $distanceTraveled * 5;

            // Fuel allowance
            $fuelAllowance = $fuelConsumed * 10; // R10 per liter

            // Attendance bonus (all days worked = R300)
            $attendanceBonus = 300;

            // Uniform/Equipment allowance
            $uniformAllowance = 100;

            // Mobile allowance for communication
            $mobileAllowance = 150;

            // Calculate totals
            $totalAllowances = $distanceAllowance + $fuelAllowance + $uniformAllowance + $mobileAllowance;
            $totalBonuses = $tripBonus + $performanceBonus + $safetyBonus + $attendanceBonus;
            $grossSalary = $baseSalary + $totalAllowances + $totalBonuses;

            return [
                'success' => true,
                'driver_name' => "{$driver['first_name']} {$driver['last_name']}",
                'period' => "$month/$year",
                'breakdown' => [
                    'base_salary' => $baseSalary,
                    'allowances' => [
                        'distance' => ['amount' => $distanceAllowance, 'km' => $distanceTraveled],
                        'fuel' => ['amount' => $fuelAllowance, 'liters' => $fuelConsumed],
                        'uniform' => $uniformAllowance,
                        'mobile' => $mobileAllowance,
                        'total' => $totalAllowances
                    ],
                    'bonuses' => [
                        'trips' => ['amount' => $tripBonus, 'trips' => $tripsCompleted],
                        'performance' => ['amount' => $performanceBonus, 'on_time_percentage' => $onTimePercentage],
                        'safety' => ['amount' => $safetyBonus, 'incidents' => $incidents['incident_count']],
                        'attendance' => $attendanceBonus,
                        'total' => $totalBonuses
                    ],
                    'gross_salary' => $grossSalary
                ]
            ];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error calculating payroll: ' . $e->getMessage()];
        }
    }

    /**
     * Calculate all drivers' payroll for a month
     */
    public function calculateAllDriversPayroll($month, $year)
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin', 'accountant']);

            // Get all active drivers
            $driversStmt = $this->db->prepare("
                SELECT d.id FROM drivers d
                WHERE d.school_id = ? AND d.employment_status = 'active'
            ");
            $driversStmt->execute([$this->schoolId]);
            $drivers = $driversStmt->fetchAll(PDO::FETCH_COLUMN);

            $results = [];
            foreach ($drivers as $driverId) {
                $calc = $this->calculateDriverPayroll($driverId, $month, $year);
                if ($calc['success']) {
                    $results[] = $calc;
                }
            }

            return [
                'success' => true,
                'message' => 'Payroll calculated for ' . count($results) . ' drivers',
                'drivers' => $results
            ];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error: ' . $e->getMessage()];
        }
    }

    /**
     * Apply calculated payroll to payroll_entries
     */
    public function applyCalculatedPayroll($driverId, $entryId, $month, $year)
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin', 'accountant']);

            $calculation = $this->calculateDriverPayroll($driverId, $month, $year);

            if (!$calculation['success']) {
                return $calculation;
            }

            $breakdown = $calculation['breakdown'];

            // Update payroll entry
            $stmt = $this->db->prepare("
                UPDATE payroll_entries
                SET base_salary = ?,
                    allowances = ?,
                    bonus_amount = ?,
                    gross_salary = ?
                WHERE id = ? AND school_id = ?
            ");

            $stmt->execute([
                $breakdown['base_salary'],
                $breakdown['allowances']['total'],
                $breakdown['bonuses']['total'],
                $breakdown['gross_salary'],
                $entryId,
                $this->schoolId
            ]);

            // Create driver payroll details
            $detailsStmt = $this->db->prepare("
                INSERT INTO driver_payroll_details (
                    payroll_entry_id, driver_id, trips_completed, distance_traveled_km,
                    fuel_allowance, performance_bonus, safety_bonus,
                    attendance_bonus, vehicle_maintenance_allowance,
                    uniform_allowance, mobile_allowance
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ");

            $detailsStmt->execute([
                $entryId,
                $driverId,
                $breakdown['bonuses']['trips']['trips'],
                $breakdown['allowances']['distance']['km'],
                $breakdown['allowances']['fuel']['amount'],
                $breakdown['bonuses']['performance']['amount'],
                $breakdown['bonuses']['safety']['amount'],
                $breakdown['bonuses']['attendance'],
                0, // vehicle maintenance - can be added separately
                $breakdown['allowances']['uniform'],
                $breakdown['allowances']['mobile']
            ]);

            return ['success' => true, 'message' => 'Payroll applied successfully'];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error applying payroll: ' . $e->getMessage()];
        }
    }

    // ============ DRIVER PAYROLL REPORTS ============

    /**
     * Get driver payroll for month
     */
    public function getDriverPayroll($driverId, $month, $year)
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin', 'accountant', 'driver']);

            // If driver, only allow viewing own payroll
            if ($this->userRole === 'driver') {
                $ownDriverStmt = $this->db->prepare("SELECT id FROM drivers WHERE user_id = ?");
                $ownDriverStmt->execute([$this->userId]);
                $ownDriver = $ownDriverStmt->fetch();
                if (!$ownDriver || $ownDriver['id'] != $driverId) {
                    return ['success' => false, 'message' => 'Unauthorized'];
                }
            }

            $stmt = $this->db->prepare("
                SELECT pe.*, dpd.*,
                       d.id as driver_id, u.first_name, u.last_name, u.email
                FROM payroll_entries pe
                JOIN driver_payroll_details dpd ON pe.id = dpd.payroll_entry_id
                JOIN payroll_employees pee ON pe.payroll_employee_id = pee.id
                JOIN drivers d ON pee.user_id = d.user_id
                JOIN users u ON pee.user_id = u.id
                WHERE d.id = ? AND pe.payment_month = ? AND pe.payment_year = ? AND pe.school_id = ?
            ");

            $stmt->execute([$driverId, $month, $year, $this->schoolId]);
            $payroll = $stmt->fetch(PDO::FETCH_ASSOC);

            if (!$payroll) {
                return ['success' => false, 'message' => 'No payroll entry found'];
            }

            return ['success' => true, 'data' => $payroll];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error fetching payroll: ' . $e->getMessage()];
        }
    }

    /**
     * Get driver payroll summary
     */
    public function getDriverPayrollSummary($month, $year)
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin', 'accountant']);

            $stmt = $this->db->prepare("
                SELECT 
                    u.first_name, u.last_name, u.phone_number,
                    pe.base_salary, pe.allowances, pe.bonus_amount, pe.gross_salary,
                    pe.net_salary, pe.payment_status,
                    dpd.trips_completed, dpd.distance_traveled_km,
                    dpd.performance_bonus, dpd.safety_bonus
                FROM payroll_entries pe
                JOIN payroll_employees pee ON pe.payroll_employee_id = pee.id
                JOIN users u ON pee.user_id = u.id
                LEFT JOIN driver_payroll_details dpd ON pe.id = dpd.payroll_entry_id
                WHERE pee.school_id = ? AND pee.employee_type = 'driver'
                    AND pe.payment_month = ? AND pe.payment_year = ?
                ORDER BY u.last_name, u.first_name
            ");

            $stmt->execute([$this->schoolId, $month, $year]);
            return ['success' => true, 'data' => $stmt->fetchAll(PDO::FETCH_ASSOC)];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error fetching summary: ' . $e->getMessage()];
        }
    }

    /**
     * Generate driver payroll export (CSV/PDF)
     */
    public function exportDriverPayroll($month, $year, $format = 'csv')
    {
        try {
            RBACMiddleware::authorize(['admin', 'super_admin', 'accountant']);

            $data = $this->getDriverPayrollSummary($month, $year);

            if (!$data['success']) {
                return $data;
            }

            if ($format === 'csv') {
                return $this->generateCSV($data['data'], "driver_payroll_${month}_${year}.csv");
            } else if ($format === 'json') {
                return ['success' => true, 'data' => $data['data'], 'format' => 'json'];
            }

            return ['success' => false, 'message' => 'Unsupported format'];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error exporting payroll: ' . $e->getMessage()];
        }
    }

    /**
     * Generate CSV file
     */
    private function generateCSV($data, $filename)
    {
        try {
            $csv = "First Name,Last Name,Phone,Base Salary,Allowances,Bonus,Gross,Net,Status,Trips,Distance,Perf Bonus,Safety Bonus\n";

            foreach ($data as $row) {
                $csv .= "{$row['first_name']},{$row['last_name']},{$row['phone_number']},";
                $csv .= "{$row['base_salary']},{$row['allowances']},{$row['bonus_amount']},";
                $csv .= "{$row['gross_salary']},{$row['net_salary']},{$row['payment_status']},";
                $csv .= "{$row['trips_completed']},{$row['distance_traveled_km']},";
                $csv .= "{$row['performance_bonus']},{$row['safety_bonus']}\n";
            }

            return [
                'success' => true,
                'csv' => $csv,
                'filename' => $filename
            ];
        } catch (Exception $e) {
            return ['success' => false, 'message' => 'Error generating CSV: ' . $e->getMessage()];
        }
    }
}
