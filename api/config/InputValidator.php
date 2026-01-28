<?php
/**
 * Input Validation & Sanitization Helper
 * Provides centralized validation for all user inputs
 */

class InputValidator {
    /**
     * Sanitize text input (remove special chars, trim)
     */
    public static function sanitizeText($value, $maxLength = 255) {
        if (!is_string($value)) {
            return '';
        }
        
        // Trim whitespace
        $value = trim($value);
        
        // Remove null bytes
        $value = str_replace("\0", '', $value);
        
        // Strip tags
        $value = strip_tags($value);
        
        // Limit length
        $value = substr($value, 0, $maxLength);
        
        return $value;
    }
    
    /**
     * Sanitize email
     */
    public static function sanitizeEmail($value) {
        $value = filter_var($value, FILTER_SANITIZE_EMAIL);
        return strtolower(trim($value ?? ''));
    }
    
    /**
     * Validate email format
     */
    public static function isValidEmail($value) {
        return filter_var($value, FILTER_VALIDATE_EMAIL) !== false;
    }
    
    /**
     * Sanitize integer
     */
    public static function sanitizeInt($value) {
        return filter_var($value, FILTER_SANITIZE_NUMBER_INT);
    }
    
    /**
     * Validate integer
     */
    public static function isValidInt($value) {
        return filter_var($value, FILTER_VALIDATE_INT) !== false;
    }
    
    /**
     * Sanitize URL
     */
    public static function sanitizeUrl($value) {
        return filter_var($value, FILTER_SANITIZE_URL);
    }
    
    /**
     * Validate URL
     */
    public static function isValidUrl($value) {
        return filter_var($value, FILTER_VALIDATE_URL) !== false;
    }
    
    /**
     * Validate phone number (basic format)
     */
    public static function isValidPhone($value) {
        // Remove non-numeric characters
        $phone = preg_replace('/[^0-9+\-\s]/', '', $value ?? '');
        // Check length (basic: 7-15 digits)
        return preg_match('/^[+]?[0-9\-\s()]{7,20}$/', $phone) === 1;
    }
    
    /**
     * Validate required field
     */
    public static function isRequired($value) {
        return !empty(trim((string)$value));
    }
    
    /**
     * Validate string length
     */
    public static function isValidLength($value, $min = 0, $max = PHP_INT_MAX) {
        $length = strlen(trim((string)$value));
        return $length >= $min && $length <= $max;
    }
    
    /**
     * Validate choice from array
     */
    public static function isValidChoice($value, $choices = []) {
        return in_array($value, $choices, true);
    }
    
    /**
     * Validate date format
     */
    public static function isValidDate($value, $format = 'Y-m-d') {
        $d = \DateTime::createFromFormat($format, $value);
        return $d && $d->format($format) === $value;
    }
    
    /**
     * Validate JSON data
     */
    public static function isValidJson($value) {
        if (!is_string($value)) {
            return false;
        }
        json_decode($value);
        return json_last_error() === JSON_ERROR_NONE;
    }
    
    /**
     * Sanitize JSON
     */
    public static function sanitizeJson($value) {
        if (!is_string($value)) {
            return '{}';
        }
        $decoded = json_decode($value, true);
        if (!is_array($decoded)) {
            return '{}';
        }
        return json_encode($decoded);
    }
    
    /**
     * Bulk validate data against rules
     * 
     * Example:
     * $rules = [
     *     'email' => ['required', 'email'],
     *     'name' => ['required', 'string', 'min:2', 'max:100'],
     *     'age' => ['integer', 'min:0', 'max:150'],
     *     'status' => ['choice:active,inactive,pending'],
     *     'role' => ['choice:admin,user,staff']
     * ];
     * 
     * $errors = InputValidator::validate($data, $rules);
     */
    public static function validate($data, $rules) {
        $errors = [];
        
        foreach ($rules as $field => $fieldRules) {
            $value = $data[$field] ?? null;
            
            foreach ($fieldRules as $rule) {
                $error = self::validateRule($field, $value, $rule);
                if ($error) {
                    $errors[$field][] = $error;
                }
            }
        }
        
        return $errors;
    }
    
    /**
     * Validate single rule
     */
    private static function validateRule($field, $value, $rule) {
        // Parse rule with parameters
        $parts = explode(':', $rule, 2);
        $ruleType = $parts[0];
        $params = $parts[1] ?? null;
        
        switch ($ruleType) {
            case 'required':
                return !self::isRequired($value) ? "$field is required" : null;
            case 'email':
                return !empty($value) && !self::isValidEmail($value) ? "$field must be a valid email" : null;
            case 'string':
                return !is_string($value) && !empty($value) ? "$field must be a string" : null;
            case 'integer':
            case 'int':
                return !empty($value) && !self::isValidInt($value) ? "$field must be an integer" : null;
            case 'min':
                if (empty($value)) return null;
                $min = (int)$params;
                if (is_numeric($value) && (int)$value < $min) {
                    return "$field must be at least $min";
                } elseif (strlen((string)$value) < $min) {
                    return "$field must be at least $min characters";
                }
                return null;
            case 'max':
                if (empty($value)) return null;
                $max = (int)$params;
                if (is_numeric($value) && (int)$value > $max) {
                    return "$field must not exceed $max";
                } elseif (strlen((string)$value) > $max) {
                    return "$field must not exceed $max characters";
                }
                return null;
            case 'url':
                return !empty($value) && !self::isValidUrl($value) ? "$field must be a valid URL" : null;
            case 'phone':
                return !empty($value) && !self::isValidPhone($value) ? "$field must be a valid phone number" : null;
            case 'date':
                $format = $params ?? 'Y-m-d';
                return !empty($value) && !self::isValidDate($value, $format) ? "$field must be a valid date ($format)" : null;
            case 'choice':
                $choices = explode(',', $params ?? '');
                return !empty($value) && !self::isValidChoice($value, $choices) ? "$field must be one of: " . implode(', ', $choices) : null;
            case 'json':
                return !empty($value) && !self::isValidJson($value) ? "$field must be valid JSON" : null;
            default:
                return null;
        }
    }
}
?>
