# Comprehensive Runtime Testing Guide

## Quick Testing Checklist

This guide provides step-by-step instructions for thoroughly testing every page and process in Academixy to identify breaking issues before production.

---

## Phase 1: Automated Testing (30 minutes)

### Run Complete Test Suite
1. Go to **Developer Tools → Automated Test Dashboard**
2. Click the **Play** (Run All Tests) button
3. Wait for all 100+ tests to complete
4. Review the summary statistics at the top
5. Check **Failed Tests** section for any ❌ marks
6. Note any **Warnings** (⚠️) for later investigation

### Expected Results
- ✅ Pass Rate: 95%+ 
- ✅ Failed Tests: Should be 0-5 (acceptable edge cases)
- ✅ Warnings: May vary based on data state

### Document Failures
For each failed test:
1. Click the test result to expand
2. Copy the error (📋 button)
3. Note the suggested fix
4. Create a list for Phase 2 investigation

---

## Phase 2: Manual Role-Based Testing

### For Each User Role (70 minutes total)

#### 2.1 Developer Role Testing (10 minutes)
1. Ensure logged in as `developer@academixy.com`
2. Check sidebar has all 6 menu sections:
   - Dashboard
   - People
   - Admissions
   - Academics
   - Finance
   - Developer Tools

3. Click each menu item and verify:
   - ✅ Page loads without errors
   - ✅ No red error messages
   - ✅ No NaN values in numbers
   - ✅ Data displays correctly

4. Test Developer Tools:
   - Open Automated Test Dashboard - verify interface loads
   - Open Test Agent - verify role selector works
   - Open API Tester - verify endpoint list loads
   - Open Schema Editor - verify tables list loads

**Critical Developer Actions:**
- ✅ Can access all admin features
- ✅ Can modify system settings
- ✅ Can run diagnostics
- ✅ Can see all user data

#### 2.2 Admin Role Testing (10 minutes)
1. Switch to admin role (or test as admin user if available)
2. Check sidebar has 5 menu sections:
   - Dashboard
   - People
   - Admissions
   - Academics
   - Finance
   - Settings

3. For each section, test:
   - ✅ Page loads completely
   - ✅ Data tables display with data
   - ✅ Search/filter works
   - ✅ Numbers are correct (no NaN)

**Critical Admin Workflows:**
- [ ] Create new student record - verify saved
- [ ] View student details - verify data displays
- [ ] Submit grades - verify persisted
- [ ] Create invoice - verify calculations correct
- [ ] Process payment - verify payment recorded
- [ ] View reports - verify data displays

#### 2.3 Teacher Role Testing (10 minutes)
1. Switch to teacher role
2. Check sidebar has 4 menu sections:
   - Dashboard
   - My Students
   - Academics
   - Attendance

3. Test each section:

**Dashboard:**
- ✅ Student statistics display
- ✅ Upcoming classes show
- ✅ Pending tasks visible

**My Students:**
- ✅ Student list loads
- ✅ Click student name → profile loads
- ✅ Can see student academic history

**Academics:**
- ✅ Classes list displays
- ✅ Grades table loads
- ✅ Can open grade entry form
- ✅ Can submit grades
- ✅ Submitted grades persist

**Attendance:**
- ✅ Attendance list displays
- ✅ Can mark attendance
- ✅ Attendance marks save correctly

**Critical Teacher Workflows:**
- [ ] Navigate to class → students display
- [ ] Click student → view profile → no errors
- [ ] Open grade entry → enter grades → submit → verify persistence
- [ ] Mark attendance → submit → verify saved

#### 2.4 Student Role Testing (10 minutes)
1. Switch to student role
2. Check sidebar has 4 menu sections:
   - Dashboard
   - My Academics
   - My Attendance
   - Campus

3. Test each section:

**Dashboard:**
- ✅ Personal stats display correctly
- ✅ Course list shows assigned classes
- ✅ Attendance percentage shows

**My Academics:**
- ✅ Enrolled courses display
- ✅ Grade history shows
- ✅ Transcripts generate without errors
- ✅ Numbers display correctly (no NaN)

**My Attendance:**
- ✅ Attendance records display
- ✅ Attendance percentage calculates correctly
- ✅ Historical data shows

**Campus:**
- ✅ Campus news loads
- ✅ Event calendar displays
- ✅ Can view event details

**Critical Student Workflows:**
- [ ] View dashboard → all stats show
- [ ] View academics → grades display correctly
- [ ] View attendance → percentage calculates
- [ ] Check course calendar → events display

#### 2.5 Parent Role Testing (10 minutes)
1. Switch to parent role
2. Check sidebar has 3 menu sections:
   - Dashboard
   - Child Academics
   - Fees & Payments

3. Test each section:

**Dashboard:**
- ✅ Children list displays
- ✅ Quick stats show for each child
- ✅ Pending actions highlighted

**Child Academics:**
- ✅ Can select child from dropdown
- ✅ Child's grades display
- ✅ Attendance information shows
- ✅ No personal student data visible (privacy)

**Fees & Payments:**
- ✅ Invoice list displays
- ✅ Payment history shows
- ✅ Outstanding balance calculates correctly
- ✅ Can download invoice PDF

**Critical Parent Workflows:**
- [ ] View child's dashboard → grades visible
- [ ] View fees → balance correct
- [ ] Download invoice → PDF generates
- [ ] Make payment → transaction records

#### 2.6 Staff Role Testing (10 minutes)
1. Switch to staff role
2. Check sidebar has 3 menu sections:
   - Dashboard
   - Staff Management
   - Finance
   - Campus

3. Test each section as applicable

#### 2.7 Master Role Testing (10 minutes)
1. Switch to master role
2. Check sidebar has 3 menu sections:
   - Dashboard
   - People
   - Schools

3. Test each section:

**Dashboard:**
- ✅ System-wide statistics display
- ✅ All schools statistics visible
- ✅ Performance metrics show

**Schools:**
- ✅ All schools in system list
- ✅ Can view school details
- ✅ Can create new school
- ✅ School isolation verified (no cross-school data)

---

## Phase 3: Critical Workflow Testing (60 minutes)

### 3.1 Complete Student Journey (20 minutes)

**Path:** Admission → Class Assignment → Grading → Report → Payment

1. **Admissions:**
   - [ ] Create new student application
   - [ ] Fill all required fields
   - [ ] Submit application
   - [ ] Verify saved in admissions list
   - [ ] Approve application
   - [ ] Verify student now in students list

2. **Class Assignment:**
   - [ ] Assign student to class
   - [ ] Verify class assignment persists
   - [ ] Student can see their class

3. **Grading:**
   - [ ] Teacher submits grade for student
   - [ ] Verify grade visible to teacher, student, parent
   - [ ] Check grade calculations are correct
   - [ ] Verify no NaN values in calculations

4. **Report:**
   - [ ] Generate student report
   - [ ] Verify all data displays
   - [ ] Export as PDF - verify generates correctly
   - [ ] Check all numbers format properly

5. **Payment:**
   - [ ] Create invoice for student
   - [ ] Verify amount calculates correctly
   - [ ] Parent sees invoice in fees list
   - [ ] Student processes payment
   - [ ] Verify payment recorded and balance updates

### 3.2 Grade Submission Workflow (15 minutes)

**Path:** Teacher submits grades → Grades appear in student profile → Appear in reports

1. **Teacher Perspective:**
   - [ ] Navigate to class
   - [ ] Click "Enter Grades"
   - [ ] Enter grades for all students
   - [ ] Check calculations correct
   - [ ] Submit grades
   - [ ] Verify saved

2. **Immediate Verification:**
   - [ ] Logout and login as student
   - [ ] Check grades appear in "My Academics"
   - [ ] Verify all values are correct
   - [ ] Check no NaN appears
   - [ ] Check GPA calculated correctly

3. **Report Verification:**
   - [ ] Generate transcript/report
   - [ ] Verify grades included
   - [ ] Verify calculations correct
   - [ ] Export PDF and verify format

### 3.3 Attendance Tracking Workflow (15 minutes)

**Path:** Mark Attendance → Calculate Percentage → Show in Reports

1. **Mark Attendance:**
   - [ ] Teacher opens attendance for class
   - [ ] Mark students present/absent
   - [ ] Submit attendance
   - [ ] Verify saved

2. **Student Verification:**
   - [ ] Student logs in
   - [ ] Navigate to "My Attendance"
   - [ ] Check attendance records
   - [ ] Verify percentage calculates correctly
   - [ ] No NaN in percentage

3. **Report Verification:**
   - [ ] Generate attendance report
   - [ ] Verify all records included
   - [ ] Check calculations

### 3.4 Payments & Invoicing Workflow (15 minutes)

**Path:** Create Invoice → Parent Views → Process Payment → Confirm

1. **Create Invoice:**
   - [ ] Admin creates invoice
   - [ ] Set amount
   - [ ] Add description
   - [ ] Verify calculations (subtotal, VAT, total)
   - [ ] Submit invoice
   - [ ] Check saved in invoices list

2. **Parent Views Invoice:**
   - [ ] Parent logs in
   - [ ] Navigate to Fees & Payments
   - [ ] Invoice visible in list
   - [ ] Invoice amount displays correctly
   - [ ] Can view invoice details

3. **Process Payment:**
   - [ ] Parent initiates payment
   - [ ] Choose payment method
   - [ ] Verify amount correct
   - [ ] Process payment
   - [ ] Verify payment confirmation

4. **Admin Verification:**
   - [ ] Admin views payment records
   - [ ] Payment shows in system
   - [ ] Invoice marked as paid
   - [ ] Outstanding balance updated correctly

---

## Phase 4: Data Persistence Testing (40 minutes)

### 4.1 Student Data Persistence (8 minutes)

Create and verify student data persists:

1. **Create Student:**
   - [ ] Go to Students
   - [ ] Click "New Student"
   - [ ] Fill all required fields:
     - First Name: `TestFirst`
     - Last Name: `TestLast`
     - DOB: Pick date
     - Email: `test@example.com`
   - [ ] Submit

2. **Verify Creation:**
   - [ ] Student appears in students list
   - [ ] Can search for student by name
   - [ ] Click student → details display

3. **Update Student:**
   - [ ] Edit student information
   - [ ] Change phone number
   - [ ] Save changes

4. **Verify Update:**
   - [ ] Refresh page
   - [ ] Student still exists
   - [ ] Updated phone displays
   - [ ] No data lost

5. **Delete (if policy allows):**
   - [ ] Click delete
   - [ ] Verify confirmation
   - [ ] Delete confirmed
   - [ ] Student removed from list

### 4.2 Grade Data Persistence (8 minutes)

1. **Submit Grade:**
   - [ ] Navigate to grade entry
   - [ ] Select student
   - [ ] Enter grade (e.g., 85)
   - [ ] Add comment (e.g., "Excellent work")
   - [ ] Submit

2. **Immediate Verification:**
   - [ ] Grade appears in teacher's view
   - [ ] Correct value shows

3. **Session Persistence:**
   - [ ] Close browser/logout
   - [ ] Login again
   - [ ] Navigate to same student
   - [ ] Grade still there
   - [ ] Comment still visible

4. **Student View:**
   - [ ] Login as student
   - [ ] Check My Academics
   - [ ] Grade visible
   - [ ] No data corruption

### 4.3 Attendance Persistence (8 minutes)

1. **Mark Attendance:**
   - [ ] Open attendance
   - [ ] Mark 5 students present, 2 absent
   - [ ] Submit

2. **Verify Saved:**
   - [ ] Attendance shows in records
   - [ ] Correct counts display

3. **Refresh Persistence:**
   - [ ] Refresh page
   - [ ] Attendance still shows
   - [ ] Counts correct

4. **Next Day:**
   - [ ] Mark new attendance for different students
   - [ ] Submit
   - [ ] Previous day's attendance still there
   - [ ] New attendance separate

### 4.4 Invoice Persistence (8 minutes)

1. **Create Invoice:**
   - [ ] Go to Invoices
   - [ ] Click New Invoice
   - [ ] Select student
   - [ ] Add items:
     - Tuition: 5000
     - Fees: 500
   - [ ] VAT rate: 10%
   - [ ] Verify calculations:
     - Subtotal: 5500
     - VAT: 550
     - Total: 6050
   - [ ] Submit

2. **Verify Calculations:**
   - [ ] Total shows 6050
   - [ ] No NaN values
   - [ ] All amounts correct

3. **Persistence Check:**
   - [ ] Refresh page
   - [ ] Invoice still shows
   - [ ] Amounts unchanged

4. **Payment Made:**
   - [ ] Mark payment received
   - [ ] Remaining balance: 0
   - [ ] Refresh
   - [ ] Status still "Paid"
   - [ ] Balance still 0

---

## Phase 5: UI/UX Error Detection (50 minutes)

### 5.1 All Pages Rendering Check

For each page in the system, verify:
- [ ] Page title visible
- [ ] No console JavaScript errors
- [ ] No red error banners
- [ ] Data displays (not blank)
- [ ] No "undefined" text
- [ ] No "NaN" values
- [ ] Numbers format correctly
- [ ] Tables have data
- [ ] Buttons are clickable
- [ ] Forms are usable

**Use browser Developer Tools (F12):**
1. Open Console tab
2. Look for red error messages
3. Each red error = potential issue

### 5.2 Number Formatting Check

Check these specific pages for NaN/Infinity:

1. **Dashboard:**
   - [ ] Total students: Shows number
   - [ ] Total teachers: Shows number
   - [ ] Student attendance %: Shows percentage
   - [ ] Teacher rating: Shows 0-5 or N/A
   - [ ] Total fees collected: Shows currency
   - [ ] Monthly revenue: Shows number

2. **Analytics:**
   - [ ] Monthly revenue: Shows number
   - [ ] Student growth: Shows percentage
   - [ ] Attendance rate: Shows percentage
   - [ ] Payment collection: Shows percentage

3. **Reports:**
   - [ ] All totals show numbers
   - [ ] All percentages show valid values
   - [ ] All currency shows formatted
   - [ ] No decimals showing as NaN

4. **Invoices:**
   - [ ] Subtotal: Shows number
   - [ ] Tax amount: Shows number
   - [ ] Total: Shows number
   - [ ] Discount applied: Shows number

5. **Student Profile:**
   - [ ] GPA: Shows valid number or N/A
   - [ ] Attendance: Shows percentage
   - [ ] Years registered: Shows number

### 5.3 Form Validation Testing

For each form in system:

1. **Student Form:**
   - [ ] Submit empty → shows validation
   - [ ] Invalid email → shows error
   - [ ] Submit valid → saves
   - [ ] Verification message displays

2. **Grade Form:**
   - [ ] Grade < 0 → validation error
   - [ ] Grade > 100 → validation error
   - [ ] Valid grade → saves
   - [ ] Comment optional but saves if provided

3. **Invoice Form:**
   - [ ] Negative amount → validation error
   - [ ] VAT > 100% → validation error
   - [ ] Valid invoice → calculations correct and saves

4. **Payment Form:**
   - [ ] Amount mismatch → error
   - [ ] Valid payment → processes
   - [ ] Confirmation shows

### 5.4 Mobile Responsiveness Check

Test on mobile (or use browser mobile view: F12 → Toggle device toolbar):

For each key page:
1. [ ] Page loads in mobile view
2. [ ] Text readable (no too small)
3. [ ] Buttons tappable (large enough)
4. [ ] Forms fill correctly
5. [ ] Tables scroll horizontally (if needed)
6. [ ] Menus collapse properly
7. [ ] No horizontal scrolling on content

---

## Phase 6: Edge Cases & Error Scenarios (30 minutes)

### 6.1 Network Error Handling

1. **Offline Scenario:**
   - [ ] Disconnect internet
   - [ ] Try to load page → shows error message
   - [ ] Try to submit form → shows error
   - [ ] Reconnect internet
   - [ ] Page reloads/refreshes correctly

2. **Slow Network:**
   - [ ] Use DevTools to throttle connection
   - [ ] Load page → shows loading state
   - [ ] Can cancel loading
   - [ ] Page eventually loads

### 6.2 Invalid Data Handling

1. **Null/Empty Values:**
   - [ ] Student with no phone → no error
   - [ ] Student with no middle name → saves fine
   - [ ] Grade with no comment → saves fine

2. **Invalid Calculations:**
   - [ ] Division by zero → shows 0 or N/A, not NaN
   - [ ] Missing values in average → skips gracefully
   - [ ] Null rating → shows N/A, not NaN

### 6.3 Concurrent Operations

1. **Multiple Tabs:**
   - [ ] Open same page in 2 tabs
   - [ ] Edit data in tab 1
   - [ ] Refresh tab 2
   - [ ] Tab 2 shows updated data

2. **Quick Submissions:**
   - [ ] Fill form quickly
   - [ ] Click submit multiple times rapidly
   - [ ] Should save once, not duplicate
   - [ ] Button disables after first click

### 6.4 Large Data Sets

1. **Long Lists:**
   - [ ] Load list with 1000+ items
   - [ ] Page doesn't crash
   - [ ] Can scroll smoothly
   - [ ] Search still works
   - [ ] Can select items

2. **Export Large Data:**
   - [ ] Export 5000 students to PDF
   - [ ] Should complete
   - [ ] PDF opens and is readable

---

## Phase 7: Security Testing (20 minutes)

### 7.1 Permission Testing

1. **Teacher Can't Access:**
   - [ ] Cannot access admin panel
   - [ ] Cannot view all students (only their class)
   - [ ] Cannot change grades other teachers entered
   - [ ] Cannot export salary data

2. **Student Can't Access:**
   - [ ] Cannot view other students' grades
   - [ ] Cannot view financial records
   - [ ] Cannot change their own grades
   - [ ] Cannot access admin pages

3. **Parent Isolation:**
   - [ ] Can only see their own child's data
   - [ ] Cannot see other parents' children
   - [ ] Cannot modify fees

### 7.2 API Access Testing

Use API Tester to verify:

1. **Public Endpoints:**
   - [ ] `/auth/login` → works without token
   - [ ] `/health` → returns status

2. **Protected Endpoints:**
   - [ ] `/students` without token → 401 Unauthorized
   - [ ] `/students` with invalid token → 401
   - [ ] `/students` with valid token → works

3. **Role-Restricted Endpoints:**
   - [ ] Admin endpoint as teacher → 403 Forbidden
   - [ ] Admin endpoint as admin → works
   - [ ] Teacher endpoint as student → 403

---

## Phase 8: Performance Testing (20 minutes)

### 8.1 Load Time Monitoring

Use API Tester or browser DevTools:

1. **Page Load Times:**
   - [ ] Dashboard loads in < 2 seconds
   - [ ] Student list loads in < 3 seconds
   - [ ] Reports page loads in < 4 seconds
   - [ ] Analytics loads in < 5 seconds

2. **API Response Times:**
   - [ ] GET requests: < 500ms (good), < 1000ms (acceptable)
   - [ ] POST requests: < 1000ms
   - [ ] Large list requests: < 2000ms

### 8.2 Database Performance

1. **Query Execution:**
   - [ ] Search student by name: < 500ms
   - [ ] Generate report: < 3 seconds
   - [ ] Export PDF: < 5 seconds

---

## Phase 9: Test Results Documentation

### For Each Test Phase, Document:

1. **Test Name:** e.g., "Student CRUD Workflow"
2. **Status:** PASS / FAIL / WARNING
3. **Duration:** How long it took
4. **Issues Found:** (if any)
5. **Evidence:** Screenshots of errors
6. **Reproduction:** Steps to reproduce issue

### Create a Test Report

Example format:

```
TEST REPORT - ACADEMIXY RUNTIME TESTING
Generated: 2024-01-15
Environment: Production API

PHASE 1: AUTOMATED TESTING
Status: PASS
- 112 tests run
- 108 passed (96.4%)
- 4 warnings
- 0 failures

PHASE 2: ROLE-BASED TESTING
Status: PASS (with issues)
- Developer role: ✅ All functions working
- Admin role: ✅ All functions working
- Teacher role: ✅ All functions working
- Student role: ⚠️ Attendance percentage shows NaN
- Parent role: ✅ All functions working

Issue Found:
- Page: Student Attendance
- Symptom: Attendance percentage shows "NaN%" instead of "95%"
- Reproduction: Login as student → My Attendance → view percentage
- Impact: Medium - Data is there, just not formatted
- Fix: Check formatPercentage() function for null check

PHASE 3: CRITICAL WORKFLOWS
Status: PASS
- All enrollment workflows complete successfully
- Payment processing works end-to-end
- Grade submission persists correctly

PHASE 4: DATA PERSISTENCE
Status: PASS
- All CRUD operations persist correctly
- No data loss on refresh
- No data corruption detected

PHASE 5: UI/UX
Status: WARNING
- Most pages render correctly
- 3 NaN issues detected
- All numbers format properly after fixes

PHASE 6: EDGE CASES
Status: PASS
- Error handling works
- Validation prevents invalid data
- Concurrent operations handled

PHASE 7: SECURITY
Status: PASS
- Role-based access working
- Permission denied for unauthorized access
- API requires authentication

PHASE 8: PERFORMANCE
Status: PASS
- Page loads within target times
- API responses fast
- No performance bottlenecks

OVERALL STATUS: ✅ PRODUCTION READY
- Ready for deployment
- Minor UI issues fixed
- All critical workflows verified
```

---

## Completion Checklist

- [ ] Phase 1: All automated tests pass
- [ ] Phase 2: All roles tested successfully
- [ ] Phase 3: All workflows complete without errors
- [ ] Phase 4: Data persists correctly
- [ ] Phase 5: All UI renders properly
- [ ] Phase 6: Edge cases handled gracefully
- [ ] Phase 7: Security verified
- [ ] Phase 8: Performance acceptable
- [ ] Phase 9: Test report documented
- [ ] Issues logged with severity
- [ ] Critical issues fixed
- [ ] Final verification pass completed

---

## Support Resources

1. **Error Messages:** See DEVELOPER_TOOLS_GUIDE.md
2. **Test Failures:** Check suggested fixes in Automated Test Dashboard
3. **API Issues:** Use API Tester to debug endpoints
4. **Database Issues:** Check Schema Editor for relationships
5. **Performance Issues:** Use browser DevTools Network tab

---

**Testing Date:** _________________
**Tester:** _________________
**Status:** _________________
**Sign-Off:** _________________

