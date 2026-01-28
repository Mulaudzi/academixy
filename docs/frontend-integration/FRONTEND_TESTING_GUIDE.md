# Frontend API Connection & Button Testing Guide

## Completed Setup

### ✅ New API Hooks Created (7)
- `useClasses()` - For class management
- `useSubjects()` - For subject management
- `useSchools()` - For school management
- `useExams()` - For exam management
- `useGrades()` - For grade management
- `useInvoices()` - For invoice management
- `usePayments()` - For payment management

### ✅ New Modals Created (5)
- `EditClassModal.tsx` - Class creation/editing
- `EditSchoolModal.tsx` - School creation/editing
- `EditGradeModal.tsx` - Grade creation/editing
- `EditInvoiceModal.tsx` - Invoice creation/editing
- `EditPaymentModal.tsx` - Payment creation/editing

### ✅ API Client Methods Updated
All new hooks have corresponding API methods:
- `getClasses()`, `createClass()`, `updateClass()`, `deleteClass()`
- `getSubjects()`, `createSubject()`, `updateSubject()`, `deleteSubject()`
- `getSchools()`, `createSchool()`, `updateSchool()`, `deleteSchool()`
- `getExams()`, `createExam()`, `updateExam()`, `deleteExam()`
- `getGrades()`, `createGrade()`, `updateGrade()`, `deleteGrade()`
- `getInvoices()`, `createInvoice()`, `updateInvoice()`, `deleteInvoice()`
- `getPayments()`, `createPayment()`, `updatePayment()`, `deletePayment()`

## Pages Ready for Manual Testing

### HIGH PRIORITY (Already have hooks & modals)

#### Students Page (`src/pages/Students.tsx`)
**Status**: ✅ Ready for testing
- Hook: `useStudents()` ✅
- Modals: `EditStudentModal`, `DeleteConfirmationModal` ✅
- **Test Checklist**:
  - [ ] Page loads student list from API
  - [ ] "Add Student" button opens form
  - [ ] Create form submits student to API
  - [ ] New student appears in list
  - [ ] Edit button opens modal with student data
  - [ ] Edit form submits changes to API
  - [ ] Edited student updates in list
  - [ ] Delete button shows confirmation
  - [ ] Delete removes from database and list

#### Teachers Page (`src/pages/Teachers.tsx`)
**Status**: ✅ Ready for testing
- Hook: `useTeachers()` ✅
- Modals: `EditTeacherModal`, `DeleteConfirmationModal` ✅
- **Test Checklist**:
  - [ ] Page loads teacher list from API
  - [ ] "Add Teacher" button opens form
  - [ ] Create form submits to API
  - [ ] New teacher appears in list
  - [ ] Edit opens modal with filled data
  - [ ] Edit saves changes
  - [ ] Delete removes teacher

#### Parents Page (`src/pages/Parents.tsx`)
**Status**: ✅ Ready for testing
- Hook: `useParents()` ✅
- Modals: `EditParentModal`, `DeleteConfirmationModal` ✅
- **Test Checklist**: (Same as above)

#### Staff Page (`src/pages/Staff.tsx`)
**Status**: ✅ Ready for testing
- Hook: `useStaff()` ✅
- Modals: `EditStaffModal`, `DeleteConfirmationModal` ✅
- **Test Checklist**: (Same as above)

### MEDIUM PRIORITY (Have hooks or modals, need updates)

#### Classes Page (`src/pages/Classes.tsx`)
**Status**: 🟡 Ready - needs minor updates
- Hook: `useClasses()` ✅ (NEW)
- Modal: `EditClassModal` ✅ (NEW)
- **To Do**:
  1. Remove `initialClasses` mock data
  2. Import and use `useClasses()` hook
  3. Import and use `EditClassModal`
  4. Connect Add/Edit/Delete buttons to API

#### Subjects Page (`src/pages/Subjects.tsx`)
**Status**: 🟡 Ready - needs minor updates
- Hook: `useSubjects()` ✅ (NEW)
- Modal: `EditSubjectModal` ✅ (EXISTS)
- **To Do**:
  1. Remove `mockSubjects` data
  2. Import and use `useSubjects()` hook
  3. Connect Add/Edit/Delete buttons

#### Schools Page (`src/pages/Schools.tsx`)
**Status**: 🟡 Ready - needs minor updates
- Hook: `useSchools()` ✅ (NEW)
- Modal: `EditSchoolModal` ✅ (NEW)
- **To Do**:
  1. Remove `mockSchools` data
  2. Import and use `useSchools()` hook
  3. Connect Add/Edit/Delete buttons

#### Exams Page (`src/pages/Exams.tsx`)
**Status**: 🟡 Ready - needs minor updates
- Hook: `useExams()` ✅ (NEW)
- Modal: `EditExamModal` ✅ (EXISTS)
- **To Do**:
  1. Import and use `useExams()` hook
  2. Connect Add/Edit/Delete buttons

#### Grades Page (`src/pages/Grades.tsx`)
**Status**: 🟡 Ready - needs minor updates
- Hook: `useGrades()` ✅ (NEW)
- Modal: `EditGradeModal` ✅ (NEW)
- **To Do**:
  1. Import and use `useGrades()` hook
  2. Connect Add/Edit/Delete buttons

#### Invoices Page (`src/pages/Invoices.tsx`)
**Status**: 🟡 Ready - needs minor updates
- Hook: `useInvoices()` ✅ (NEW)
- Modal: `EditInvoiceModal` ✅ (NEW)
- **To Do**:
  1. Import and use `useInvoices()` hook
  2. Connect Add/Edit/Delete buttons

#### Payments Page (`src/pages/Payments.tsx`)
**Status**: 🟡 Ready - needs minor updates
- Hook: `usePayments()` ✅ (NEW)
- Modal: `EditPaymentModal` ✅ (NEW)
- **To Do**:
  1. Import and use `usePayments()` hook
  2. Connect Add/Edit/Delete buttons

### LOW PRIORITY (Need comprehensive updates)

#### Assignments, Attendance, Health, Discipline, Events, Library, Transport, Tasks, etc.

These pages need similar updates. See pattern below.

## Standard Page Update Pattern

### Before (Using Mock Data)
```tsx
const [items, setItems] = useState<Item[]>(mockItems);

useEffect(() => {
  // No API call
}, []);
```

### After (Using Real API)
```tsx
const { items, loading, error, fetchItems, createItem, updateItem, deleteItem } = useItems();

useEffect(() => {
  fetchItems();
}, [fetchItems]);
```

### Button Handlers

**Add/Create**:
```tsx
const handleAdd = async (data: any) => {
  const result = await createItem(data);
  if (result.success) {
    toast({ title: "Success", description: "Item created" });
    setIsAddDialogOpen(false);
    // List updates automatically via hook
  }
};
```

**Edit**:
```tsx
const handleEdit = async (data: any) => {
  const result = await updateItem(itemCode, data);
  if (result.success) {
    toast({ title: "Success", description: "Item updated" });
    setIsEditModalOpen(false);
    // List updates automatically via hook
  }
};
```

**Delete**:
```tsx
const handleDelete = async (code: string) => {
  const result = await deleteItem(code);
  if (result.success) {
    toast({ title: "Success", description: "Item deleted" });
    setDeleteModalOpen(false);
    // List updates automatically via hook
  }
};
```

## Manual Testing Instructions

### Test Case 1: View List
1. Navigate to page (e.g., Students)
2. Verify page loads data from API (not mock data)
3. Verify loading skeleton shows while fetching
4. Verify error message shows if API fails
5. Verify data displays correctly

### Test Case 2: Create New Item
1. Click "Add" or "+" button
2. Form modal opens
3. Fill in required fields
4. Click "Save" button
5. Success toast shows
6. Modal closes
7. New item appears in list
8. Verify data in list matches what was entered

### Test Case 3: Edit Item
1. Click Edit (pencil) icon on item
2. Edit modal opens with data filled
3. Modify one or more fields
4. Click "Save" button
5. Success toast shows
6. Modal closes
7. Item in list updates with new data
8. Verify changes persisted (refresh page)

### Test Case 4: Delete Item
1. Click Delete (trash) icon on item
2. Delete confirmation modal shows
3. Review item details
4. Click "Confirm Delete"
5. Success toast shows
6. Item disappears from list
7. Verify item deleted from database (refresh page)

### Test Case 5: Error Handling
1. Try to submit form with empty required fields
2. Validation error toast shows
3. Form doesn't close
4. Try to create duplicate (if applicable)
5. Error message shows
6. Try to delete item that has dependencies
7. Warning shows about associated records

## Pages Not Yet Updated

These pages still use mock data or localStorage and need updates:

- [ ] AccountingLedger.tsx
- [ ] ActivityLog.tsx
- [ ] Assignments.tsx
- [ ] Attendance.tsx
- [ ] BulkMessaging.tsx
- [ ] Dashboard.tsx
- [ ] Demo.tsx
- [ ] FeeStructures.tsx
- [ ] ForgotPassword.tsx
- [ ] HelpCenter.tsx
- [ ] Index.tsx
- [ ] Login.tsx
- [ ] NotFound.tsx
- [ ] NotificationLogs.tsx
- [ ] ParentProfile.tsx
- [ ] ResetPassword.tsx
- [ ] Settings.tsx
- [ ] Tasks.tsx
- [ ] Templates.tsx
- [ ] Timetable.tsx
- [ ] Reports.tsx
- [ ] Payroll.tsx
- [ ] Health.tsx
- [ ] Discipline.tsx
- [ ] Events.tsx
- [ ] Library.tsx
- [ ] Transport.tsx

## API Endpoint Reference

### Students
- `GET /api/students` - List all students
- `GET /api/students/{code}` - Get single student
- `POST /api/students` - Create student
- `PUT /api/students/{code}` - Update student
- `DELETE /api/students/{code}` - Delete student

(Same pattern for all other entities)

## Common Issues & Solutions

### Issue: Modal doesn't open after clicking button
**Solution**:
1. Check button has `onClick` handler
2. Check modal state is being set properly
3. Check modal is imported in page

### Issue: Data doesn't update after create/edit/delete
**Solution**:
1. Verify API returns success
2. Check hook is refetching data
3. Verify list uses hook data, not local state

### Issue: Form validation doesn't work
**Solution**:
1. Check validation rules are set
2. Check form submission checks validation
3. Check error messages display

### Issue: Delete shows no confirmation
**Solution**:
1. Check `DeleteConfirmationModal` is imported
2. Check delete button opens modal
3. Check modal state is properly managed

## Next Steps

1. **Today**: Test Students, Teachers, Parents, Staff pages
2. **Tomorrow**: Update and test Classes, Subjects, Schools pages
3. **This Week**: Update all remaining pages
4. **End of Week**: Full end-to-end testing of entire system

## Quick Reference: Files Modified

### Hooks (`src/hooks/useApi.ts`)
- Added: `useClasses`, `useSubjects`, `useSchools`, `useExams`, `useGrades`, `useInvoices`, `usePayments`

### Modals (`src/components/modals/`)
- Added: `EditClassModal.tsx`, `EditSchoolModal.tsx`, `EditGradeModal.tsx`, `EditInvoiceModal.tsx`, `EditPaymentModal.tsx`

### API Client (`src/lib/api.ts`)
- Updated: All CRUD methods for new entities
- Added: Missing update/delete methods

### Status
- 🔴 **Not Started**: 26 pages still need updates
- 🟡 **Ready**: 8 pages ready for testing/updates
- 🟢 **Complete**: 4 pages fully connected to API

---

**Generated**: 2026-01-18
**Estimated Completion**: This week
**Total Work**: 12 pages to update + full E2E testing
