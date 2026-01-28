<?php
/**
 * Code to ID Converter Middleware
 * Converts [entity]_code URL parameters to id for backend processing
 * Works with IdentifierService to perform bidirectional conversion
 */

require_once __DIR__ . '/../services/IdentifierService.php';

class CodeToIdConverter {
    private static $identifierService;
    
    // Mapping of parameter names to table names
    private static $parameterMap = [
        'id' => null, // Generic ID, check context
        'student_code' => 'students',
        'teacher_code' => 'teachers',
        'staff_code' => 'staff',
        'user_code' => 'users',
        'school_code' => 'schools',
        'class_code' => 'classes',
        'subject_code' => 'subjects',
        'parent_code' => 'parents',
        'invoice_code' => 'invoices',
        'payment_code' => 'payments',
        'event_code' => 'events',
        'assignment_code' => 'assignments',
        'exam_code' => 'exams',
        'grade_code' => 'grades',
        'admission_code' => 'admissions',
        'health_code' => 'health_records',
        'book_code' => 'library_books',
        'issue_code' => 'library_issues',
        'thread_code' => 'chat_threads',
        'message_code' => 'chat_messages',
        'discipline_code' => 'discipline_records',
        'document_code' => 'documents',
        'log_code' => 'audit_logs',
        'notification_code' => 'notifications',
        'role_code' => 'roles',
        'fee_code' => 'fee_structures',
        'room_code' => 'rooms',
        'route_code' => 'transport_routes',
        'vehicle_code' => 'transport_vehicles',
        'timetable_code' => 'timetables',
        'task_code' => 'tasks',
        'alumni_code' => 'alumni',
        'bulk_code' => 'bulk_messages',
        'token_code' => 'refresh_tokens',
        'period_code' => 'payroll_periods',
        'submission_code' => 'assignment_submissions',
        'ledger_code' => 'accounting_ledger',
        'item_code' => 'invoice_items',
        'payroll_record_code' => 'payroll_records',
        'student_parent_code' => 'student_parents',
        'teacher_class_code' => 'teacher_classes',
        'teacher_subject_code' => 'teacher_subjects',
        'term_code' => 'terms',
        'transport_assignment_code' => 'transport_assignments',
        'group_member_code' => 'school_group_members',
        'group_code' => 'school_groups',
        'access_code' => 'user_school_access',
    ];

    public static function initialize() {
        self::$identifierService = new IdentifierService();
    }

    /**
     * Convert all _code parameters to id
     * Modifies the $params array in place
     */
    public static function convertParams(&$params, $routeContext = null) {
        if (!self::$identifierService) {
            self::initialize();
        }

        foreach ($params as $key => $value) {
            if (preg_match('/_code$/', $key) && !empty($value)) {
                $tableName = self::$parameterMap[$key] ?? null;
                
                if ($tableName) {
                    try {
                        $id = self::$identifierService->getIdByCode($tableName, $value);
                        
                        if ($id) {
                            // Replace the code parameter with id
                            $idParamName = str_replace('_code', '_id', $key);
                            $params[$idParamName] = $id;
                            unset($params[$key]);
                        }
                    } catch (Exception $e) {
                        // Code not found, will be handled by controller as not found
                        error_log("Code conversion failed for {$key}={$value}: " . $e->getMessage());
                    }
                }
            }
        }
    }

    /**
     * Convert URL path segments from code to id
     * Used when extracting ID from URL like /students/aBc123XyZ456q
     */
    public static function convertPathSegment($tableName, $value) {
        if (!self::$identifierService) {
            self::initialize();
        }

        if (strlen($value) === 13 && ctype_alnum($value)) {
            try {
                return self::$identifierService->getIdByCode($tableName, $value);
            } catch (Exception $e) {
                error_log("Path segment conversion failed for {$tableName}={$value}: " . $e->getMessage());
                return null;
            }
        }
        
        return $value; // Return as-is if not a code format
    }

    /**
     * Check if a value looks like a code (13 alphanumeric chars)
     */
    public static function isCode($value) {
        return strlen($value) === 13 && ctype_alnum($value);
    }

    /**
     * Get table name from parameter name
     */
    public static function getTableFromParameter($paramName) {
        return self::$parameterMap[$paramName] ?? null;
    }
}

// Initialize on require
CodeToIdConverter::initialize();
?>
