# 🧪 MANUAL PROFILE VALIDATION GUIDE - ALL USER TYPES

## Quick Navigation

- [Teacher Profile](#teacher-profile-validation)
- [Student Profile](#student-profile-validation)
- [Driver Profile](#driver-profile-validation)
- [Staff Profile](#staff-profile-validation)
- [Parent Profile](#parent-profile-validation)

---

## 👨‍🏫 TEACHER PROFILE VALIDATION

**URL:** `http://localhost:5173/teachers/:id`

### VIEW PROFILE - Field Completeness Check

Navigate to a teacher profile and verify **ALL** these fields display:

| Field | Type | Status | Notes |
|-------|------|--------|-------|
| First Name | Text | ⬜ | `firstName` or `first_name` |
| Last Name | Text | ⬜ | `lastName` or `last_name` |
| Email | Email | ⬜ | Should be clickable mailto |
| Phone | Tel | ⬜ | Should be clickable tel |
| Date of Birth | Date | ⬜ | Format: YYYY-MM-DD |
| Gender | Select | ⬜ | Male/Female/Other |
| Address | Text | ⬜ | Full address display |
| Hire Date | Date | ⬜ | Employment start date |
| Employee ID | Text | ⬜ | Unique identifier |
| National ID | Text | ⬜ | ID number |
| Department | Text | ⬜ | E.g., Mathematics |
| Designation | Text | ⬜ | E.g., Senior Teacher |
| Status | Badge | ⬜ | Active/Inactive |

**Verification Steps:**
```
1. Open browser developer tools (F12)
2. Navigate to /teachers/1 (or any teacher ID)
3. For each field above:
   a. Check if element is visible on page
   b. Check if value is not empty/null
   c. Click on element to verify clickability
4. Screenshot the profile page
5. Mark ✅ for each visible field
```

**Pass Criteria:**
- ✅ All 13 fields visible
- ✅ No fields showing "undefined", "null", or empty
- ✅ At least 5 critical fields (name, email, phone, dept, status) populated

---

### EDIT PROFILE - Functionality Check

**Steps:**
```
1. On teacher profile page, click "Edit Profile" button
   Expected: Button text changes to "Save" or "Save Changes"
   
2. Verify fields become editable:
   - Input fields should not have readonly attribute
   - Input fields should not have disabled attribute
   - Text should be selectable and editable
   
3. Edit the First Name field:
   Original: "John"
   New: "John Updated"
   
4. Click "Save Changes" or "Save" button
   Expected: Toast notification "Profile updated successfully"
   Expected: Page may reload briefly
   
5. Reload page (F5 or Ctrl+R)
   Expected: First name displays as "John Updated"
   
6. Verify in database:
   SELECT first_name FROM teachers WHERE id = 1;
   Expected: first_name = "John Updated"
```

**Pass Criteria:**
- ✅ Edit button exists and is clickable
- ✅ Fields become editable when Edit is clicked
- ✅ Save is successful (no error message)
- ✅ Changes persist after reload
- ✅ Database reflects changes

**Troubleshooting:**
```
If Save fails:
- Check browser console (F12) for JavaScript errors
- Check Network tab for API response errors
- Verify you have permission to edit (admin role)

If changes don't persist:
- Check if API returned 200 OK response
- Verify database UPDATE query executed
- Check if cached data is being displayed
```

---

### DELETE PROFILE - Functionality Check

**Steps:**
```
1. On teacher profile page, scroll down to find Delete button
   Expected: Delete button visible (may be red or have trash icon)
   Expected: Button should be enabled (not grayed out)
   
2. Click Delete button
   Expected: Confirmation modal/dialog appears
   Expected: Modal shows: "Are you sure you want to delete this teacher?"
   Expected: Modal shows teacher name for confirmation
   
3. In modal, click "Cancel" button
   Expected: Modal closes
   Expected: Teacher profile still accessible
   
4. Click Delete button again
   Expected: Confirmation modal appears again
   
5. Click "Confirm Delete" or "Delete Permanently" button
   Expected: Toast shows "Teacher deleted successfully"
   Expected: Redirects to /teachers list page
   
6. Verify teacher removed from list:
   - Scroll through teachers list
   - Look for the deleted teacher's name
   - Expected: Name should NOT appear in list
   
7. Verify direct URL access blocked:
   - Manually type in browser: /teachers/1 (or deleted ID)
   - Expected: Redirects to /teachers or shows 404 page
   
8. Verify database deletion:
   SELECT * FROM teachers WHERE id = 1;
   Expected: Row should be deleted or have status = 'deleted'
```

**Pass Criteria:**
- ✅ Delete button visible and enabled
- ✅ Confirmation modal appears before deletion
- ✅ Modal shows clear confirmation message
- ✅ Deletion succeeds with success message
- ✅ Teacher removed from list page
- ✅ Direct URL access returns 404 or redirects
- ✅ Database record deleted or soft-deleted

---

### SECURITY CHECKS - Teacher Edition

**Test 1: Unauthorized Edit**
```
1. Login as a non-admin user (student or teacher viewing another's profile)
2. Navigate to another teacher's profile: /teachers/2
3. Check Edit button:
   ✅ Button should be DISABLED (grayed out)
   OR
   ✅ Button should be MISSING entirely
   OR
   ✅ Clicking Edit should show error: "You don't have permission"
```

**Test 2: Unauthorized Delete**
```
1. Login as non-admin user
2. Navigate to another teacher's profile: /teachers/2
3. Check Delete button:
   ✅ Button should be DISABLED
   OR
   ✅ Button should be MISSING
   OR
   ✅ Clicking Delete should show error
```

**Pass Criteria:**
- ✅ Edit/Delete buttons disabled for non-owners
- ✅ No permission errors in console
- ✅ API returns 403 Forbidden when unauthorized

---

## 👨‍🎓 STUDENT PROFILE VALIDATION

**URL:** `http://localhost:5173/students/:id`

### Checklist (Similar structure to Teacher)

**Fields to Verify (13 total):**
- ✅ First Name
- ✅ Last Name
- ✅ Email
- ✅ Phone
- ✅ Date of Birth
- ✅ Gender
- ✅ Address
- ✅ Admission Number (🔴 CRITICAL - must not be empty)
- ✅ National ID
- ✅ Grade/Level (🔴 CRITICAL)
- ✅ Class (🔴 CRITICAL)
- ✅ Enrollment Date
- ✅ Status

**Edit Test:**
```
1. Click Edit
2. Modify Grade from "Grade 10" to "Grade 11"
3. Save changes
4. Reload page
5. Verify Grade changed to "Grade 11" ✅
```

**Delete Test:**
```
1. Click Delete
2. Verify confirmation shows student name
3. Click Confirm
4. Verify removed from /students list ✅
5. Verify /students/:id returns 404 ✅
```

---

## 🚗 DRIVER PROFILE VALIDATION

**URL:** `http://localhost:5173/drivers/:id`

### Checklist (17 total fields)

**Critical Fields (must display):**
- ✅ First Name
- ✅ Last Name
- ✅ Email
- ✅ Phone
- ✅ License Number (🔴 CRITICAL)
- ✅ License Expiry (🔴 CRITICAL)
- ✅ Vehicle Registration (🔴 CRITICAL)
- ✅ Status

**Other Fields:**
- ✅ Date of Birth
- ✅ Gender
- ✅ Address
- ✅ Hire Date
- ✅ Employee ID
- ✅ National ID
- ✅ License Class
- ✅ Insurance Provider
- ✅ Insurance Expiry

**Edit Test - License Expiry:**
```
1. Click Edit
2. Find "License Expiry" field
3. Change from "2024-12-31" to "2025-12-31"
4. Save
5. Reload
6. Verify "2025-12-31" displays ✅
```

**Special Check - Insurance Dates:**
```
✅ Verify insurance expiry date displays and is editable
✅ Verify license expiry date displays and is editable
✅ Both dates should have warning if expired
```

---

## 👨‍💼 STAFF PROFILE VALIDATION

**URL:** `http://localhost:5173/staff/:id`

### Checklist (14 total fields)

**Critical Fields:**
- ✅ First Name
- ✅ Last Name
- ✅ Email
- ✅ Phone
- ✅ Department (🔴 CRITICAL)
- ✅ Role (🔴 CRITICAL)
- ✅ Status

**Other Fields:**
- ✅ Date of Birth
- ✅ Gender
- ✅ Address
- ✅ Hire Date
- ✅ Employee ID
- ✅ National ID
- ✅ Reporting To

**Edit Test - Department Change:**
```
1. Click Edit
2. Change Department from "Admin" to "Finance"
3. Save changes
4. Reload
5. Verify Department = "Finance" ✅
```

**Special Check - Hierarchical Data:**
```
✅ "Reporting To" field should display manager name
✅ Should be updateable if user has permissions
```

---

## 👨‍👩‍👧 PARENT PROFILE VALIDATION

**URL:** `http://localhost:5173/parents/:id`

### Checklist (13 total fields)

**Critical Fields:**
- ✅ First Name
- ✅ Last Name
- ✅ Email
- ✅ Phone
- ✅ Status

**Contact Fields:**
- ✅ Alternate Phone
- ✅ Work Phone
- ✅ Address

**Professional Fields:**
- ✅ Occupation
- ✅ Employer
- ✅ Work Phone

**Identity Fields:**
- ✅ National ID
- ✅ Date of Birth
- ✅ Gender

**Edit Test - Occupation:**
```
1. Click Edit
2. Change Occupation from "Engineer" to "Manager"
3. Save
4. Reload
5. Verify Occupation = "Manager" ✅
```

**Special Check - Student Linking:**
```
✅ Verify linked students display on profile
✅ Check if edit allows adding/removing students
✅ Verify fees summary displays correctly
```

---

## 🧬 CROSS-USER-TYPE TEST MATRIX

Run this test to verify consistency across all profile types:

| Action | Teacher | Student | Driver | Staff | Parent |
|--------|---------|---------|--------|-------|--------|
| View Profile | ✅ | ✅ | ✅ | ✅ | ✅ |
| All Fields Display | ✅ | ✅ | ✅ | ✅ | ✅ |
| Edit Button Appears | ✅ | ✅ | ✅ | ✅ | ✅ |
| Fields Become Editable | ✅ | ✅ | ✅ | ✅ | ✅ |
| Save Changes Persist | ✅ | ✅ | ✅ | ✅ | ✅ |
| Delete Button Appears | ✅ | ✅ | ✅ | ✅ | ✅ |
| Confirmation Modal | ✅ | ✅ | ✅ | ✅ | ✅ |
| Deletion Removes Record | ✅ | ✅ | ✅ | ✅ | ✅ |

**Result:** If all ✅, system is production ready!

---

## 🔍 AUTOMATED QUICK CHECK

Run this command to check all profiles at once:

```bash
# Run all profile tests
npx playwright test profile_validation.playwright.ts

# Get summary report
npx playwright test profile_validation.playwright.ts --reporter=list
```

---

## 📊 TEST RESULT TEMPLATE

Copy this template and fill in results for documentation:

```markdown
# PROFILE VALIDATION TEST RESULTS
Date: January 22, 2026

## TEACHER PROFILE
- View Profile: ✅/❌
- All Fields: ✅/❌
- Edit Works: ✅/❌
- Delete Works: ✅/❌

## STUDENT PROFILE
- View Profile: ✅/❌
- All Fields: ✅/❌
- Edit Works: ✅/❌
- Delete Works: ✅/❌

## DRIVER PROFILE
- View Profile: ✅/❌
- All Fields: ✅/❌
- Edit Works: ✅/❌
- Delete Works: ✅/❌

## STAFF PROFILE
- View Profile: ✅/❌
- All Fields: ✅/❌
- Edit Works: ✅/❌
- Delete Works: ✅/❌

## PARENT PROFILE
- View Profile: ✅/❌
- All Fields: ✅/❌
- Edit Works: ✅/❌
- Delete Works: ✅/❌

## OVERALL RESULT
Total Tests: 20
Passed: __/20
Failed: __/20
Pass Rate: __ %

Status: ✅ PASS / ❌ FAIL / ⚠️ PARTIAL

## Notes
- Any issues found: ___
- Screenshots attached: ___
- Signed off by: ___
- Date: ___
```

---

## ⚡ Quick Validation Script

```bash
#!/bin/bash
# Run all profile validations in sequence

echo "🧪 Starting Profile Validation Tests..."

echo "1️⃣ Teacher Profile..."
npx playwright test -g "TEACHER PROFILE" profile_validation.playwright.ts

echo "2️⃣ Student Profile..."
npx playwright test -g "STUDENT PROFILE" profile_validation.playwright.ts

echo "3️⃣ Driver Profile..."
npx playwright test -g "DRIVER PROFILE" profile_validation.playwright.ts

echo "4️⃣ Staff Profile..."
npx playwright test -g "STAFF PROFILE" profile_validation.playwright.ts

echo "5️⃣ Parent Profile..."
npx playwright test -g "PARENT PROFILE" profile_validation.playwright.ts

echo "✅ All validations complete!"
```

---

## 🎯 FINAL SIGN-OFF

When all tests pass:

```
✅ TEACHER PROFILE         - 100% (View, Edit, Delete working)
✅ STUDENT PROFILE         - 100% (View, Edit, Delete working)
✅ DRIVER PROFILE          - 100% (View, Edit, Delete working)
✅ STAFF PROFILE           - 100% (View, Edit, Delete working)
✅ PARENT PROFILE          - 100% (View, Edit, Delete working)

════════════════════════════════════════════════════════════

🎯 OVERALL STATUS: ✅ PRODUCTION READY

All 5 user profile types validated:
- View: 100% completeness verified ✅
- Edit: Changes persist verified ✅
- Delete: Removal verified ✅
- Security: Permissions enforced ✅

Ready for production deployment! 🚀
```

---

Generated: January 22, 2026  
Maintainer: Quality Assurance Team
