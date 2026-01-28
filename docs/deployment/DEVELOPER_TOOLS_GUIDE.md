# Academixy Developer Tools Guide

## Overview

Academixy includes a comprehensive suite of developer tools designed to help test, debug, and understand the application architecture. These tools are accessible only to users with the `developer` role and are located in the **Developer Tools** section of the dashboard.

---

## Tools Available

### 1. **Automated Test Dashboard** (`AutomatedTestDashboard.tsx`)

**Purpose:** Run comprehensive automated tests across all application systems to identify bugs and verify functionality.

**Features:**
- **Multiple Test Categories:** 11 test suites covering:
  - API Health & Connectivity
  - Authentication & Security
  - CRUD Endpoints
  - Database Integrity
  - Frontend Capabilities
  - Performance Metrics
  - **Role-Based Access Control** (NEW)
  - **Workflows** (Student enrollment, grading, payments)
  - **Data Persistence** (CRUD lifecycle verification)
  - **Page Rendering** (NaN detection, error checking)

- **Test Control:**
  - Play/Pause/Stop execution
  - Real-time progress tracking
  - Category filtering (view specific test types)
  - Show/hide passed tests option
  - Auto-run functionality

- **Enhanced Error Display:**
  - Error messages with context
  - "Suggested Fix" recommendations
  - Quick copy-to-clipboard for error reporting
  - Test duration tracking
  - Detailed error categorization

- **Export & Reporting:**
  - Download JSON test reports
  - Copy all errors at once
  - Timestamp tracking for each test result
  - Success rate calculation

**Quick Start:**
1. Navigate to Developer Tools → Automated Test Dashboard
2. Click "Run All Tests" button (Play icon)
3. Monitor progress and review results
4. Click individual error messages for detailed context
5. Copy error to send to support or paste for analysis

**How to Report Issues:**
When a test fails, click the copy button (📋) to copy the complete error context including:
- Test name
- Suite it belongs to
- Error message
- Suggested fix (if available)
- Test details

---

### 2. **Test Agent** (`TestAgent.tsx`)

**Purpose:** Role-based testing agent that validates functionality from different user perspectives (admin, teacher, student, parent, staff, etc.).

**Features:**
- **Role Selection:** Switch between 7 user roles to test role-specific functionality
- **Test Modes:**
  - **Quick Mode:** Verify core functionality (5-10 min)
  - **Full Mode:** Comprehensive testing of all accessible pages and features (30-60 min)
  - **Custom Mode:** Select specific test categories to run

- **Test Categories:**
  - Navigation & Role Visibility (sidebar, menu access)
  - Page Load & UI (responsive design, data display)
  - API Connectivity & CRUD (all endpoints)
  - Form Submissions (validation, data entry)
  - Full CRUD Cycle (create, read, update, delete)
  - Business Logic Flows (enrollment, payments, chat)
  - All Endpoints Check (validate every API route)
  - Edge Cases (invalid inputs, large files, restricted access)

- **Export Capabilities:**
  - HTML report generation
  - PDF export via print dialog
  - Detailed test result tracking
  - Error message capture

**Quick Start:**
1. Select desired test role from dropdown
2. Choose test mode (Quick/Full/Custom)
3. Check categories to test
4. Click "Start Tests" button
5. Monitor execution progress
6. Export results when complete

**Role Testing Guidelines:**
- **Developer:** Tests all admin features + system configuration
- **Master:** Tests multi-school management
- **Admin:** Tests school-specific management
- **Teacher:** Tests student management, grading, attendance
- **Student:** Tests personal academics and campus features
- **Parent:** Tests child progress and fees
- **Staff:** Tests administrative and financial features

---

### 3. **API Tester** (`ApiTester.tsx`)

**Purpose:** Manual REST API endpoint testing with detailed request/response inspection.

**Features:**
- **Endpoint Library:** Pre-loaded with 20+ common endpoints
- **Manual Testing:**
  - Method selection (GET, POST, PUT, DELETE)
  - Custom endpoint paths
  - Request body editor with JSON validation
  - Custom headers support
  - Authorization token auto-inclusion

- **Response Inspection:**
  - Response status codes with descriptions
  - Response body display (raw JSON)
  - Response time measurement
  - Status indicator (success/error/warning)

- **Request History:**
  - Track all requests made
  - Click history items to rerun requests
  - Timestamp tracking
  - Quick filtering

**Available Endpoints:**

Authentication:
- `POST /auth/login` - User login
- `GET /auth/me` - Current user info
- `POST /auth/refresh` - Refresh token

Data Management:
- `GET /students` - List students
- `POST /students` - Create student
- `GET /teachers` - List teachers
- `GET /parents` - List parents
- `GET /classes` - List classes
- `GET /invoices` - List invoices
- `POST /invoices` - Create invoice
- `GET /attendance` - List attendance
- `GET /grades` - List grades
- `GET /payments` - List payments

Analytics:
- `GET /dashboard/stats/:school_id` - Dashboard metrics
- `GET /reports/stats/:id` - Report statistics
- `GET /analytics/data` - Analytics data

**Quick Start:**
1. Select or enter endpoint
2. Choose HTTP method
3. Add request body (if applicable)
4. Click "Send Request"
5. Review response status and body
6. Click history items to repeat requests

**Status Code Reference:**
- **200-299:** Success
- **400-499:** Client error (check request)
- **500-599:** Server error (check logs)

---

### 4. **Schema Editor** (`SchemaEditor.tsx`)

**Purpose:** Visual database schema documentation and exploration tool.

**Features:**
- **Table Browser:** View all 13+ database tables
- **Column Details:**
  - Column names and data types
  - Key indicators (PK=Primary, FK=Foreign, UQ=Unique)
  - Nullable status
  - Data type specifications

- **Table Information:**
  - Row count for each table
  - Quick search/filter
  - Expandable table details
  - Column type reference

**Core Tables:**
1. **users** - User accounts and authentication (156 rows)
2. **students** - Student profiles (1247 rows)
3. **teachers** - Teacher profiles (89 rows)
4. **parents** - Parent profiles (892 rows)
5. **classes** - Class definitions (48 rows)
6. **subjects** - Subject information (125 rows)
7. **grades** - Student grades (8956 rows)
8. **exams** - Exam definitions (342 rows)
9. **attendance** - Attendance records (45782 rows)
10. **invoices** - Financial invoices (1205 rows)
11. **payments** - Payment records (982 rows)
12. **library_books** - Library inventory (3450 rows)
13. **schools** - Multi-tenant school data (12 rows)

**Multi-Tenant Architecture:**
All tables include a `school_id` field for data isolation. This ensures:
- Data from different schools is completely separated
- Users can only access their school's data
- No cross-tenant data leakage possible

**Primary Keys:**
All tables use `id` as primary key (auto-incrementing INT).

**Foreign Keys:**
Relationships between tables for data integrity:
- `students.user_id` → `users.id`
- `students.class_id` → `classes.id`
- `grades.student_id` → `students.id`
- `attendance.student_id` → `students.id`
- And many more...

**Quick Start:**
1. Navigate to Schema Editor
2. Search for a table name (e.g., "students")
3. Click table to expand and view columns
4. Review column types and keys
5. Check relationships via foreign key indicators

---

## Test Categories Explained

### API Health Tests
Verify the backend API is running and responding correctly.
- ✅ Health check endpoint
- ✅ Database connectivity
- ✅ Response time performance

### Authentication Tests
Ensure login, logout, and session management work.
- ✅ Valid login credentials
- ✅ Token generation
- ✅ Logout functionality
- ✅ Token refresh

### CRUD Tests
Test Create, Read, Update, Delete operations for all data types.
- ✅ Student management
- ✅ Teacher management
- ✅ Grade submission
- ✅ Invoice processing

### Database Tests
Verify database integrity and data persistence.
- ✅ Data is saved correctly
- ✅ Relationships are maintained
- ✅ No data loss on update/delete

### Security Tests
Ensure RBAC and permission validation work.
- ✅ Users can't access unauthorized endpoints
- ✅ Roles are properly enforced
- ✅ Admin endpoints require admin role

### Frontend Tests
Verify browser capabilities and client-side features.
- ✅ JavaScript enabled
- ✅ Local storage available
- ✅ Fetch API working
- ✅ WebSocket support (if needed)

### Performance Tests
Measure response times and performance metrics.
- ✅ API responds within 1 second
- ✅ Database queries are optimized
- ✅ Frontend renders quickly

### Role-Based Access Tests (NEW)
Verify each role can access appropriate pages.
- ✅ Developer access to all admin features
- ✅ Teacher access to grading pages
- ✅ Student access only to personal pages
- ✅ Permission denial for unauthorized access

### Workflow Tests (NEW)
Test complete end-to-end business processes.
- ✅ Student enrollment workflow (Admissions → Classes → Grades)
- ✅ Grade submission workflow (Exam → Grade → Report)
- ✅ Payment processing workflow (Invoice → Payment)

### Data Persistence Tests (NEW)
Verify data is created, stored, and retrieved correctly.
- ✅ Student data persists after creation
- ✅ Attendance marks persist after submission
- ✅ Grades persist after entry
- ✅ Invoice data persists

### Page Rendering Tests (NEW)
Ensure critical pages render without errors.
- ✅ Dashboard loads without NaN errors
- ✅ Reports display correctly
- ✅ Analytics page shows valid numbers
- ✅ Invoices calculate correctly

---

## Interpreting Test Results

### Test Status Indicators

**✅ PASS** - Test completed successfully
- What it means: Feature is working correctly
- Action needed: None

**❌ FAIL** - Test failed
- What it means: Feature is broken or not working as expected
- Suggested Fix: Look for "💡 Suggested Fix" section
- Action needed: Review error message and fix recommendation

**⚠️ WARNING** - Test passed but with concerns
- What it means: Feature is working but has performance or quality issues
- Action needed: Investigate potential improvements

**⏭️ SKIP** - Test was skipped
- What it means: Test conditions weren't met (e.g., test data not available)
- Action needed: Usually none, but check if it should have run

---

## Common Issues & Solutions

### "API Response Timeout"
**Problem:** API takes too long to respond
**Solutions:**
1. Check if backend API server is running
2. Verify network connection
3. Check server performance metrics
4. Review database for slow queries

### "Permission Denied" Errors
**Problem:** User role lacks required permissions
**Solutions:**
1. Verify user role is correctly assigned
2. Check RBAC middleware in API
3. Verify role permissions in database
4. Clear browser cache and login again

### "NaN" Values in Numbers
**Problem:** Calculations display "NaN" instead of numbers
**Solutions:**
1. Check if underlying data is null/undefined
2. Review number formatting functions
3. Verify calculation logic includes validation
4. Check for division by zero

### "Page Won't Load"
**Problem:** Page keeps spinning or shows error
**Solutions:**
1. Check browser console for JavaScript errors
2. Verify API endpoint is working (use API Tester)
3. Clear browser cache and refresh
4. Check user has permission to access page

---

## Running Tests from the CLI

You can also run tests programmatically:

```typescript
import { SystemTestRunner } from "@/lib/testRunner";

const suites = SystemTestRunner.getTestSuites();
// Run each suite...
for (const suite of suites) {
  for (const test of suite.tests) {
    const result = await test.run();
    console.log(`${test.name}: ${result.status}`);
  }
}
```

---

## Test Data & Cleanup

The Test Agent uses real test accounts:
- **Test Admin:** `admin@academixy.com` / `Test@123`
- **Test Teacher:** `teacher@academixy.com` / `Test@123`
- **Test Student:** `student@academixy.com` / `Test@123`

**Auto-Cleanup:** When enabled, test data is deleted after tests complete to keep database clean.

---

## Reporting Issues

When reporting a bug found by these tools:

1. **Run Relevant Tests:** Identify which tests are failing
2. **Copy Error Context:** Click the copy button on failed tests
3. **Include Details:** Provide test name, error message, and fix suggestion
4. **Include Environment:** Backend URL, frontend version, browser
5. **Reproduction Steps:** What actions led to the issue

**Example Report:**
```
Issue: "Student Data Persistence" test failing

Error Details:
- Suite: Data Persistence
- Test: Student Data Persistence
- Error: Cannot read students - Status 500
- Suggested Fix: Check StudentController for database errors

Expected: Students list endpoint responds successfully
Actual: Returns 500 Server Error

Environment: Production API, Chrome 120
```

---

## Performance Benchmarks

**Target Performance Metrics:**
- API Response Time: < 500ms (good), < 1000ms (acceptable)
- Page Load Time: < 2 seconds
- Database Query Time: < 100ms
- Success Rate: 95%+ for all tests

---

## Next Steps

1. **Run Full Test Suite:** Execute all tests to get baseline
2. **Review Failed Tests:** Address any failures
3. **Test Each Role:** Verify all user roles work correctly
4. **Run Workflows:** Test complete user journeys
5. **Monitor Performance:** Track response times

---

## Support

For questions about developer tools:
- Check this guide first
- Review test error messages and suggested fixes
- Check browser console for JavaScript errors
- Review server logs for API errors

---

**Last Updated:** 2024
**Version:** 1.0.0
**Maintained By:** Academixy Development Team
