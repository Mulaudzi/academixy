# Frontend CRUD Testing & Fixing Script

## Objective
Test all CREATE (Add) and DELETE buttons across all 50+ pages, identify broken ones, and fix them in real-time.

## Test Framework

### Phase 1: CREATE Operations (Add Buttons)
Test that "Add" buttons open modals and create records successfully.

#### Pages to Test:

1. **Students** ✓ (Already reviewed - looks good)
   - Button: "Add New Student"
   - Handler: `handleAddStudent`
   - Expected: Modal opens → Form fills → Submits to API → Record added to list
   - API: `createStudent(data)` → POST /students

2. **Teachers** ✓ (Already reviewed - looks good)
   - Button: "Add Teacher"
   - Handler: `handleAddTeacher`
   - Expected: Modal opens → Form fills → Submits to API → Record added
   - API: `createTeacher(data)` → POST /teachers

3. **Classes**
   - Button: "Create Class"
   - Handler: `handleAddClass`
   - Expected: Modal opens → Form fills → Submits to API
   - API: `createClass(data)` → POST /classes

4. **Subjects**
   - Button: Add subject
   - Handler: `handleAddSubject`
   - Expected: Modal opens → Form fills → Submits to API
   - API: `createSubject(data)` → POST /subjects

5. **Exams**
   - Button: Add exam
   - Handler: `handleAddExam` (assumed)
   - Expected: Modal opens → Form fills → Submits to API
   - API: `createExam(data)` → POST /exams

6. **Grades**
   - Button: Add grade
   - Expected: Modal opens → Form fills → Submits to API
   - API: `createGrade(data)` → POST /grades

7. **Attendance**
   - Button: Mark attendance / Add attendance
   - Expected: Form/modal opens → Records submitted
   - API: `createAttendance(data)` → POST /attendance

8. **Events**
   - Button: Add event
   - Expected: Modal opens → Form fills → Submits to API
   - API: `createEvent(data)` → POST /events

9. **Staff**
   - Button: Add staff member
   - Expected: Modal opens → Form fills → Submits to API
   - API: `createStaff(data)` → POST /staff

10. **Parents**
    - Button: Add parent
    - Expected: Modal opens → Form fills → Submits to API
    - API: `createParent(data)` → POST /parents

11. **Library**
    - Button: Add book
    - Expected: Modal opens → Form fills → Submits to API
    - API: `createBook(data)` → POST /library

12. **Timetable**
    - Button: Add timetable
    - Expected: Modal opens → Form fills → Submits to API
    - API: `createTimetable(data)` → POST /timetable

13. **Transport**
    - Button: Add route/vehicle
    - Expected: Modal opens → Form fills → Submits to API
    - API: `createTransport(data)` → POST /transport

14. **Discipline**
    - Button: Add discipline record
    - Expected: Modal opens → Form fills → Submits to API
    - API: `createDiscipline(data)` → POST /discipline

15. **Alumni**
    - Button: Add alumni
    - Expected: Modal opens → Form fills → Submits to API
    - API: `createAlumni(data)` → POST /alumni

16. **Assignments**
    - Button: Add assignment
    - Expected: Modal opens → Form fills → Submits to API
    - API: `createAssignment(data)` → POST /assignments

17. **Invoices**
    - Button: Add invoice
    - Expected: Modal opens → Form fills → Submits to API
    - API: `createInvoice(data)` → POST /invoices

18. **Payments**
    - Button: Add payment
    - Expected: Modal opens → Form fills → Submits to API
    - API: `createPayment(data)` → POST /payments

---

### Phase 2: DELETE Operations (Delete Buttons)
Test that "Delete" buttons show confirmation and remove records.

#### Pages to Test:

1. **Students**
   - Button: "Delete" (in dropdown)
   - Handler: `handleDeleteClick` → `handleDeleteConfirm`
   - Expected: Confirmation modal → API call → Record removed from UI
   - API: `deleteStudent(code)` → DELETE /students/{code}

2. **Teachers**
   - Button: "Delete"
   - Expected: Confirmation modal → API call → Record removed
   - API: `deleteTeacher(code)` → DELETE /teachers/{code}

3. **Classes**
   - Button: "Delete"
   - Expected: Confirmation modal → API call → Record removed
   - API: `deleteClass(code)` → DELETE /classes/{code}

4. **Subjects**
   - Button: "Delete"
   - Expected: Confirmation modal → API call → Record removed
   - API: `deleteSubject(code)` → DELETE /subjects/{code}

5. **Exams**
   - Button: "Delete"
   - Expected: Confirmation modal → API call → Record removed
   - API: `deleteExam(code)` → DELETE /exams/{code}

6. **Grades**
   - Button: "Delete"
   - Expected: Confirmation modal → API call → Record removed
   - API: `deleteGrade(code)` → DELETE /grades/{code}

7. **Events**
   - Button: "Delete"
   - Expected: Confirmation modal → API call → Record removed
   - API: `deleteEvent(code)` → DELETE /events/{code}

8. **Staff**
   - Button: "Delete"
   - Expected: Confirmation modal → API call → Record removed
   - API: `deleteStaff(code)` → DELETE /staff/{code}

9. **Parents**
   - Button: "Delete"
   - Expected: Confirmation modal → API call → Record removed
   - API: `deleteParent(code)` → DELETE /parents/{code}

---

### Phase 3: Test Results Checklist

#### CREATE Button Test Template
```
Page: _______________
Button Label: "Add..."
✓ Button exists
✓ Button clickable
✓ Modal/Dialog opens
✓ Form displays correctly
✓ Form fields populated
✓ Submit button clickable
✓ API call made (check Network tab)
✓ Success toast shown
✓ Record added to list
✓ Record persists after refresh

Issues Found:
- [ ]
- [ ]
- [ ]

Fixes Applied:
- [ ]
- [ ]
- [ ]
```

#### DELETE Button Test Template
```
Page: _______________
Button Label: "Delete"
✓ Button exists
✓ Button clickable
✓ Confirmation modal opens
✓ Cancel button works
✓ Confirm button clickable
✓ API call made (check Network tab)
✓ Record removed from UI
✓ Success toast shown
✓ Record deleted from database

Issues Found:
- [ ]
- [ ]
- [ ]

Fixes Applied:
- [ ]
- [ ]
- [ ]
```

---

## Debugging Flowchart

### If CREATE Button Doesn't Work:

```
1. Check: Does button exist in JSX?
   → No: Add button to component
   → Yes: Go to step 2

2. Check: Does button have onClick handler?
   → No: Wire onClick to handler
   → Yes: Go to step 3

3. Check: Does handler exist in component?
   → No: Create handler function
   → Yes: Go to step 4

4. Check: Does handler call API method?
   → No: Add API call to handler
   → Yes: Go to step 5

5. Check: Does API method exist in api.ts?
   → No: Create API method
   → Yes: Go to step 6

6. Check: Does API method use correct endpoint?
   → No: Fix endpoint path
   → Yes: Go to step 7

7. Check: Does backend controller handle endpoint?
   → No: Check backend logs
   → Yes: Test with Postman/curl

8. Check: Does handler show success toast?
   → No: Add toast notification
   → Yes: Go to step 9

9. Check: Does handler update UI (list)?
   → No: Add state update after API call
   → Yes: WORKING ✓
```

### If DELETE Button Doesn't Work:

```
1. Check: Does delete button exist?
   → No: Add button to row
   → Yes: Go to step 2

2. Check: Does delete button have onClick?
   → No: Wire onClick to handler
   → Yes: Go to step 3

3. Check: Does handler show confirmation?
   → No: Add confirmation modal
   → Yes: Go to step 4

4. Check: Does confirm button call API?
   → No: Add API call
   → Yes: Go to step 5

5. Check: Does API call use DELETE method?
   → No: Fix to method: 'DELETE'
   → Yes: Go to step 6

6. Check: Does handler remove from UI?
   → No: Update state to remove record
   → Yes: Go to step 7

7. Check: Does handler show success toast?
   → No: Add toast notification
   → Yes: WORKING ✓
```

---

## Common Issues to Fix

### Issue 1: Modal Doesn't Open
**Symptom**: Click button but nothing happens
**Fix**: Check onClick handler wired → Check state for isOpen → Check Dialog component visible={isOpen}

### Issue 2: Form Doesn't Submit
**Symptom**: Submit button clicked but API not called
**Fix**: Check onSubmit prop → Check handler exists → Check API call in handler

### Issue 3: API Call Fails (404)
**Symptom**: API returns 404 error
**Fix**: Check endpoint path matches backend route → Check if data properly formatted

### Issue 4: API Call Fails (500)
**Symptom**: API returns 500 error
**Fix**: Check backend controller → Check database columns exist → Check code generation

### Issue 5: Record Not Added to List
**Symptom**: API succeeds but list doesn't update
**Fix**: Check state update after API → Check list component uses correct state

### Issue 6: Delete Button Not Visible
**Symptom**: Can't see delete button on row
**Fix**: Check row template → Check button permissions → Check CSS display

### Issue 7: Confirmation Modal Not Showing
**Symptom**: Click delete but no confirmation dialog
**Fix**: Check modal state management → Check modal component rendered → Check onClick handler opens modal

---

## Fix Priority

### Critical (Blocks CRUD)
- [ ] CREATE buttons on main pages (Students, Teachers, Classes)
- [ ] DELETE buttons on main pages (Students, Teachers)
- [ ] Form submissions failing
- [ ] API endpoints not found

### High (Core Functionality)
- [ ] DELETE confirmations not showing
- [ ] Records not appearing in list after create
- [ ] Toast notifications not showing
- [ ] Edit buttons not working

### Medium (UX Enhancement)
- [ ] Button labels confusing
- [ ] Form validation missing
- [ ] Toast messages unclear
- [ ] Loading states missing

---

## Test Data

### Test Student Data
```
First Name: John
Last Name: Doe
Email: john@test.com
Phone: 0123456789
Date of Birth: 2010-01-15
Class: 10A (or first available)
```

### Test Teacher Data
```
First Name: Jane
Last Name: Smith
Email: jane@test.com
Phone: 0987654321
Qualification: Bachelor of Education
```

### Test Class Data
```
Class Name: Class 11A
Form: 11
Stream: A
```

### Test Subject Data
```
Subject Name: Mathematics
Code: MATH101
```

---

## Success Criteria

After all tests complete, verify:
- [ ] All CREATE buttons tested (18+ pages)
- [ ] All DELETE buttons tested (9+ pages)
- [ ] All modals open correctly
- [ ] All forms submit successfully
- [ ] All records appear in UI after creation
- [ ] All confirmations show before delete
- [ ] All records removed from UI after delete
- [ ] All success toasts display
- [ ] All API calls succeed (200/201 status)
- [ ] All records persist in database

**Pass**: 10/10 criteria met → PRODUCTION READY ✓
**Fail**: Any criterion not met → Fix and re-test
