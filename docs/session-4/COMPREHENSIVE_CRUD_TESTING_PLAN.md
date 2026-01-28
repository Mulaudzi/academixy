# Comprehensive CRUD Testing Plan

## Overview
Testing Create (POST), Read (GET), Update (PUT), and Delete (DELETE) operations across all major entities.

---

## CREATE (POST) Endpoints - Testing & Fixes Required

### Tier 1: Critical Entities (Must Work)

#### 1. POST /api/students
**Status**: 🔴 Ready to test (after deployment)
**Test Data**:
```json
{
  "first_name": "John",
  "last_name": "Doe",
  "email": "john.doe@school.com",
  "date_of_birth": "2010-05-15",
  "gender": "male",
  "school_id": 1
}
```
**Expected**: 201 Created with student_code + user_code generated
**Fixed By**: StudentController.php (generateCode added)

#### 2. POST /api/teachers
**Status**: 🔴 Ready to test
**Test Data**:
```json
{
  "first_name": "Jane",
  "last_name": "Smith",
  "email": "jane.smith@school.com",
  "school_id": 1
}
```
**Expected**: 201 Created with teacher_code + user_code generated
**Fixed By**: TeacherController.php (generateCode added)

#### 3. POST /api/classes
**Status**: 🔴 Ready to test
**Test Data**:
```json
{
  "name": "Form 1A",
  "grade": "10",
  "capacity": 30,
  "school_id": 1
}
```
**Expected**: 201 Created with class_code generated
**Fixed By**: ClassController.php (generateCode added)

#### 4. POST /api/subjects
**Status**: 🔴 Ready to test
**Test Data**:
```json
{
  "name": "Mathematics",
  "code": "MATH",
  "school_id": 1
}
```
**Expected**: 201 Created with subject_code generated
**Fixed By**: SubjectController.php (generateCode added)

#### 5. POST /api/exams
**Status**: 🔴 Ready to test
**Test Data**:
```json
{
  "title": "Mid-Year Exams",
  "start_date": "2024-06-15",
  "end_date": "2024-06-30",
  "school_id": 1
}
```
**Expected**: 201 Created with exam_code generated
**Fixed By**: ExamController.php (generateCode added)

### Tier 2: Secondary Entities

#### 6. POST /api/assignments
**Status**: 🔴 Ready to test
**Test Data**: Title, description, due_date, subject_id
**Fixed By**: AssignmentController.php

#### 7. POST /api/events
**Status**: 🔴 Ready to test
**Test Data**: Title, start_date, event_type
**Fixed By**: EventController.php

#### 8. POST /api/grades
**Status**: 🔴 Ready to test
**Test Data**: Student_id, exam_id, marks_obtained
**Fixed By**: GradeController.php

#### 9. POST /api/attendance
**Status**: 🔴 Ready to test
**Test Data**: Student_id, date, status (present/absent/late)
**Fixed By**: AttendanceController.php

#### 10. POST /api/staff
**Status**: 🔴 Ready to test
**Test Data**: First_name, last_name, position
**Fixed By**: StaffController.php

#### 11. POST /api/parents
**Status**: 🔴 Ready to test
**Test Data**: First_name, last_name, email, phone
**Fixed By**: ParentController.php

### Tier 3: Advanced Entities

#### 12. POST /api/library/books
**Status**: 🔴 Ready to test
**Fixed By**: LibraryController.php

#### 13. POST /api/timetables
**Status**: 🔴 Ready to test
**Fixed By**: TimetableController.php

#### 14. POST /api/transport/routes
**Status**: 🔴 Ready to test
**Fixed By**: TransportController.php

#### 15. POST /api/transport/vehicles
**Status**: 🔴 Ready to test
**Fixed By**: TransportController.php

#### 16. POST /api/discipline
**Status**: 🔴 Ready to test
**Fixed By**: DisciplineController.php

#### 17. POST /api/alumni
**Status**: 🔴 Ready to test
**Fixed By**: AlumniController.php

---

## DELETE Endpoints - Testing & Fixes Required

### Critical DELETE Operations

#### DELETE /api/students/{id}
**Status**: ⚠️ Not tested yet
**Action**: Remove student record
**Expected**: 200 OK with success message
**Potential Issues**:
- Foreign key constraints (linked to grades, attendance, etc.)
- Need to cascade delete or prevent deletion if linked records exist

#### DELETE /api/teachers/{id}
**Status**: ⚠️ Not tested yet
**Potential Issues**:
- Linked to classes, timetables, grades
- Cascade delete necessary

#### DELETE /api/classes/{id}
**Status**: ⚠️ Not tested yet
**Potential Issues**:
- Linked to students, timetables, exams

#### DELETE /api/subjects/{id}
**Status**: ⚠️ Not tested yet
**Potential Issues**:
- Linked to exams, grades, assignments, timetables

#### DELETE /api/exams/{id}
**Status**: ⚠️ Not tested yet
**Potential Issues**:
- Linked to grades, assignments

#### DELETE /api/events/{id}
**Status**: ⚠️ Not tested yet

#### DELETE /api/grades/{id}
**Status**: ⚠️ Not tested yet

#### DELETE /api/attendance/{id}
**Status**: ⚠️ Not tested yet

---

## UPDATE (PUT) Endpoints - Testing & Fixes Required

### Update Operations

#### PUT /api/students/{id}
**Status**: ⚠️ Not tested yet
**Test Data**: Partial updates (first_name, email, etc.)

#### PUT /api/teachers/{id}
**Status**: ⚠️ Not tested yet

#### PUT /api/classes/{id}
**Status**: ⚠️ Not tested yet

#### PUT /api/grades/{id}
**Status**: ⚠️ Not tested yet

---

## Frontend Button Testing

### Pages to Test

#### 1. Students Page
**Buttons to Test**:
- [ ] "Add New Student" button - should open modal/form
- [ ] "Edit" button - should open edit form
- [ ] "Delete" button - should show confirmation, then delete
- [ ] "View Details" button - should show student profile
- [ ] "Assign to Class" button
- [ ] "View Attendance" button

#### 2. Teachers Page
**Buttons to Test**:
- [ ] "Add New Teacher" button
- [ ] "Edit" button
- [ ] "Delete" button
- [ ] "Assign Subjects" button
- [ ] "Assign Classes" button
- [ ] "View Schedule" button

#### 3. Classes Page
**Buttons to Test**:
- [ ] "Add New Class" button
- [ ] "Edit" button
- [ ] "Delete" button
- [ ] "Add Student" button
- [ ] "View Timetable" button
- [ ] "Manage Subjects" button

#### 4. Subjects Page
**Buttons to Test**:
- [ ] "Add New Subject" button
- [ ] "Edit" button
- [ ] "Delete" button
- [ ] "View Exams" button
- [ ] "View Teachers" button

#### 5. Exams Page
**Buttons to Test**:
- [ ] "Add New Exam" button
- [ ] "Edit" button
- [ ] "Delete" button
- [ ] "Add Questions" button
- [ ] "View Grades" button
- [ ] "Print Report" button

#### 6. Grades Page
**Buttons to Test**:
- [ ] "Add Grade" button
- [ ] "Edit" button
- [ ] "Delete" button
- [ ] "Calculate Statistics" button
- [ ] "Print Report" button

#### 7. Attendance Page
**Buttons to Test**:
- [ ] "Mark Attendance" button
- [ ] "Bulk Mark" button
- [ ] "Edit" button
- [ ] "Delete" button
- [ ] "Generate Report" button

#### 8. Events Page
**Buttons to Test**:
- [ ] "Add Event" button
- [ ] "Edit" button
- [ ] "Delete" button
- [ ] "Add Reminder" button
- [ ] "Send Notification" button

#### 9. Staff Page
**Buttons to Test**:
- [ ] "Add Staff" button
- [ ] "Edit" button
- [ ] "Delete" button
- [ ] "View Payroll" button
- [ ] "Assign Duties" button

#### 10. Parents Page
**Buttons to Test**:
- [ ] "Add Parent" button
- [ ] "Edit" button
- [ ] "Delete" button
- [ ] "Link Student" button
- [ ] "Send Message" button

---

## Testing Sequence

### Phase 1: Deploy Fixes (Prerequisites)
- [ ] Upload 20 modified PHP controller files
- [ ] Verify deployment successful

### Phase 2: POST Testing (Create Operations)
- [ ] Test each POST endpoint with valid data
- [ ] Verify codes generated (student_code, teacher_code, etc.)
- [ ] Test edge cases (missing required fields, invalid data)
- [ ] Test duplicate prevention (if applicable)

### Phase 3: GET Testing (Read Operations)
- [ ] Verify simplified GET queries work
- [ ] Test pagination and filtering
- [ ] Test search functionality

### Phase 4: PUT Testing (Update Operations)
- [ ] Test updating each entity type
- [ ] Verify partial updates work
- [ ] Test validation on updates

### Phase 5: DELETE Testing (Delete Operations)
- [ ] Test deleting records
- [ ] Check foreign key constraint handling
- [ ] Test cascade delete behavior
- [ ] Verify audit logs recorded

### Phase 6: Frontend Button Testing
- [ ] Test all Add/Create buttons
- [ ] Test all Edit buttons
- [ ] Test all Delete buttons
- [ ] Verify modals open correctly
- [ ] Verify data persists after operations
- [ ] Check error handling and messages

---

## Issues to Fix

### Priority 1 (Critical)
- [ ] POST endpoints not generating codes (FIXED locally)
- [ ] GET endpoints with 500 errors (FIXED locally)
- [ ] Frontend Add buttons not working
- [ ] Frontend Delete buttons not removing data

### Priority 2 (High)
- [ ] DELETE endpoints cascade delete issues
- [ ] PUT/UPDATE validation
- [ ] Confirmation dialogs on delete
- [ ] Error messages unclear

### Priority 3 (Medium)
- [ ] Pagination on list pages
- [ ] Search/filter functionality
- [ ] Export/Print buttons
- [ ] Bulk operations

---

## Success Criteria

✓ All POST endpoints create records with codes
✓ All GET endpoints return 200 OK
✓ All PUT endpoints update records
✓ All DELETE endpoints remove records
✓ All frontend buttons functional
✓ All modals/forms work correctly
✓ All error messages display properly
✓ No 500 errors on main operations
✓ Database constraints respected
✓ Audit logs recorded

