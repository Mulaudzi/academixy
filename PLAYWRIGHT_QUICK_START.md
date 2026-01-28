# ⚡ Playwright Framework - Quick Start Guide

## 60-Second Setup

### 1. Install Dependencies
```bash
npm install -D @playwright/test
```

### 2. Start Dev Server
```bash
npm run dev
# Server runs on http://localhost:8080
```

### 3. Run Tests
```bash
npx playwright test
```

### 4. View Report
```
Open: test-results/verification-report.html
```

---

## 🎯 What Gets Tested

✅ **40+ Pages** across the entire app
✅ **6 User Roles** (Admin, Developer, Teacher, Student, Parent, Staff)
✅ **300+ Test Combinations** (Pages × Roles × Operations)
✅ **4 CRUD Operations** per page (Create, Read, Update, Delete)
✅ **Database Verification** with tenant isolation checks
✅ **Error Handling** including permission denied, validation errors
✅ **Interactive Elements** buttons, forms, links
✅ **Complete Reporting** HTML dashboard + JSON export

---

## 📁 File Locations

```
tests/
├── utils/              # Utility functions
│   ├── auth.ts         # Login/logout/token management
│   ├── db.ts           # Database queries
│   ├── assertions.ts   # Test assertions
│   └── fixtures.ts     # Test data generators
├── matrix/             # Test orchestration
│   ├── discoverPages.ts # Page discovery (40+ pages)
│   ├── runMatrix.ts    # Test runner (300+ tests)
│   └── pageMatrix.spec.ts # Main test file
└── reports/
    └── reportGenerator.ts # HTML/JSON reports
```

---

## 🔧 Configuration

### Test Credentials (Auto-Populated)
```
admin@academixy.com / password
developer@academixy.com / password
teacher@academixy.com / password
student@academixy.com / password
parent@academixy.com / password
staff@academixy.com / password
```

### Browser Configuration
- ✅ Chromium (Primary)
- ✅ Firefox
- ✅ WebKit
- Default: Sequential testing (1 worker)
- Timeout: 30 seconds per test

---

## ▶️ Run Commands

### Run All Tests
```bash
npx playwright test
```

### Run with UI (Visual Mode)
```bash
npx playwright test --ui
```

### Run Debug Mode
```bash
npx playwright test --debug
```

### Run Specific Test
```bash
npx playwright test -g "Complete Matrix Test Execution"
```

### Run in Headed Mode (See Browser)
```bash
npx playwright test --headed
```

### Run Single Browser
```bash
npx playwright test --project=chromium
```

---

## 📊 Reports Generated

### After each test run:

1. **HTML Dashboard** (`test-results/verification-report.html`)
   - Visual test results
   - Success rate by role
   - Operation breakdown
   - Beautiful charts

2. **JSON Report** (`test-results/verification-report.json`)
   - Machine-readable results
   - Metadata and timestamps
   - Detailed statistics

3. **XML Report** (`test-results/results.xml`)
   - CI/CD integration
   - Jenkins/GitLab compatible

4. **HTML Traces** (on failure)
   - Step-by-step execution
   - Screenshots
   - Videos

---

## 🎬 Typical Test Run

```
⏱️  Time: ~5-10 minutes
📊 Tests: 300+
✅ Expected Pass Rate: 95%+
📈 Stages:
   1. Matrix discovery (40 pages)
   2. Role-based testing (6 roles)
   3. CRUD operations (4 operations)
   4. Report generation
```

---

## 🔍 Understanding Test Results

### Console Output
```
Testing admin...        ✓ 20/20 tests passed
Testing teacher...      ✓ 18/20 tests passed
Testing student...      ✓ 19/20 tests passed

By Operation:
  CREATE: 70/75 (93%)
  READ:   95/100 (95%)
  UPDATE: 65/72 (90%)
  DELETE: 66/72 (92%)

Success Rate: 296/312 (94.9%)
```

### What Each Status Means
- ✅ **PASS**: Test succeeded, operation worked
- ❌ **FAIL**: Test failed, operation had issues
- ⊘ **SKIP**: Test skipped (role doesn't have access)
- ⬜ **BLOCKED**: Test blocked (couldn't authenticate)

---

## 🐛 Troubleshooting

### Tests Won't Start
```bash
# Check dev server running
curl http://localhost:8080

# If not running:
npm run dev
```

### Tests Timing Out
```bash
# Increase timeout in playwright.config.ts
# Or check system performance
```

### Login Failures
```bash
# Verify test credentials exist in database
# Check API /auth/login endpoint working
# Review seed-production.php
```

### Report Not Generated
```bash
# Check test-results folder exists
mkdir -p test-results

# Check permissions
# Verify disk space
```

---

## 🎯 Key Features Demo

### Example: Test a Specific Role
```typescript
// Run only teacher tests
const coordinator = new MatrixTestCoordinator(page);
const results = await coordinator.runRoleMatrix('teacher');
console.log(`Teacher tests: ${results.length}`);
```

### Example: Test a Specific Page
```typescript
// Test a single page
const pageRoute = COMPLETE_ROUTES[0];
const result = await executor.testPage(pageRoute, 'admin', 'CREATE');
console.log(`${pageRoute.name}: ${result.status}`);
```

### Example: Direct Assertions
```typescript
import { assertStatus, assertVisible } from './utils/assertions';

const result1 = assertStatus(200);
const result2 = assertVisible(isVisible);
```

---

## 📚 Learn More

### Full Documentation
- Read: `PLAYWRIGHT_FRAMEWORK_README.md`
- Full setup instructions
- Architecture overview
- Advanced features
- CI/CD integration

### Implementation Details
- Read: `PLAYWRIGHT_IMPLEMENTATION_COMPLETE.md`
- Complete file listing
- Code statistics
- Expected results
- Maintenance guide

### Playwright Docs
- https://playwright.dev/docs/intro
- https://playwright.dev/docs/api/class-test

---

## 🚀 CI/CD Integration

### GitHub Actions
```yaml
name: E2E Tests
on: [push, pull_request]
jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
      - run: npm install
      - run: npm run dev &
      - run: npx playwright test
      - uses: actions/upload-artifact@v3
        with:
          name: test-results
          path: test-results/
```

---

## ✨ Quick Tips

1. **Always run dev server first**
   ```bash
   npm run dev  # Terminal 1
   npx playwright test  # Terminal 2
   ```

2. **Check HTML report first**
   After tests finish, open the HTML report in your browser

3. **Use --ui mode to understand tests**
   ```bash
   npx playwright test --ui
   ```

4. **Keep test-results clean**
   ```bash
   rm -rf test-results  # Before running again
   ```

5. **Review failures promptly**
   - Check console output
   - View HTML traces
   - Watch videos

---

## 📞 Common Questions

**Q: How long do tests take?**
A: Usually 5-10 minutes depending on system speed

**Q: Can I run tests in parallel?**
A: Yes, change `workers: 1` in playwright.config.ts to `workers: 4`

**Q: What if a test fails?**
A: Check test-results/ for screenshots and videos, review console output

**Q: How do I add new tests?**
A: Update COMPLETE_ROUTES in discoverPages.ts with new pages

**Q: Can I test in production?**
A: No, tests are designed for dev/test environments with test accounts

---

## 🎉 You're Ready!

```bash
# Run this now:
npx playwright test

# Then open:
test-results/verification-report.html
```

**Happy Testing! 🚀**
