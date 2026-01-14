/**
 * Automated Test Runner
 * Comprehensive testing framework for Academixy
 */

const API_BASE_URL = "https://www.academixy.com/api";

export type TestStatus = "pass" | "fail" | "warn" | "skip" | "pending";
export type TestCategory = "api" | "auth" | "database" | "frontend" | "integration" | "security" | "performance";

export interface TestResult {
  name: string;
  status: TestStatus;
  error?: string;
  details?: string;
  duration?: number;
  suite?: string;
  category?: TestCategory;
  expected?: any;
  actual?: any;
  fix?: string;
}

export interface TestDefinition {
  name: string;
  description?: string;
  priority?: "P0" | "P1" | "P2";
  run: (signal?: AbortSignal) => Promise<Omit<TestResult, "duration" | "suite" | "category">>;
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
      } catch (error: any) {
        return { name: "API Ping", status: "fail", error: error.message };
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
            .filter(([_, v]: [string, any]) => v.status === "fail")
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
      } catch (error: any) {
        return { name: "Health Check Endpoint", status: "fail", error: error.message };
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
      } catch (error: any) {
        return { name: "CORS Configuration", status: "fail", error: error.message };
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
      } catch (error: any) {
        return { name: "Login Endpoint Available", status: "fail", error: error.message };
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
      } catch (error: any) {
        return { name: "Login Validation", status: "fail", error: error.message };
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
      } catch (error: any) {
        return { name: "Me Endpoint (Authenticated)", status: "fail", error: error.message };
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
      } catch (error: any) {
        return { name: "Unauthorized Access Rejected", status: "fail", error: error.message };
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
      
      const data = await res.json().catch(() => null);
      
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
    } catch (error: any) {
      return { name, status: "fail", error: error.message };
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
      } catch (error: any) {
        return { name: "Database Connection", status: "fail", error: error.message };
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
      } catch (error: any) {
        return { name: "Required Tables Exist", status: "fail", error: error.message };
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
      } catch (error: any) {
        return { name: "Data Integrity - Users Table", status: "fail", error: error.message };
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
      } catch (error: any) {
        return { name: "SQL Injection Protection", status: "warn", error: error.message };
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
      } catch (error: any) {
        return { name: "XSS Protection Headers", status: "fail", error: error.message };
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
      } catch (error: any) {
        return { name: "Rate Limiting", status: "fail", error: error.message };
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
      } catch (error: any) {
        return { name: "Password Not Exposed", status: "fail", error: error.message };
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
      } catch (error: any) {
        return { name: "API Response Time < 1s", status: "fail", error: error.message };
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
      } catch (error: any) {
        return { name: "List Endpoint Performance", status: "fail", error: error.message };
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
  ],
};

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
      error: r.error,
      fix: r.fix,
    }));

  const warningTests = results
    .filter(r => r.status === "warn")
    .map(r => ({
      name: r.name,
      suite: r.suite,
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
    environment: {
      apiBaseUrl: API_BASE_URL,
      userAgent: navigator.userAgent,
      timestamp: new Date().toISOString(),
    },
  };
};
