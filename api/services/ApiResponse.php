<?php

/**
 * ApiResponse.php
 * 
 * Universal response wrapper that:
 * - Converts all IDs to codes for frontend responses
 * - Validates requests coming from frontend
 * - Provides consistent response formatting
 * - Handles pagination
 */

require_once __DIR__ . '/../services/IdentifierService.php';

class ApiResponse {
    private static $instance;
    private $identifierService;

    public function __construct() {
        $this->identifierService = new IdentifierService();
    }

    /**
     * Get singleton instance
     */
    private static function getInstance() {
        if (self::$instance === null) {
            self::$instance = new self();
        }
        return self::$instance;
    }

    /**
     * Static wrap method - wraps data in a success response
     * Can be used as: ApiResponse::wrap($data) or ApiResponse::wrap($data, $message)
     */
    public static function wrap($data, $messageOrTableName = null, $status = null) {
        if(is_int($status)&&$status>=200&&$status<300)http_response_code($status);
        // If second param looks like a message (starts with capital letter or contains spaces), treat as message
        $isMessage = is_string($messageOrTableName) && (ctype_upper($messageOrTableName[0]) || strpos($messageOrTableName, ' ') !== false);
        
        if ($isMessage) {
            // Called as: ApiResponse::wrap($data, "message")
            return self::success($data, $messageOrTableName);
        } else {
            // Called as: ApiResponse::wrap($data, $tableName)
            // Wrap the data with the table name, then wrap in success response
            $wrappedData = self::getInstance()->wrapData($data, $messageOrTableName);
            return self::success($wrappedData, 'Success');
        }
    }

    /**
     * Wrap a response to replace IDs with codes
     * Works for both single records and arrays
     */
    public function wrapData($data, $tableName = null) {
        if (is_array($data)) {
            if ($this->isList($data)) {
                // Array of records
                foreach ($data as &$record) {
                    if (is_array($record)) {
                        $record = $this->convertRecord($record, $tableName);
                    }
                }
            } else {
                // Single record
                $data = $this->convertRecord($data, $tableName);
            }
        }
        return $data;
    }

    /**
     * Convert a single record, replacing IDs with codes
     */
    private function convertRecord($record, $tableName = null) {
        if (!is_array($record) || !isset($record['id'])) {
            return $record;
        }

        // If table name provided, add the code column
        if ($tableName) {
            $codeColumn = $this->getCodeColumnName($tableName);
            $code = $this->identifierService->getCodeById($tableName, $record['id']);
            if ($code) {
                $record[$codeColumn] = $code;
            }
        }

        // Convert all foreign key references to codes
        $record = $this->convertForeignKeys($record);

        return $record;
    }

    /**
     * Convert all foreign key IDs to their codes in a record
     */
    private function convertForeignKeys($record) {
        $foreignKeyMappings = [
            'user_id' => 'users',
            'school_id' => 'schools',
            'student_id' => 'students',
            'teacher_id' => 'teachers',
            'parent_id' => 'parents',
            'staff_id' => 'staff',
            'class_id' => 'classes',
            'subject_id' => 'subjects',
            'invoice_id' => 'invoices',
            'payment_id' => 'payments',
            'event_id' => 'events',
            'assignment_id' => 'assignments',
            'role_id' => 'roles',
            'school_group_id' => 'school_groups',
        ];

        foreach ($foreignKeyMappings as $idColumn => $table) {
            if (isset($record[$idColumn]) && $record[$idColumn]) {
                $codeColumn = $this->getCodeColumnName($table);
                $code = $this->identifierService->getCodeById($table, $record[$idColumn]);
                if ($code) {
                    $record[$codeColumn] = $code;
                }
            }
        }

        return $record;
    }

    /**
     * Get the code column name for a table
     */
    private function getCodeColumnName($tableName) {
        $mapping = [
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
            'school_groups' => 'group_code',
            'audit_logs' => 'log_code',
            'exams' => 'exam_code',
            'grades' => 'grade_code',
            'admissions' => 'admission_code',
            'health_records' => 'health_code',
            'tasks' => 'task_code',
            'timetables' => 'timetable_code',
            'library_books' => 'book_code',
            'discipline_records' => 'discipline_code',
            'alumni' => 'alumni_code',
            'transport_routes' => 'route_code',
            'transport_vehicles' => 'vehicle_code',
        ];

        return $mapping[$tableName] ?? $tableName . '_code';
    }

    /**
     * Convert a code-based request parameter to an ID
     * Usage: $id = ApiResponse::codeToId('students', $studentCode);
     */
    public static function codeToId($tableName, $code) {
        return self::getInstance()->identifierService->getIdByCode($tableName, $code);
    }

    /**
     * Success response with optional pagination
     */
    public static function success($data = [], $message = 'Success', $meta = null) {
        if(is_int($meta)&&$meta>=200&&$meta<300){http_response_code($meta);$meta=null;}
        $response = [
            'success' => true,
            'message' => $message,
            'data' => $data,
        ];

        if ($meta) {
            $response['meta'] = $meta;
        }

        return $response;
    }

    /**
     * Error response
     */
    public static function error($message = 'Error', $code = null, $data = null) {
        if (is_numeric($code) && (int)$code >= 400 && (int)$code <= 599) http_response_code((int)$code);
        $response = [
            'success' => false,
            'message' => $message,
        ];

        if ($code) {
            $response['code'] = $code;
        }

        if ($data) {
            $response['data'] = $data;
        }

        return $response;
    }

    /**
     * Paginated response
     */
    public static function paginated($items, $total, $page, $limit, $tableName = null) {
        // Wrap items to convert IDs to codes
        if (isset($items['success'], $items['data'])) $items = $items['data'];
        $items = self::getInstance()->wrapData($items, $tableName);

        return self::success(
            $items,
            'Retrieved successfully',
            [
                'total' => intval($total),
                'page' => intval($page),
                'limit' => intval($limit),
                'pages' => ceil($total / $limit),
            ]
        );
    }

    /**
     * Check if array is a list (sequential numeric keys)
     */
    private function isList($arr) {
        if (!is_array($arr)) {
            return false;
        }
        $keys = array_keys($arr);
        return $keys === array_keys(array_values($arr));
    }
}
