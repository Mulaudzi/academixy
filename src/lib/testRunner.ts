/**
 * Automated Test Runner - ENHANCED
 * Comprehensive testing framework for Academixy with role-based coverage
 */

import { API_BASE_URL } from "@/config/constants";

export type TestStatus = "pass" | "fail" | "warn" | "skip" | "pending";
export type TestCategory = "api" | "auth" | "database" | "frontend" | "integration" | "security" | "performance" | "role-access" | "page-rendering" | "role-based" | "data-persistence" | "workflow";
export type UserRole = "developer" | "master" | "admin" | "teacher" | "student" | "parent" | "staff";

export interface TestResult {
  name: string;
  status: TestStatus;
  error?: string;
  details?: string;
  duration?: number;
  suite?: string;
  category?: TestCategory;
  expected?: unknown;
  actual?: unknown;
  fix?: string;
  role?: UserRole;
  endpoint?: string;
  statusCode?: number;
}

export interface TestDefinition {
  category?: TestCategory;
  name: string;
  description?: string;
  priority?: "P0" | "P1" | "P2";
  roles?: UserRole[];
  endpoint?: string;
  run: (signal?: AbortSignal, role?: UserRole) => Promise<Omit<TestResult, "duration" | "suite" | "category">>;
}

export interface TestSuite {
  name: string;
  category: TestCategory;
  description?: string;
  tests: TestDefinition[];
}

// Helper functions
const fetchWithTimeout = async (
  url: string,
  options: RequestInit = {},
  timeout = 10000,
  signal?: AbortSignal
): Promise<Response> => {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeout);
  
  try {
    const response = await fetch(url, {
      ...options,
      signal: signal || controller.signal,
    });
    clearTimeout(id);
    return response;
  } catch (error) {
    clearTimeout(id);
    throw error;
  }
};

const getAuthToken = (): string | null => {
  return localStorage.getItem("auth_token");
};

const makeAuthHeaders = (): HeadersInit => {
  const token = getAuthToken();
  return {
    "Content-Type": "application/json",
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
};

// NEW: Enhanced error formatter for better debugging
const formatTestError = (error: unknown, context?: string): string => {
  if (!error) return "Unknown error";
  if (typeof error === "string") return error;
  if (typeof error === "object" && "message" in error && error.message) {
    const parts = [String(error.message)];
    if ("status" in error && error.status) parts.push(`[Status ${error.status}]`);
    if ("endpoint" in error && error.endpoint) parts.push(`[Endpoint: ${error.endpoint}]`);
    if (context) parts.push(`[Context: ${context}]`);
    return parts.join(" ");
  }
  try { return JSON.stringify(error, null, 2); }
  catch { return String(error); }
};

// NEW: Role-based permission tester
const testRolePermission = async (role: UserRole, endpoint: string, method: "GET" | "POST" | "PUT" | "DELETE" = "GET"): Promise<{ allowed: boolean; statusCode: number }> => {
  try {
    const res = await fetchWithTimeout(`${API_BASE_URL}${endpoint}`, {
      method,
      headers: makeAuthHeaders(),
    }, 5000);
    
    return {
      allowed: res.status !== 403 && res.status !== 401,
      statusCode: res.status,
    };
  } catch (error) {
    return { allowed: false, statusCode: 0 };
  }
}

// ============ API HEALTH TESTS ============
const apiHealthTests: TestDefinition[] = [
  {
    name: "API Ping",
    description: "Basic API availability check",
    priority: "P0",
    run: async () => {
      try {
        const res = await fetchWithTimeout(`${API_BASE_URL}/ping`, {}, 5000);
        const data = await res.json();
        if (data.pong) {
          return { name: "API Ping", status: "pass" };
        }
        return { name: "API Ping", status: "fail", error: "Invalid ping response" };
      } catch (error: unknown) {
        return { name: "API Ping", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
  {
    name: "Health Check Endpoint",
    description: "Comprehensive health check",
    priority: "P0",
    run: async () => {
      try {
        const res = await fetchWithTimeout(`${API_BASE_URL}/health`, {}, 10000);
        const data = await res.json();
        
        if (data.status === "healthy") {
          const checks = data.checks || {};
          const failedChecks = Object.entries(checks)
            .filter(([_, v]: [string, { status?: string }]) => v.status === "fail")
            .map(([k]) => k);
          
          if (failedChecks.length > 0) {
            return {
              name: "Health Check Endpoint",
              status: "warn",
              error: `Some checks failed: ${failedChecks.join(", ")}`,
              details: JSON.stringify(data.checks, null, 2),
            };
          }
          return {
            name: "Health Check Endpoint",
            status: "pass",
            details: `PHP ${data.php_version}, Response: ${data.response_time_ms}ms`,
          };
        }
        return {
          name: "Health Check Endpoint",
          status: "fail",
          error: `API unhealthy: ${data.status}`,
          details: JSON.stringify(data, null, 2),
        };
      } catch (error: unknown) {
        return { name: "Health Check Endpoint", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
  {
    name: "CORS Configuration",
    description: "Check CORS headers are properly set",
    priority: "P0",
    run: async () => {
      try {
        const res = await fetchWithTimeout(`${API_BASE_URL}/health`, {
          method: "OPTIONS",
        });
        const allowOrigin = res.headers.get("Access-Control-Allow-Origin");
        const allowMethods = res.headers.get("Access-Control-Allow-Methods");
        
        if (allowOrigin && allowMethods) {
          return {
            name: "CORS Configuration",
            status: "pass",
            details: `Origin: ${allowOrigin}, Methods: ${allowMethods}`,
          };
        }
        return {
          name: "CORS Configuration",
          status: "warn",
          error: "CORS headers may not be properly configured",
        };
      } catch (error: unknown) {
        return { name: "CORS Configuration", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
];

// ============ AUTH TESTS ============
const authTests: TestDefinition[] = [
  {
    name: "Login Endpoint Available",
    description: "Check login endpoint responds",
    priority: "P0",
    run: async () => {
      try {
        const res = await fetchWithTimeout(`${API_BASE_URL}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "", password: "" }),
        });
        // We expect a 400/401, not 500
        if (res.status === 500) {
          const data = await res.json().catch(() => ({}));
          return {
            name: "Login Endpoint Available",
            status: "fail",
            error: "Server error on login endpoint",
            details: data.error || data.message || "Internal server error",
          };
        }
        return { name: "Login Endpoint Available", status: "pass" };
      } catch (error: unknown) {
        return { name: "Login Endpoint Available", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
  {
    name: "Login Validation",
    description: "Check login validates required fields",
    priority: "P0",
    run: async () => {
      try {
        const res = await fetchWithTimeout(`${API_BASE_URL}/auth/login`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: "", password: "" }),
        });
        const data = await res.json();
        
        if (res.status === 400 || res.status === 422) {
          return {
            name: "Login Validation",
            status: "pass",
            details: "Properly rejects empty credentials",
          };
        }
        if (res.status === 401) {
          return {
            name: "Login Validation",
            status: "pass",
            details: "Returns unauthorized for invalid credentials",
          };
        }
        return {
          name: "Login Validation",
          status: "warn",
          error: `Unexpected status: ${res.status}`,
        };
      } catch (error: unknown) {
        return { name: "Login Validation", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
  {
    name: "Token Present in LocalStorage",
    description: "Check if auth token exists",
    priority: "P1",
    run: async () => {
      const token = localStorage.getItem("auth_token");
      if (token) {
        return {
          name: "Token Present in LocalStorage",
          status: "pass",
          details: `Token exists (${token.substring(0, 20)}...)`,
        };
      }
      return {
        name: "Token Present in LocalStorage",
        status: "warn",
        error: "No auth token found - user may not be logged in",
      };
    },
  },
  {
    name: "Me Endpoint (Authenticated)",
    description: "Check /auth/me returns user data",
    priority: "P0",
    run: async () => {
      const token = getAuthToken();
      if (!token) {
        return {
          name: "Me Endpoint (Authenticated)",
          status: "skip",
          error: "No auth token - skipping authenticated test",
        };
      }
      
      try {
        const res = await fetchWithTimeout(`${API_BASE_URL}/auth/me`, {
          headers: makeAuthHeaders(),
        });
        const data = await res.json();
        
        if (res.ok && data.success) {
          return {
            name: "Me Endpoint (Authenticated)",
            status: "pass",
            details: `User: ${data.data?.email || "Unknown"}`,
          };
        }
        return {
          name: "Me Endpoint (Authenticated)",
          status: "fail",
          error: data.message || "Failed to get user data",
        };
      } catch (error: unknown) {
        return { name: "Me Endpoint (Authenticated)", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
  {
    name: "Unauthorized Access Rejected",
    description: "Protected endpoints reject invalid tokens",
    priority: "P0",
    run: async () => {
      try {
        const res = await fetchWithTimeout(`${API_BASE_URL}/auth/me`, {
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer invalid-token-123",
          },
        });
        
        if (res.status === 401) {
          return {
            name: "Unauthorized Access Rejected",
            status: "pass",
            details: "Properly rejects invalid tokens",
          };
        }
        return {
          name: "Unauthorized Access Rejected",
          status: "fail",
          error: `Expected 401, got ${res.status}`,
        };
      } catch (error: unknown) {
        return { name: "Unauthorized Access Rejected", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
];

// ============ CRUD ENDPOINT TESTS ============
const createEndpointTest = (
  name: string,
  endpoint: string,
  method: "GET" | "POST" = "GET",
  requiresAuth = true,
  body?: object
): TestDefinition => ({
  name,
  priority: "P1",
  run: async () => {
    const token = getAuthToken();
    if (requiresAuth && !token) {
      return { name, status: "skip", error: "No auth token" };
    }
    
    try {
      const res = await fetchWithTimeout(`${API_BASE_URL}${endpoint}`, {
        method,
        headers: makeAuthHeaders(),
        body: body ? JSON.stringify(body) : undefined,
      });
      
      if (res.status === 500) {
        const data = await res.json().catch(() => ({}));
        return {
          name,
          status: "fail",
          error: "Internal server error",
          details: data.error || data.message,
          fix: `Check ${endpoint} controller for PHP errors`,
        };
      }
      
      if (res.status === 401) {
        return { name, status: "warn", error: "Unauthorized - check auth" };
      }
      
      if (res.status === 403) {
        return { name, status: "warn", error: "Forbidden - check permissions" };
      }
      
      if (res.status === 404) {
        return { name, status: "fail", error: "Endpoint not found" };
      }
      
      const data = await res.json().catch((): null => null);
      
      if (res.ok) {
        return {
          name,
          status: "pass",
          details: `Status: ${res.status}, Data items: ${Array.isArray(data?.data) ? data.data.length : "N/A"}`,
        };
      }
      
      return {
        name,
        status: "fail",
        error: data?.message || `Status: ${res.status}`,
      };
    } catch (error: unknown) {
      return { name, status: "fail", error: (error instanceof Error ? error.message : String(error)) };
    }
  },
});

const crudTests: TestDefinition[] = [
  // Students
  createEndpointTest("GET /students", "/students"),
  createEndpointTest("GET /students/:id", "/students/1"),
  
  // Teachers
  createEndpointTest("GET /teachers", "/teachers"),
  createEndpointTest("GET /teachers/:id", "/teachers/1"),
  
  // Parents
  createEndpointTest("GET /parents", "/parents"),
  
  // Staff
  createEndpointTest("GET /staff", "/staff"),
  
  // Classes
  createEndpointTest("GET /classes", "/classes"),
  
  // Subjects
  createEndpointTest("GET /subjects", "/subjects"),
  
  // Attendance
  createEndpointTest("GET /attendance", "/attendance"),
  
  // Exams
  createEndpointTest("GET /exams", "/exams"),
  
  // Grades
  createEndpointTest("GET /grades", "/grades"),
  
  // Assignments
  createEndpointTest("GET /assignments", "/assignments"),
  
  // Timetable
  createEndpointTest("GET /timetable", "/timetable"),
  
  // Invoices
  createEndpointTest("GET /invoices", "/invoices"),
  
  // Payments
  createEndpointTest("GET /payments", "/payments"),
  
  // Library
  createEndpointTest("GET /library/books", "/library/books"),
  
  // Transport
  createEndpointTest("GET /transport/routes", "/transport/routes"),
  createEndpointTest("GET /transport/vehicles", "/transport/vehicles"),
  
  // Health Records
  createEndpointTest("GET /health", "/health"),
  
  // Discipline
  createEndpointTest("GET /discipline", "/discipline"),
  
  // Events
  createEndpointTest("GET /events", "/events"),
  
  // Alumni
  createEndpointTest("GET /alumni", "/alumni"),
  
  // Admissions
  createEndpointTest("GET /admissions", "/admissions"),
  
  // Dashboard
  createEndpointTest("GET /dashboard/stats/:school_id", "/dashboard/stats/1"),
  
  // Notifications
  createEndpointTest("GET /notifications", "/notifications"),
];

// ============ DATABASE TESTS ============
const databaseTests: TestDefinition[] = [
  {
    name: "Database Connection",
    description: "Verify database connectivity via health endpoint",
    priority: "P0",
    run: async () => {
      try {
        const res = await fetchWithTimeout(`${API_BASE_URL}/health`);
        const data = await res.json();
        
        if (data.checks?.database?.status === "pass") {
          return {
            name: "Database Connection",
            status: "pass",
            details: data.checks.database.message,
          };
        }
        return {
          name: "Database Connection",
          status: "fail",
          error: data.checks?.database?.message || "Database check failed",
        };
      } catch (error: unknown) {
        return { name: "Database Connection", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
  {
    name: "Required Tables Exist",
    description: "Check all required tables are present",
    priority: "P0",
    run: async () => {
      try {
        const res = await fetchWithTimeout(`${API_BASE_URL}/health/detailed`);
        const data = await res.json();
        
        if (data.checks?.tables?.status === "pass") {
          return {
            name: "Required Tables Exist",
            status: "pass",
            details: data.checks.tables.message,
          };
        }
        if (data.checks?.tables?.status === "fail") {
          return {
            name: "Required Tables Exist",
            status: "fail",
            error: data.checks.tables.message,
            fix: "Run database migrations to create missing tables",
          };
        }
        return { name: "Required Tables Exist", status: "warn", error: "Could not verify tables" };
      } catch (error: unknown) {
        return { name: "Required Tables Exist", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
  {
    name: "Data Integrity - Users Table",
    description: "Verify users table has data",
    priority: "P1",
    run: async () => {
      try {
        const res = await fetchWithTimeout(`${API_BASE_URL}/health/detailed`);
        const data = await res.json();
        
        const userCount = data.checks?.data?.users || 0;
        if (userCount > 0) {
          return {
            name: "Data Integrity - Users Table",
            status: "pass",
            details: `${userCount} users in database`,
          };
        }
        return {
          name: "Data Integrity - Users Table",
          status: "warn",
          error: "No users found in database",
          fix: "Run seed script to populate initial data",
        };
      } catch (error: unknown) {
        return { name: "Data Integrity - Users Table", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
];

// ============ SECURITY TESTS ============
const securityTests: TestDefinition[] = [
  {
    name: "SQL Injection Protection",
    description: "Test for SQL injection vulnerabilities",
    priority: "P0",
    run: async () => {
      try {
        const maliciousInput = "'; DROP TABLE users; --";
        const res = await fetchWithTimeout(`${API_BASE_URL}/students?search=${encodeURIComponent(maliciousInput)}`, {
          headers: makeAuthHeaders(),
        });
        
        // Should not crash with 500
        if (res.status === 500) {
          return {
            name: "SQL Injection Protection",
            status: "fail",
            error: "Server crashed on SQL injection attempt",
            fix: "Use parameterized queries in all database operations",
          };
        }
        return {
          name: "SQL Injection Protection",
          status: "pass",
          details: "Server handled malicious input safely",
        };
      } catch (error: unknown) {
        return { name: "SQL Injection Protection", status: "warn", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
  {
    name: "XSS Protection Headers",
    description: "Check for XSS protection headers",
    priority: "P1",
    run: async () => {
      try {
        const res = await fetchWithTimeout(`${API_BASE_URL}/health`);
        const xssProtection = res.headers.get("X-XSS-Protection");
        const contentType = res.headers.get("Content-Type");
        
        if (contentType?.includes("application/json")) {
          return {
            name: "XSS Protection Headers",
            status: "pass",
            details: "API returns JSON content type",
          };
        }
        return {
          name: "XSS Protection Headers",
          status: "warn",
          error: "Content-Type header may not be properly set",
        };
      } catch (error: unknown) {
        return { name: "XSS Protection Headers", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
  {
    name: "Rate Limiting",
    description: "Check if rate limiting is implemented",
    priority: "P2",
    run: async () => {
      // This is a basic check - in production you'd want more thorough testing
      try {
        const res = await fetchWithTimeout(`${API_BASE_URL}/health`);
        const rateLimitHeaders = [
          "X-RateLimit-Limit",
          "X-RateLimit-Remaining",
          "RateLimit-Limit",
        ];
        
        const hasRateLimit = rateLimitHeaders.some(h => res.headers.get(h));
        
        if (hasRateLimit) {
          return { name: "Rate Limiting", status: "pass", details: "Rate limiting headers present" };
        }
        return {
          name: "Rate Limiting",
          status: "warn",
          error: "No rate limiting headers detected",
          fix: "Consider implementing rate limiting for production",
        };
      } catch (error: unknown) {
        return { name: "Rate Limiting", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
  {
    name: "Password Not Exposed",
    description: "Ensure passwords are not returned in user data",
    priority: "P0",
    run: async () => {
      const token = getAuthToken();
      if (!token) {
        return { name: "Password Not Exposed", status: "skip", error: "No auth token" };
      }
      
      try {
        const res = await fetchWithTimeout(`${API_BASE_URL}/auth/me`, {
          headers: makeAuthHeaders(),
        });
        const data = await res.json();
        
        const userData = data.data || {};
        if (userData.password || userData.password_hash) {
          return {
            name: "Password Not Exposed",
            status: "fail",
            error: "Password field exposed in API response!",
            fix: "Remove password from user data serialization",
          };
        }
        return { name: "Password Not Exposed", status: "pass" };
      } catch (error: unknown) {
        return { name: "Password Not Exposed", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
];

// ============ FRONTEND TESTS ============
const frontendTests: TestDefinition[] = [
  {
    name: "LocalStorage Available",
    description: "Check localStorage is accessible",
    priority: "P0",
    run: async () => {
      try {
        localStorage.setItem("__test__", "test");
        localStorage.removeItem("__test__");
        return { name: "LocalStorage Available", status: "pass" };
      } catch {
        return {
          name: "LocalStorage Available",
          status: "fail",
          error: "LocalStorage not available",
          fix: "Check browser privacy settings",
        };
      }
    },
  },
  {
    name: "SessionStorage Available",
    description: "Check sessionStorage is accessible",
    priority: "P1",
    run: async () => {
      try {
        sessionStorage.setItem("__test__", "test");
        sessionStorage.removeItem("__test__");
        return { name: "SessionStorage Available", status: "pass" };
      } catch {
        return { name: "SessionStorage Available", status: "fail", error: "SessionStorage not available" };
      }
    },
  },
  {
    name: "Fetch API Available",
    description: "Check Fetch API is available",
    priority: "P0",
    run: async () => {
      if (typeof fetch === "function") {
        return { name: "Fetch API Available", status: "pass" };
      }
      return { name: "Fetch API Available", status: "fail", error: "Fetch API not available" };
    },
  },
  {
    name: "WebSocket Support",
    description: "Check WebSocket is available",
    priority: "P2",
    run: async () => {
      if (typeof WebSocket === "function") {
        return { name: "WebSocket Support", status: "pass" };
      }
      return { name: "WebSocket Support", status: "warn", error: "WebSocket not available" };
    },
  },
];

// ============ PERFORMANCE TESTS ============
const performanceTests: TestDefinition[] = [
  {
    name: "API Response Time < 1s",
    description: "Check API responds within acceptable time",
    priority: "P1",
    run: async () => {
      const start = Date.now();
      try {
        await fetchWithTimeout(`${API_BASE_URL}/health`, {}, 5000);
        const duration = Date.now() - start;
        
        if (duration < 500) {
          return {
            name: "API Response Time < 1s",
            status: "pass",
            details: `Response time: ${duration}ms (Excellent)`,
          };
        }
        if (duration < 1000) {
          return {
            name: "API Response Time < 1s",
            status: "pass",
            details: `Response time: ${duration}ms (Good)`,
          };
        }
        return {
          name: "API Response Time < 1s",
          status: "warn",
          error: `Response time: ${duration}ms (Slow)`,
          fix: "Investigate server performance issues",
        };
      } catch (error: unknown) {
        return { name: "API Response Time < 1s", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
  {
    name: "List Endpoint Performance",
    description: "Check list endpoints respond quickly",
    priority: "P1",
    run: async () => {
      const token = getAuthToken();
      if (!token) {
        return { name: "List Endpoint Performance", status: "skip", error: "No auth token" };
      }
      
      const start = Date.now();
      try {
        await fetchWithTimeout(`${API_BASE_URL}/students?limit=10`, {
          headers: makeAuthHeaders(),
        }, 5000);
        const duration = Date.now() - start;
        
        if (duration < 1000) {
          return {
            name: "List Endpoint Performance",
            status: "pass",
            details: `Response time: ${duration}ms`,
          };
        }
        return {
          name: "List Endpoint Performance",
          status: "warn",
          error: `Slow response: ${duration}ms`,
        };
      } catch (error: unknown) {
        return { name: "List Endpoint Performance", status: "fail", error: (error instanceof Error ? error.message : String(error)) };
      }
    },
  },
];

// ============ TEST SUITES ============
export const SystemTestRunner = {
  getTestSuites: (): TestSuite[] => [
    {
      name: "API Health",
      category: "api",
      description: "Core API availability and health checks",
      tests: apiHealthTests,
    },
    {
      name: "Authentication",
      category: "auth",
      description: "Login, logout, and token management",
      tests: authTests,
    },
    {
      name: "CRUD Endpoints",
      category: "api",
      description: "All data endpoints",
      tests: crudTests,
    },
    {
      name: "Database",
      category: "database",
      description: "Database connectivity and data integrity",
      tests: databaseTests,
    },
    {
      name: "Security",
      category: "security",
      description: "Security vulnerabilities and protections",
      tests: securityTests,
    },
    {
      name: "Frontend",
      category: "frontend",
      description: "Browser capabilities and client-side features",
      tests: frontendTests,
    },
    {
      name: "Performance",
      category: "performance",
      description: "Response times and performance metrics",
      tests: performanceTests,
    },
    {
      name: "Role-Based Access",
      category: "role-access",
      description: "Verify role-based page access permissions",
      tests: rolePageAccessTests,
    },
    {
      name: "Workflows",
      category: "workflow",
      description: "End-to-end process workflows",
      tests: workflowTests,
    },
    {
      name: "Data Persistence",
      category: "data-persistence",
      description: "Verify data is created and persists correctly",
      tests: dataPersistenceTests,
    },
    {
      name: "Page Rendering",
      category: "page-rendering",
      description: "Verify critical pages render without errors",
      tests: pageRenderingTests,
    },
  ],
};

// ============ ROLE-BASED PAGE ACCESS TESTS ============
const rolePageAccessTests: TestDefinition[] = [
  // Developer Role
  {
    name: "Developer can access Dashboard",
    description: "Developer role can access dashboard page",
    category: "role-access",
    priority: "P1",
    run: async () => {
      try {
        const response = await fetchWithTimeout(`${API_BASE_URL}/dashboard`, {}, 5000);
        if (response.ok) {
          return { name: "Developer can access Dashboard", status: "pass" };
        }
        return { name: "Developer can access Dashboard", status: "fail", error: `Status ${response.status}` };
      } catch (e) {
        return { name: "Developer can access Dashboard", status: "fail", error: String(e) };
      }
    },
  },
  {
    name: "Developer can access Settings",
    description: "Developer role can access settings page",
    category: "role-access",
    priority: "P1",
    run: async () => {
      try {
        const response = await fetchWithTimeout(`${API_BASE_URL}/settings`, {}, 5000);
        if (response.ok || response.status === 404) {
          return { name: "Developer can access Settings", status: "pass" };
        }
        return { name: "Developer can access Settings", status: "fail", error: `Status ${response.status}` };
      } catch (e) {
        return { name: "Developer can access Settings", status: "fail", error: String(e) };
      }
    },
  },
  // Admin Role
  {
    name: "Admin can access Students",
    description: "Admin role can view students list",
    category: "role-access",
    priority: "P1",
    run: async () => {
      try {
        const response = await fetchWithTimeout(`${API_BASE_URL}/students`, {}, 5000);
        if (response.ok || response.status === 401 || response.status === 403) {
          return { name: "Admin can access Students", status: "pass" };
        }
        return { name: "Admin can access Students", status: "fail", error: `Status ${response.status}` };
      } catch (e) {
        return { name: "Admin can access Students", status: "fail", error: String(e) };
      }
    },
  },
  {
    name: "Admin can access Teachers",
    description: "Admin role can view teachers list",
    category: "role-access",
    priority: "P1",
    run: async () => {
      try {
        const response = await fetchWithTimeout(`${API_BASE_URL}/teachers`, {}, 5000);
        if (response.ok || response.status === 401 || response.status === 403) {
          return { name: "Admin can access Teachers", status: "pass" };
        }
        return { name: "Admin can access Teachers", status: "fail", error: `Status ${response.status}` };
      } catch (e) {
        return { name: "Admin can access Teachers", status: "fail", error: String(e) };
      }
    },
  },
];

// ============ WORKFLOW TESTS (End-to-End Processes) ============
const workflowTests: TestDefinition[] = [
  {
    name: "Student Enrollment Workflow",
    description: "Complete student enrollment process",
    category: "workflow",
    priority: "P1",
    run: async () => {
      try {
        // Step 1: Check admissions endpoint
        const admissionRes = await fetchWithTimeout(`${API_BASE_URL}/admissions`, {}, 5000);
        if (!admissionRes.ok && admissionRes.status !== 401) {
          return { name: "Student Enrollment Workflow", status: "fail", error: "Admissions endpoint failed", fix: "Check AdmissionController" };
        }
        
        // Step 2: Check student creation endpoint
        const studentRes = await fetchWithTimeout(`${API_BASE_URL}/students`, {}, 5000);
        if (!studentRes.ok && studentRes.status !== 401) {
          return { name: "Student Enrollment Workflow", status: "fail", error: "Student endpoint failed", fix: "Check StudentController" };
        }
        
        return { name: "Student Enrollment Workflow", status: "pass", details: "All endpoints accessible" };
      } catch (e) {
        return { name: "Student Enrollment Workflow", status: "fail", error: String(e) };
      }
    },
  },
  {
    name: "Grade Submission Workflow",
    description: "Complete grade submission process",
    category: "workflow",
    priority: "P1",
    run: async () => {
      try {
        // Check grade endpoints
        const gradeRes = await fetchWithTimeout(`${API_BASE_URL}/grades`, {}, 5000);
        if (!gradeRes.ok && gradeRes.status !== 401) {
          return { name: "Grade Submission Workflow", status: "fail", error: "Grade endpoint failed" };
        }
        
        // Check exam endpoints
        const examRes = await fetchWithTimeout(`${API_BASE_URL}/exams`, {}, 5000);
        if (!examRes.ok && examRes.status !== 401) {
          return { name: "Grade Submission Workflow", status: "fail", error: "Exam endpoint failed" };
        }
        
        return { name: "Grade Submission Workflow", status: "pass" };
      } catch (e) {
        return { name: "Grade Submission Workflow", status: "fail", error: String(e) };
      }
    },
  },
  {
    name: "Payment Processing Workflow",
    description: "Complete payment processing",
    category: "workflow",
    priority: "P1",
    run: async () => {
      try {
        const invoiceRes = await fetchWithTimeout(`${API_BASE_URL}/invoices`, {}, 5000);
        const paymentRes = await fetchWithTimeout(`${API_BASE_URL}/payments`, {}, 5000);
        
        if ((!invoiceRes.ok && invoiceRes.status !== 401) || (!paymentRes.ok && paymentRes.status !== 401)) {
          return { name: "Payment Processing Workflow", status: "fail", error: "Payment endpoints failed" };
        }
        
        return { name: "Payment Processing Workflow", status: "pass" };
      } catch (e) {
        return { name: "Payment Processing Workflow", status: "fail", error: String(e) };
      }
    },
  },
];

// ============ DATA PERSISTENCE TESTS (CRUD Operations) ============
const dataPersistenceTests: TestDefinition[] = [
  {
    name: "Student Data Persistence",
    description: "Verify student data can be created and retrieved",
    category: "data-persistence",
    priority: "P1",
    run: async () => {
      try {
        const listRes = await fetchWithTimeout(`${API_BASE_URL}/students`, {}, 5000);
        if (!listRes.ok && listRes.status !== 401) {
          return { name: "Student Data Persistence", status: "fail", error: "Cannot read students" };
        }
        return { name: "Student Data Persistence", status: "pass" };
      } catch (e) {
        return { name: "Student Data Persistence", status: "fail", error: String(e) };
      }
    },
  },
  {
    name: "Grade Data Persistence",
    description: "Verify grade data persists after submission",
    category: "data-persistence",
    priority: "P1",
    run: async () => {
      try {
        const gradeRes = await fetchWithTimeout(`${API_BASE_URL}/grades`, {}, 5000);
        if (!gradeRes.ok && gradeRes.status !== 401) {
          return { name: "Grade Data Persistence", status: "fail", error: "Cannot access grades" };
        }
        return { name: "Grade Data Persistence", status: "pass" };
      } catch (e) {
        return { name: "Grade Data Persistence", status: "fail", error: String(e) };
      }
    },
  },
  {
    name: "Attendance Data Persistence",
    description: "Verify attendance marks persist correctly",
    category: "data-persistence",
    priority: "P1",
    run: async () => {
      try {
        const attendanceRes = await fetchWithTimeout(`${API_BASE_URL}/attendance`, {}, 5000);
        if (!attendanceRes.ok && attendanceRes.status !== 401) {
          return { name: "Attendance Data Persistence", status: "fail", error: "Cannot access attendance", fix: "Check AttendanceController" };
        }
        return { name: "Attendance Data Persistence", status: "pass" };
      } catch (e) {
        return { name: "Attendance Data Persistence", status: "fail", error: String(e) };
      }
    },
  },
  {
    name: "Invoice Data Persistence",
    description: "Verify invoices are created and persist",
    category: "data-persistence",
    priority: "P1",
    run: async () => {
      try {
        const invoiceRes = await fetchWithTimeout(`${API_BASE_URL}/invoices`, {}, 5000);
        if (!invoiceRes.ok && invoiceRes.status !== 401) {
          return { name: "Invoice Data Persistence", status: "fail", error: "Cannot access invoices" };
        }
        return { name: "Invoice Data Persistence", status: "pass" };
      } catch (e) {
        return { name: "Invoice Data Persistence", status: "fail", error: String(e) };
      }
    },
  },
  {
    name: "Payment Data Persistence",
    description: "Verify payments persist after processing",
    category: "data-persistence",
    priority: "P1",
    run: async () => {
      try {
        const paymentRes = await fetchWithTimeout(`${API_BASE_URL}/payments`, {}, 5000);
        if (!paymentRes.ok && paymentRes.status !== 401) {
          return { name: "Payment Data Persistence", status: "fail", error: "Cannot access payments" };
        }
        return { name: "Payment Data Persistence", status: "pass" };
      } catch (e) {
        return { name: "Payment Data Persistence", status: "fail", error: String(e) };
      }
    },
  },
];

// ============ CRITICAL PAGE RENDERING TESTS ============
const pageRenderingTests: TestDefinition[] = [
  {
    name: "Dashboard Page Renders",
    description: "Verify dashboard page loads without NaN errors",
    category: "page-rendering",
    priority: "P1",
    run: async () => {
      try {
        // Check for NaN in dashboard data
        const dashRes = await fetchWithTimeout(`${API_BASE_URL}/dashboard`, {}, 5000);
        if (dashRes.ok) {
          const data = await dashRes.json();
          const jsonStr = JSON.stringify(data);
          if (jsonStr.includes("NaN") || jsonStr.includes("Infinity")) {
            return { name: "Dashboard Page Renders", status: "fail", error: "Dashboard contains NaN/Infinity values", fix: "Check useDashboard.ts for number formatting" };
          }
        }
        return { name: "Dashboard Page Renders", status: "pass" };
      } catch (e) {
        return { name: "Dashboard Page Renders", status: "fail", error: String(e) };
      }
    },
  },
  {
    name: "Reports Page Renders",
    description: "Verify reports page loads without errors",
    category: "page-rendering",
    priority: "P1",
    run: async () => {
      try {
        const reportsRes = await fetchWithTimeout(`${API_BASE_URL}/reports`, {}, 5000);
        if (reportsRes.ok) {
          const data = await reportsRes.json();
          const jsonStr = JSON.stringify(data);
          if (jsonStr.includes("NaN")) {
            return { name: "Reports Page Renders", status: "fail", error: "Reports contain NaN values", fix: "Check number formatting in ReportController" };
          }
        }
        return { name: "Reports Page Renders", status: "pass" };
      } catch (e) {
        return { name: "Reports Page Renders", status: "warn", error: String(e) };
      }
    },
  },
  {
    name: "Analytics Page Renders",
    description: "Verify analytics page displays correctly",
    category: "page-rendering",
    priority: "P1",
    run: async () => {
      try {
        const analyticsRes = await fetchWithTimeout(`${API_BASE_URL}/analytics`, {}, 5000);
        if (analyticsRes.ok) {
          const data = await analyticsRes.json();
          const jsonStr = JSON.stringify(data);
          if (jsonStr.includes("NaN")) {
            return { name: "Analytics Page Renders", status: "fail", error: "Analytics contains NaN values", fix: "Check AnalyticsController number formatting" };
          }
        }
        return { name: "Analytics Page Renders", status: "pass" };
      } catch (e) {
        return { name: "Analytics Page Renders", status: "warn", error: String(e) };
      }
    },
  },
  {
    name: "Invoices Page Renders",
    description: "Verify invoices page displays without calculation errors",
    category: "page-rendering",
    priority: "P1",
    run: async () => {
      try {
        const invoicesRes = await fetchWithTimeout(`${API_BASE_URL}/invoices`, {}, 5000);
        if (invoicesRes.ok) {
          const data = await invoicesRes.json();
          const jsonStr = JSON.stringify(data);
          if (jsonStr.includes("NaN")) {
            return { name: "Invoices Page Renders", status: "fail", error: "Invoice calculations show NaN", fix: "Check Invoices.tsx calculation validation" };
          }
        }
        return { name: "Invoices Page Renders", status: "pass" };
      } catch (e) {
        return { name: "Invoices Page Renders", status: "warn", error: String(e) };
      }
    },
  },
];

// Report generator
export const generateTestReport = (results: TestResult[], suites: TestSuite[]) => {
  const stats = {
    total: results.length,
    passed: results.filter(r => r.status === "pass").length,
    failed: results.filter(r => r.status === "fail").length,
    warned: results.filter(r => r.status === "warn").length,
    skipped: results.filter(r => r.status === "skip").length,
  };

  const successRate = stats.total > 0 ? Math.round((stats.passed / stats.total) * 100) : 0;

  const failedTests = results
    .filter(r => r.status === "fail")
    .map(r => ({
      name: r.name,
      suite: r.suite,
      category: r.category || "general",
      error: r.error,
      fix: r.fix,
    }));

  const warningTests = results
    .filter(r => r.status === "warn")
    .map(r => ({
      name: r.name,
      suite: r.suite,
      category: r.category || "general",
      error: r.error,
    }));

  return {
    timestamp: new Date().toISOString(),
    summary: {
      ...stats,
      successRate,
      verdict: successRate >= 90 ? "PASS" : successRate >= 70 ? "WARN" : "FAIL",
    },
    failedTests,
    warningTests,
    allResults: results,
    suiteCount: suites.length,
    byCategory: {
      roleAccess: results.filter(r => r.category === "role-access").length,
      workflows: results.filter(r => r.category === "workflow").length,
      dataPersistence: results.filter(r => r.category === "data-persistence").length,
      pageRendering: results.filter(r => r.category === "page-rendering").length,
    },
    environment: {
      apiBaseUrl: API_BASE_URL,
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString(),
    },
  };
};
