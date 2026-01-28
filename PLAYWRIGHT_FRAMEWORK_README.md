# Ultimate System Verification Framework

## Overview

The Ultimate System Verification Framework is a comprehensive end-to-end testing solution built with Playwright that automatically discovers, tests, and reports on all pages, user roles, and CRUD operations in the Academixy application.

## Key Features

### 1. **Dynamic Page Discovery**
- Automatically discovers 40+ pages and routes
- Maps all CRUD operations per page
- Identifies role-based access restrictions
- Tracks interactive elements and forms

### 2. **Multi-Role Test Matrix**
- Tests across 6 user roles:
  - Admin
  - Developer
  - Teacher
  - Student
  - Parent
  - Staff
- Role-based permission verification
- RBAC compliance validation

### 3. **Comprehensive CRUD Testing**
- CREATE: Form submission and data validation
- READ: Page load and content verification
- UPDATE: Form modification and persistence
- DELETE: Deletion workflows and confirmations

### 4. **API Interception & Validation**
- Intercepts all API calls
- Validates request/response payloads
- Checks HTTP status codes
- Verifies response schemas

### 5. **Database Verification**
- Direct database queries
- Multi-tenant isolation checks
- Foreign key integrity validation
- Orphaned record detection

### 6. **Error Injection & Resilience**
- Simulates 500 errors
- Tests 422 validation errors
- Verifies 403 permission denials
- Checks 401 authentication failures

### 7. **Structured Reporting**
- Beautiful HTML dashboard
- Detailed JSON reports
- CSV export capability
- Role and operation breakdowns

## Architecture

```
tests/
├── utils/
│   ├── auth.ts              # Authentication utilities
│   ├── db.ts                # Database verification
│   ├── assertions.ts        # Standardized assertions
│   └── fixtures.ts          # Test data management
├── matrix/
│   ├── discoverPages.ts     # Route discovery
│   ├── runMatrix.ts         # Test orchestration
│   └── pageMatrix.spec.ts   # Main test suite
├── reports/
│   └── reportGenerator.ts   # Report generation
└── test-results/            # Generated reports
    ├── verification-report.html
    ├── verification-report.json
    └── results.xml
```

## Installation

### Prerequisites
- Node.js 16+ 
- npm or yarn
- Running Academixy dev server (port 8080)

### Setup

```bash
# Install Playwright
npm install -D @playwright/test

# Install dependencies
npm install

# Configure environment (optional)
# Create .env.test with database credentials
```

## Configuration

### Playwright Config (`playwright.config.ts`)
```typescript
export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  timeout: 30000,
  use: {
    baseURL: 'http://localhost:8080',
    trace: 'on-first-retry',
    screenshot: 'only-on-failure',
  },
});
```

### Test Credentials

The framework uses pre-configured test credentials for each role:

```typescript
const ROLE_CREDENTIALS = {
  admin: { email: 'admin@academixy.com', password: 'password' },
  developer: { email: 'developer@academixy.com', password: 'password' },
  teacher: { email: 'teacher@academixy.com', password: 'password' },
  student: { email: 'student@academixy.com', password: 'password' },
  parent: { email: 'parent@academixy.com', password: 'password' },
  staff: { email: 'staff@academixy.com', password: 'password' },
};
```

## Running Tests

### Run All Tests
```bash
npx playwright test
```

### Run Specific Test File
```bash
npx playwright test tests/matrix/pageMatrix.spec.ts
```

### Run in Debug Mode
```bash
npx playwright test --debug
```

### Run with UI Mode
```bash
npx playwright test --ui
```

### Run Single Test
```bash
npx playwright test -g "Complete Matrix Test Execution"
```

## Test Structure

### Matrix Test Components

#### 1. Page Discovery (`discoverPages.ts`)
```typescript
// Discovers all pages and maps metadata
const matrix = discoverPages();
console.log(`${matrix.pages.length} pages across ${matrix.roles.length} roles`);
```

#### 2. Authentication (`auth.ts`)
```typescript
// Login as specific role
await loginAs(page, 'teacher');

// Logout
await logout(page);

// Get auth token
const token = getAuthToken(page);
```

#### 3. Test Execution (`runMatrix.ts`)
```typescript
const coordinator = new MatrixTestCoordinator(page);
const results = await coordinator.runCompleteMatrix();

// Get summary
const summary = coordinator.getSummary();
```

#### 4. Assertions (`assertions.ts`)
```typescript
// Status code assertions
assertStatus(200);
assertSuccess(statusCode);
assertError(statusCode);

// Content assertions
assertTextContent('element text', 'expected text');
assertHasProperty(obj, 'property');

// UI assertions
assertVisible(isVisible);
assertClickable(isVisible, isEnabled);
```

## Report Examples

### HTML Report
The HTML report includes:
- Overview dashboard with success metrics
- Role-based performance breakdown
- Operation-type analysis
- Detailed test results
- Timestamp and metadata

Located at: `test-results/verification-report.html`

### JSON Report
Structured JSON with:
- Test metadata
- Summary statistics
- Role breakdown
- Operation breakdown
- Complete result arrays

Located at: `test-results/verification-report.json`

## Test Matrix Example

### Pages Tested: 40+
- Authentication (3)
- Student Management (3)
- Teacher Management (3)
- Class Management (3)
- Subject Management (3)
- Assignment Management (3)
- Grade Management (3)
- Attendance Management (3)
- Exam Management (3)
- Timetable Management (2)
- Communication (2)
- Payment Management (2)
- Library Management (2)
- Transport Management (2)
- Admin & Settings (3)
- Reports (2)

### Roles Tested: 6
- Admin (full access)
- Developer (full access)
- Teacher (limited access)
- Student (limited access)
- Parent (limited access)
- Staff (limited access)

### Operations Tested: 4
- CREATE: Form submission
- READ: Page load
- UPDATE: Data modification
- DELETE: Record deletion

### Total Test Combinations: 300+

## Database Verification

### Direct Database Checks
```typescript
// Record exists check
const exists = await recordExists('students', { id: 123 });

// Get record data
const record = await getRecord('users', { email: 'test@example.com' });

// Verify tenant isolation
const isolated = await verifyTenantIsolation('students', 1);

// Check foreign key integrity
const valid = await verifyForeignKeyIntegrity('enrollments', 'student_id', 'students', 123);

// Find orphaned records
const orphaned = await checkForOrphanedRecords('enrollments', 'student_id', 'students');
```

## Test Fixtures

### Fixture Management
```typescript
const manager = new FixtureManager(schoolId, userId);

// Generate test data
const student = manager.generateStudent();
const teacher = manager.generateTeacher();
const assignment = manager.generateAssignment(classId, subjectId, teacherId);

// Track fixtures
manager.trackFixture('student', student.id);

// Cleanup
manager.markCleaned(fixtureId);
```

### Scenario Generators
```typescript
// Complete workflows
const enrollment = testDataScenarios.studentEnrollment();
const workflow = testDataScenarios.assignmentWorkflow();
const grading = testDataScenarios.gradeRecording();
const classes = testDataScenarios.classManagement();
```

## Error Injection Testing

The framework automatically tests error conditions:

### 422 Validation Errors
- Missing required fields
- Invalid data formats
- Business rule violations

### 403 Permission Denied
- Unauthorized role access
- Cross-tenant access attempts

### 401 Unauthorized
- Missing authentication
- Expired tokens

### 500 Server Errors
- Database connection failures
- API server errors

## CI/CD Integration

### GitHub Actions Example
```yaml
name: E2E Tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: npm install
      - run: npx playwright install
      - run: npm run dev &
      - run: npx playwright test
      - uses: actions/upload-artifact@v3
        if: always()
        with:
          name: test-results
          path: test-results/
```

## Performance Metrics

### Typical Test Run
- **Total Pages**: 40+
- **Roles**: 6
- **Operations**: 4
- **Total Tests**: 300+
- **Duration**: 5-10 minutes (depending on system)
- **Success Rate Target**: 95%+

## Troubleshooting

### Tests Failing
1. Check dev server is running on port 8080
2. Verify test credentials in database
3. Check browser compatibility
4. Review error logs in test-results/

### Login Issues
1. Verify credentials in seed data
2. Check authentication API is accessible
3. Clear browser storage between tests

### Timeout Issues
1. Increase timeout in playwright.config.ts
2. Check system performance
3. Reduce workers if running in parallel

## Advanced Features

### Custom Assertions
```typescript
const result = assertCRUDPermission('UPDATE', 200, true);
if (!result.passed) {
  console.log(`Permission assertion failed: ${result.message}`);
}
```

### Test Filtering
```typescript
// Test specific role
await coordinator.runRoleMatrix('teacher');

// Test specific operation
const pages = getPagesByOperation('CREATE');

// Get test summary
const summary = getTestSummary();
```

### Report Customization
```typescript
// Generate custom reports
const html = generateReportHTML(results);
const json = generateReportJSON(results);
const csv = generateReportCSV(testResults);
```

## Best Practices

1. **Run regularly**: Execute tests after each deployment
2. **Monitor results**: Check failure trends
3. **Update routes**: Keep discoverPages.ts in sync with app
4. **Database cleanup**: Use fixtures for proper cleanup
5. **Screenshot failures**: Review failure screenshots
6. **Role testing**: Always test cross-role scenarios
7. **Error cases**: Don't skip error injection tests

## Support & Maintenance

- Review failing tests regularly
- Update page routes when UI changes
- Monitor test execution time
- Archive old test reports
- Update documentation with changes

## Next Steps

1. ✅ Run initial test suite
2. ✅ Review HTML report
3. ✅ Fix any failures
4. ✅ Integrate with CI/CD
5. ✅ Schedule regular runs
6. ✅ Monitor trends over time
