# 🧪 PROFILE VALIDATION AUTOMATION GUIDE

## Overview

This guide provides instructions for running comprehensive browser automation tests to validate View, Edit, and Delete functionality for all user types in Academixy.

---

## 📋 Prerequisites

### Installation

```bash
# Install Playwright (if not already installed)
npm install --save-dev @playwright/test

# Install dependencies
npm install

# Build the frontend
npm run build

# Or use dev mode for testing
npm run dev  # Terminal 1

# Start API server (in separate terminal)
cd api
php -S localhost:8000  # Terminal 2
```

### Configuration

Update test credentials in `profile_validation.playwright.ts`:

```typescript
const TEST_CREDENTIALS = {
  admin: {
    email: 'admin@academixy.local',
    password: 'AdminPass123!',
    schoolId: '1'
  },
  // ... other credentials
};
```

### Database Setup

Ensure test data exists:

```sql
-- Verify test users exist
SELECT id, first_name, last_name, email FROM users WHERE school_id = 1 LIMIT 10;

-- Verify user types
SELECT DISTINCT user_type FROM users;
```

---

## 🚀 Running Tests

### Run All Tests

```bash
# Run all profile validation tests
npx playwright test profile_validation.playwright.ts

# Run with UI mode (interactive)
npx playwright test --ui profile_validation.playwright.ts

# Run specific browser
npx playwright test --project=chromium profile_validation.playwright.ts
```

### Run Tests for Specific User Type

```bash
# Test only teachers
npx playwright test -g "TEACHER PROFILE" profile_validation.playwright.ts

# Test only students
npx playwright test -g "STUDENT PROFILE" profile_validation.playwright.ts

# Test only drivers
npx playwright test -g "DRIVER PROFILE" profile_validation.playwright.ts

# Test only staff
npx playwright test -g "STAFF PROFILE" profile_validation.playwright.ts

# Test only parents
npx playwright test -g "PARENT PROFILE" profile_validation.playwright.ts
```

### Run Specific Test

```bash
# Test view profile for teachers
npx playwright test -g "VIEW PROFILE.*teacher" profile_validation.playwright.ts

# Test edit profile for students
npx playwright test -g "EDIT PROFILE.*student" profile_validation.playwright.ts

# Test delete profile for staff
npx playwright test -g "DELETE PROFILE.*staff" profile_validation.playwright.ts
```

---

## ✅ Test Coverage Matrix

### USER TYPES (5 Total)

| Type | List Page | Profile Page | API Route |
|------|-----------|-------------|-----------|
| Teacher | `/teachers` | `/teachers/:id` | `/api/teachers/:id` |
| Student | `/students` | `/students/:id` | `/api/students/:id` |
| Driver | `/drivers` | `/drivers/:id` | `/api/drivers/:id` |
| Staff | `/staff` | `/staff/:id` | `/api/staff/:id` |
| Parent | `/parents` | `/parents/:id` | `/api/parents/:id` |

### TEST CASES PER USER TYPE (8 Tests × 5 Users = 40 Tests)

#### VIEW PROFILE TESTS

| # | Test Name | Purpose | Pass Criteria |
|---|-----------|---------|---------------|
| 1 | View Profile - All Fields Displayed | Verify 100% field completeness | All expected fields present |
| 2 | Data Consistency Check | Verify form → DB → display match | Values match exactly |

#### EDIT PROFILE TESTS

| # | Test Name | Purpose | Pass Criteria |
|---|-----------|---------|---------------|
| 3 | Edit Profile - Fields Editable | Verify Edit button enables editing | Inputs become editable |
| 4 | Edit Profile - Changes Persist | Verify changes saved to DB | Values persist after reload |

#### DELETE PROFILE TESTS

| # | Test Name | Purpose | Pass Criteria |
|---|-----------|---------|---------------|
| 5 | Delete Profile - Button Exists | Verify Delete button accessible | Button visible and enabled |
| 6 | Delete Profile - Confirmation Modal | Verify safety confirmation | Modal appears before deletion |
| 7 | Delete Profile - Deletion Verified | Verify record deleted from DB | Record removed from list & DB |

#### SECURITY TESTS

| # | Test Name | Purpose | Pass Criteria |
|---|-----------|---------|---------------|
| 8a | Permission Denied on Edit | Verify non-owners can't edit | Edit button disabled/error |
| 8b | Permission Denied on Delete | Verify non-owners can't delete | Delete button disabled/error |

---

## 📊 Test Execution Report

### Expected Results

```
PASSING TESTS:

✅ TEACHER PROFILE MANAGEMENT
  ✅ VIEW PROFILE - All Fields Displayed
  ✅ DATA CONSISTENCY - Form vs Database vs Display
  ✅ EDIT PROFILE - Fields Editable
  ✅ EDIT PROFILE - Changes Persist
  ✅ DELETE PROFILE - Button Exists
  ✅ DELETE PROFILE - Confirmation Modal
  ✅ DELETE PROFILE - Deletion Verified
  ✅ SECURITY - Permission Denied on Edit
  ✅ SECURITY - Permission Denied on Delete

✅ STUDENT PROFILE MANAGEMENT (Same 8 tests)
✅ DRIVER PROFILE MANAGEMENT (Same 8 tests)
✅ STAFF PROFILE MANAGEMENT (Same 8 tests)
✅ PARENT PROFILE MANAGEMENT (Same 8 tests)

═══════════════════════════════════════════════════════════════════

TOTAL: 40 Tests PASSED
SUCCESS RATE: 100%
```

---

## 🔍 Key Validations Performed

### 1. VIEW PROFILE - 100% FIELD COMPLETENESS

For each user type, the test verifies:

**Teacher Profile Required Fields:**
- firstName, lastName, email, phone, dateOfBirth
- gender, address, hireDate, employeeId, nationalId
- department, designation, status

**Student Profile Required Fields:**
- firstName, lastName, email, phone, dateOfBirth
- gender, address, admissionNumber, nationalId, grade
- class, status, enrollmentDate

**Driver Profile Required Fields:**
- firstName, lastName, email, phone, dateOfBirth
- gender, address, licenseNumber, licenseExpiry
- nationalId, vehicleRegistration, insuranceExpiry

**Staff Profile Required Fields:**
- firstName, lastName, email, phone, dateOfBirth
- gender, address, hireDate, employeeId, nationalId
- department, designation, status

**Parent Profile Required Fields:**
- firstName, lastName, email, phone, dateOfBirth
- gender, address, nationalId, occupation, relationship
- emergencyContact, status

✅ **Test Failure Scenario:**
```
❌ Missing fields: [address, nationalId, status]
Details: 3 critical fields not displayed on profile page
```

### 2. DATA CONSISTENCY VALIDATION

Verifies three data points match:

```
Create Form Input:
  firstName = "John"
  lastName = "Doe"
  email = "john@school.com"

Database Values:
  first_name = "John"
  last_name = "Doe"
  email = "john@school.com"

Display on Profile:
  firstName = "John"
  lastName = "Doe"
  email = "john@school.com"

✅ ALL MATCH - Data integrity verified
```

❌ **Failure Example:**
```
Field "phone" mismatch:
  displayed = "+27123456789"
  database = "+27987654321"
Data inconsistency detected!
```

### 3. EDIT PROFILE VALIDATION

**Step 1: Verify Edit Button**
```
✅ Edit button exists
✅ Edit button is enabled (not disabled)
```

**Step 2: Start Editing**
```
Before Click:  <input readonly value="Original">
After Click:   <input value="Original"> (editable)
✅ Fields become editable
```

**Step 3: Make Changes**
```
Original Value: "John"
New Value: "Jane"
✅ Value updated in UI
```

**Step 4: Save Changes**
```
PUT /api/teachers/1
Payload: {firstName: "Jane", ...}
✅ API call successful (200 OK)
```

**Step 5: Verify Persistence**
```
Reload Profile Page
Display: "Jane"
Database: "Jane"
✅ Changes persisted
```

### 4. DELETE PROFILE VALIDATION

**Step 1: Delete Button**
```
✅ Delete button visible
✅ Delete button enabled
```

**Step 2: Trigger Delete**
```
Click Delete Button
↓
Modal Appears: "Are you sure you want to delete this user?"
✅ Confirmation modal displayed
```

**Step 3: Confirm Deletion**
```
Click "Confirm Delete"
↓
DELETE /api/teachers/1
✅ API call successful (200 OK)
```

**Step 4: Verify Deletion**
```
Check List Page (/teachers):
  User not in list ✅

Check Direct URL (/teachers/1):
  Redirects to 404 or list ✅

Check Database:
  Record marked as deleted ✅
```

### 5. SECURITY VALIDATION

**Edit Permission Check:**
```
User A views User B's profile
Clicks Edit button
↓
❌ Edit button disabled OR
❌ Error: "You don't have permission to edit this user"
```

**Delete Permission Check:**
```
User A views User B's profile
Delete button exists but disabled
↓
Attempts DELETE /api/users/B
↓
❌ 403 Forbidden
❌ Error: "Unauthorized"
```

---

## 🛠️ Troubleshooting

### Common Issues & Solutions

#### Issue 1: Tests Timeout (Network Issues)

**Error:**
```
Error: Timeout 30000ms exceeded
```

**Solution:**
```bash
# Increase timeout
npx playwright test --timeout=60000 profile_validation.playwright.ts

# Check API server is running
curl http://localhost:8000/api/health

# Check frontend server is running
curl http://localhost:5173
```

#### Issue 2: Login Fails

**Error:**
```
Error: Timeout waiting for element 'button:has-text("Sign In")'
```

**Solution:**
```typescript
// Update credentials in test file
const TEST_CREDENTIALS = {
  admin: {
    email: 'actual-admin@school.com',  // Update these
    password: 'actual-password-here',  // with real credentials
    schoolId: '1'
  }
};

// Verify user exists in database
SELECT * FROM users WHERE email = 'admin@academixy.local';
```

#### Issue 3: Profile Fields Not Found

**Error:**
```
Missing fields: [address, phone, email]
```

**Solution:**
1. Verify profile page displays the fields
2. Check field `name` or `data-field` attributes match
3. Update selectors in test:

```typescript
// Current (not working)
const selector = `[name="${field}"]`;

// Updated (for custom attributes)
const selector = `[name="${field}"], [data-field="${field}"], [data-test="${field}"]`;
```

#### Issue 4: Permission Tests Fail

**Error:**
```
Edit button should be disabled but is enabled
```

**Solution:**
1. Verify RBAC middleware is enforcing permissions
2. Check user roles and permissions:

```sql
SELECT u.id, u.email, ur.role_id, r.role_name 
FROM users u
JOIN user_roles ur ON u.id = ur.user_id
JOIN roles r ON ur.role_id = r.id
WHERE u.email = 'student@academixy.local';
```

3. Enable permission checks in frontend:

```typescript
// In TeacherProfile.tsx or similar
const canEdit = user.role === 'admin' || user.id === profileId;
if (!canEdit) {
  editButton.disabled = true;
}
```

---

## 📈 Test Results Interpretation

### PASS Scenario

```
✅ 40/40 Tests PASSED
   - 5 User types × 8 tests each
   - 100% success rate
   - No missing fields
   - Data consistency verified
   - Edit/Delete working
   - Security checks passed

🟢 SYSTEM READY FOR PRODUCTION
```

### PARTIAL PASS Scenario

```
⚠️ 35/40 Tests PASSED (87.5%)
   ❌ Failed:
   - Driver Edit Profile - Changes Persist (DB not updating)
   - Driver Delete Profile - Deletion Verified (soft delete not working)
   - Staff SECURITY - Permission Denied on Edit (no permission check)
   - Parent SECURITY - Permission Denied on Delete (no permission check)

🟡 SYSTEM READY WITH CAVEATS
   - Driver edit/delete issues need fixing
   - Staff/Parent permission checks need enabling
   - Impact: Limited to Driver & Admin users
```

### FAIL Scenario

```
❌ 20/40 Tests PASSED (50%)
   Multiple system failures:
   - Profile pages missing fields (Teachers, Students, Drivers)
   - Edit functionality not working (all user types)
   - Delete not persisting (all user types)
   - Security checks disabled (all user types)

🔴 SYSTEM NOT PRODUCTION READY
   - Core functionality broken
   - Requires urgent fixes before deployment
```

---

## 🔧 Quick Fixes Reference

### Fix 1: Missing Profile Fields

**Location:** `src/pages/TeacherProfile.tsx` (and similar)

```typescript
// BEFORE: Missing fields
<div>{teacher.firstName} {teacher.lastName}</div>

// AFTER: Show all fields
<div data-profile-content>
  <div><label>First Name:</label> <span>{teacher.firstName}</span></div>
  <div><label>Last Name:</label> <span>{teacher.lastName}</span></div>
  <div><label>Email:</label> <span>{teacher.email}</span></div>
  <div><label>Phone:</label> <span>{teacher.phone}</span></div>
  {/* ... all other fields ... */}
</div>
```

### Fix 2: Edit Changes Not Persisting

**Location:** `api/controllers/TeacherController.php`

```php
// BEFORE: Not saving changes
public function update($id, $data) {
  // Missing update logic
}

// AFTER: Save to database
public function update($id, $data) {
  $sql = "UPDATE teachers SET first_name = ?, last_name = ? WHERE id = ?";
  $stmt = $this->db->prepare($sql);
  return $stmt->execute([$data['first_name'], $data['last_name'], $id]);
}
```

### Fix 3: Permission Checks Not Enforced

**Location:** `src/pages/TeacherProfile.tsx`

```typescript
// BEFORE: No permission check
const canEdit = true; // Always true!

// AFTER: Check user ownership
const canEdit = currentUser.id === profileId || currentUser.role === 'admin';
<button disabled={!canEdit}>Edit</button>
```

---

## ✨ Best Practices

1. **Run tests regularly** - After each code change
2. **Use CI/CD** - Automate test execution on push
3. **Monitor failures** - Set up alerts for test failures
4. **Update test data** - Keep test users current
5. **Document fixes** - Track what issues were found and fixed
6. **Security audit** - Review permission checks quarterly

---

## 📞 Support & Escalation

If tests fail:

1. **Check logs:**
   ```bash
   npx playwright test --debug profile_validation.playwright.ts
   ```

2. **Review API responses:**
   ```bash
   curl -v http://localhost:8000/api/teachers/1
   ```

3. **Check database:**
   ```sql
   SELECT * FROM teachers WHERE id = 1;
   ```

4. **Review code changes:**
   ```bash
   git log --oneline -20
   ```

---

**Generated:** January 22, 2026  
**Status:** AUTOMATED TESTING FRAMEWORK READY  
**Next Step:** Run tests and validate all 40 test cases pass
