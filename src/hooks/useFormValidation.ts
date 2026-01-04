import { useState, useCallback } from "react";

export interface ValidationRule {
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  pattern?: RegExp;
  custom?: (value: string | number | boolean) => string | null;
}

export interface ValidationRules {
  [field: string]: ValidationRule;
}

export interface FieldErrors {
  [field: string]: string | null;
}

export const useFormValidation = <T extends Record<string, unknown>>(rules: ValidationRules) => {
  const [errors, setErrors] = useState<FieldErrors>({});
  const [touched, setTouched] = useState<Record<string, boolean>>({});

  const validateField = useCallback((field: string, value: unknown): string | null => {
    const rule = rules[field];
    if (!rule) return null;

    const stringValue = String(value ?? "");

    if (rule.required && (!value || stringValue.trim() === "")) {
      return "This field is required";
    }

    if (rule.minLength && stringValue.length < rule.minLength) {
      return `Must be at least ${rule.minLength} characters`;
    }

    if (rule.maxLength && stringValue.length > rule.maxLength) {
      return `Must be less than ${rule.maxLength} characters`;
    }

    if (rule.pattern && !rule.pattern.test(stringValue)) {
      if (field === "email") {
        return "Please enter a valid email address";
      }
      if (field === "phone") {
        return "Please enter a valid phone number";
      }
      return "Invalid format";
    }

    if (rule.custom) {
      return rule.custom(value as string | number | boolean);
    }

    return null;
  }, [rules]);

  const validateFieldOnChange = useCallback((field: string, value: unknown) => {
    if (touched[field]) {
      const error = validateField(field, value);
      setErrors(prev => ({ ...prev, [field]: error }));
    }
  }, [touched, validateField]);

  const handleBlur = useCallback((field: string, value: unknown) => {
    setTouched(prev => ({ ...prev, [field]: true }));
    const error = validateField(field, value);
    setErrors(prev => ({ ...prev, [field]: error }));
  }, [validateField]);

  const validateAll = useCallback((data: T): boolean => {
    const newErrors: FieldErrors = {};
    let isValid = true;

    Object.keys(rules).forEach(field => {
      const error = validateField(field, data[field]);
      newErrors[field] = error;
      if (error) isValid = false;
    });

    setErrors(newErrors);
    setTouched(Object.keys(rules).reduce((acc, field) => ({ ...acc, [field]: true }), {}));
    
    return isValid;
  }, [rules, validateField]);

  const clearErrors = useCallback(() => {
    setErrors({});
    setTouched({});
  }, []);

  const getFieldError = useCallback((field: string): string | null => {
    return touched[field] ? errors[field] : null;
  }, [errors, touched]);

  return {
    errors,
    touched,
    validateFieldOnChange,
    handleBlur,
    validateAll,
    clearErrors,
    getFieldError,
  };
};

// Common validation patterns
export const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const phonePattern = /^[\d\s\-+()]{7,20}$/;

// Common validation rules
export const commonValidationRules = {
  firstName: { required: true, minLength: 2, maxLength: 50 },
  lastName: { required: true, minLength: 2, maxLength: 50 },
  first_name: { required: true, minLength: 2, maxLength: 50 },
  last_name: { required: true, minLength: 2, maxLength: 50 },
  email: { required: true, pattern: emailPattern },
  phone: { pattern: phonePattern },
  salary: { 
    custom: (value: string | number | boolean) => {
      const num = typeof value === 'number' ? value : parseFloat(String(value));
      if (isNaN(num) || num < 0) return "Salary must be a positive number";
      return null;
    }
  },
  experience_years: {
    custom: (value: string | number | boolean) => {
      const num = typeof value === 'number' ? value : parseFloat(String(value));
      if (isNaN(num) || num < 0) return "Experience must be a positive number";
      if (num > 60) return "Experience cannot exceed 60 years";
      return null;
    }
  },
};
