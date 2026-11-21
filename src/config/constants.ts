/**
 * Application Constants
 */

// API Configuration
export const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');

// File Upload Configuration
export const MAX_FILE_SIZE = 50 * 1024 * 1024; // 50 MB
export const ALLOWED_FILE_TYPES = ['image/jpeg', 'image/png', 'application/pdf'];
export const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.pdf'];

// Dashboard Configuration
export const ITEMS_PER_PAGE = 10;
export const CACHE_DURATION = 5 * 60 * 1000; // 5 minutes

// Status Codes
export const HTTP_STATUS = {
  OK: 200,
  CREATED: 201,
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  NOT_FOUND: 404,
  CONFLICT: 409,
  INTERNAL_SERVER_ERROR: 500
};

// User Roles
export const USER_ROLES = {
  ADMIN: 'admin',
  TEACHER: 'teacher',
  STUDENT: 'student',
  PARENT: 'parent',
  STAFF: 'staff',
  DRIVER: 'driver',
  ACCOUNTANT: 'accountant'
};

// Route Types
export const ROUTE_TYPES = {
  MORNING: 'morning',
  AFTERNOON: 'afternoon',
  EVENING: 'evening',
  BOTH: 'both'
};

// Assignment Status
export const ASSIGNMENT_STATUS = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  SUSPENDED: 'suspended',
  CANCELLED: 'cancelled'
};

// Trip Status
export const TRIP_STATUS = {
  NOT_STARTED: 'not_started',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled'
};

// Request Status
export const REQUEST_STATUS = {
  PENDING: 'pending',
  APPROVED: 'approved',
  ACKNOWLEDGED: 'acknowledged',
  EXPIRED: 'expired',
  CANCELLED: 'cancelled'
};

// Incident Severity
export const INCIDENT_SEVERITY = {
  MINOR: 'minor',
  MAJOR: 'major',
  CRITICAL: 'critical'
};

// Payment Status
export const PAYMENT_STATUS = {
  DRAFT: 'draft',
  APPROVED: 'approved',
  PENDING: 'pending',
  PAID: 'paid',
  CANCELLED: 'cancelled'
};

// Employment Status
export const EMPLOYMENT_STATUS = {
  ACTIVE: 'active',
  INACTIVE: 'inactive',
  SUSPENDED: 'suspended',
  TERMINATED: 'terminated'
};

// Colors
export const COLORS = {
  PRIMARY: '#3B82F6',
  SECONDARY: '#1E40AF',
  SUCCESS: '#10B981',
  WARNING: '#F59E0B',
  DANGER: '#EF4444',
  INFO: '#0EA5E9',
  LIGHT: '#F3F4F6',
  DARK: '#1F2937'
};

// Notification Types
export const NOTIFICATION_TYPES = {
  INFO: 'info',
  SUCCESS: 'success',
  WARNING: 'warning',
  ERROR: 'error'
};

// Time Constants
export const TIME_UNITS = {
  SECOND: 1000,
  MINUTE: 60 * 1000,
  HOUR: 60 * 60 * 1000,
  DAY: 24 * 60 * 60 * 1000
};

export default {
  API_BASE_URL,
  MAX_FILE_SIZE,
  USER_ROLES,
  ROUTE_TYPES,
  TRIP_STATUS,
  PAYMENT_STATUS
};
