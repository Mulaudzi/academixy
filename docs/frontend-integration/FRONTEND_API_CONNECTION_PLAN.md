# Frontend API Connection & Button Testing Plan

## Overview
Systematically connect all 44 frontend pages to real API data, verify all CRUD action buttons work, and ensure all required modals exist.

## Current State
- ✅ Backend: All 36 controllers wrapped with ApiResponse
- ✅ API Client: Updated with entity_code support
- ⚠️ Frontend: Mixed state - some use real API, some use mock data
- ⚠️ Modals: Some exist, some missing
- ⚠️ Buttons: Actions not fully tested

## Pages Status

### Core Management Pages (9 pages)

| Page | Mock Data | API Connected | View Modal | Edit Modal | Delete Action | Add Form |
|------|-----------|---|---|---|---|---|
| Students.tsx | ✅ initialStudents | ⚠️ Partial | ? | ✅ EditStudentModal | ✅ Dialog | ✅ StudentFormWizard |
| Teachers.tsx | ? | ? | ? | ✅ EditTeacherModal | ✅ Dialog | ? |
| Parents.tsx | ? | ? | ? | ✅ EditParentModal | ✅ Dialog | ? |
| Staff.tsx | ? | ? | ? | ✅ EditStaffModal | ✅ Dialog | ? |
| Classes.tsx | ✅ initialClasses | ? | ? | ? | ? | ? |
| Subjects.tsx | ✅ mockSubjects | ? | ? | ✅ EditSubjectModal | ? | ? |
| Schools.tsx | ✅ mockSchools | ? | ? | ? | ? | ? |
| Admissions.tsx | ? | ? | ? | ? | ? | ? |
| Alumni.tsx | ? | ? | ? | ? | ? | ? |

### Academic Management (8 pages)

| Page | Status | API | View | Edit | Delete | Create |
|------|--------|-----|------|------|--------|--------|
| Exams.tsx | ❌ | ⏳ | ? | ✅ EditExamModal | ✅ | ? |
| Grades.tsx | ❌ | ⏳ | ? | ? | ✅ | ? |
| Assignments.tsx | ⏳ | ⏳ | ? | ? | ✅ | ? |
| Attendance.tsx | ✅ mockStudents | ⏳ | ? | ? | ✅ | ? |
| Health.tsx | ⏳ | ⏳ | ? | ✅ EditHealthRecordModal | ✅ | ? |
| Discipline.tsx | ⏳ | ⏳ | ? | ✅ EditDisciplineModal | ✅ | ? |
| Timetable.tsx | ⏳ | ⏳ | ? | ✅ EditTimetableModal | ✅ | ? |
| Reports.tsx | ⏳ | ⏳ | ? | ? | ✅ | ? |

### Financial Management (4 pages)

| Page | Status | API | View | Edit | Delete | Create |
|------|--------|-----|------|------|--------|--------|
| Invoices.tsx | ⏳ | ⏳ | ? | ? | ✅ | ? |
| Payments.tsx | ⏳ | ⏳ | ? | ? | ✅ | ? |
| Payroll.tsx | ⏳ | ⏳ | ? | ? | ✅ | ? |
| FeeStructures.tsx | ✅ initialFees | ⏳ | ? | ? | ✅ | ? |

### Administrative (5 pages)

| Page | Status | API | View | Edit | Delete | Create |
|------|--------|-----|------|------|--------|--------|
| Library.tsx | ⏳ | ⏳ | ? | ? | ✅ | ? |
| Transport.tsx | ⏳ | ⏳ | ? | ? | ✅ | ? |
| Events.tsx | ⏳ | ⏳ | ? | ? | ✅ | ? |
| BulkMessaging.tsx | ⏳ | ⏳ | ? | ? | ✅ | ? |
| Tasks.tsx | ⏳ | ⏳ | ? | ? | ✅ | ? |

### Supporting Pages (5 pages)

| Page | Status |
|------|--------|
| Dashboard.tsx | ✅ Working |
| Settings.tsx | ⏳ Partial |
| ActivityLog.tsx | ⏳ Partial |
| NotificationLogs.tsx | ✅ mockLogs |
| Templates.tsx | ⏳ Partial |

## Implementation Phases

### Phase 1: Replace Mock Data with Real API (HIGH PRIORITY)
1. Remove all `initialStudents`, `mockSubjects`, `mockSchools`, `initialClasses`, `initialFees`
2. Update `useStudents()` hook to properly fetch and handle API data
3. Create missing API hooks for each entity:
   - useTeachers()
   - useParents()
   - useStaff()
   - useClasses()
   - useSubjects()
   - useSchools()
   - useExams()
   - useGrades()
   - useAssignments()
   - useAttendance()
   - useHealth()
   - useDiscipline()
   - useTimetable()
   - useInvoices()
   - usePayments()
   - usePayroll()
   - useFeeStructures()
   - useLibrary()
   - useTransport()
   - useEvents()
   - useTasks()

### Phase 2: Create Missing Modals
1. View modals for each entity (display-only, read-only form)
2. Missing edit modals:
   - Classes
   - Schools
   - Invoices
   - Payments
   - Payroll
   - Grades
   - Events
   - Library
   - Transport

### Phase 3: Test All Button Actions
1. **View Button**: Opens view modal with entity details
2. **Edit Button**: Opens edit modal, allows update
3. **Delete Button**: Shows confirmation, deletes entity
4. **Add Button**: Opens create form, creates entity

### Phase 4: Verify Page Navigation
1. After create: Reset form, show success, add to list
2. After edit: Update in list, show success
3. After delete: Remove from list, show success
4. Modal close handlers: Properly clean up state

## Code Pattern to Follow

### Standard Page Pattern
```tsx
// 1. Use real API hook
const { items, loading, error, fetchItems, createItem, updateItem, deleteItem } = useItemsHook();

// 2. Fetch on mount
useEffect(() => {
  fetchItems();
}, [fetchItems]);

// 3. Handle add
const handleAdd = async (data) => {
  const result = await createItem(data);
  if (result.success) {
    setIsAddDialogOpen(false);
    // List updates automatically via hook
  }
};

// 4. Handle edit
const handleEdit = async (data) => {
  const result = await updateItem(data);
  if (result.success) {
    setIsEditModalOpen(false);
    // List updates automatically via hook
  }
};

// 5. Handle delete
const handleDelete = async (code) => {
  const result = await deleteItem(code);
  if (result.success) {
    setDeleteModalOpen(false);
    // List updates automatically via hook
  }
};
```

### API Hook Pattern
```typescript
export function useItemsHook() {
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchItems = useCallback(async (params?: {
    page?: number;
    limit?: number;
    search?: string;
  }) => {
    setLoading(true);
    try {
      const response = await api.getItems(params);
      if (response.success) {
        setItems(response.data);
      } else {
        setError(response.message);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch');
    } finally {
      setLoading(false);
    }
  }, []);

  const createItem = useCallback(async (data: any) => {
    try {
      const response = await api.createItem(data);
      if (response.success) {
        setItems(prev => [...prev, response.data]);
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to create' };
    }
  }, []);

  const updateItem = useCallback(async (code: string, data: any) => {
    try {
      const response = await api.updateItem(code, data);
      if (response.success) {
        setItems(prev => prev.map(item => item.code === code ? response.data : item));
        return { success: true, data: response.data };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to update' };
    }
  }, []);

  const deleteItem = useCallback(async (code: string) => {
    try {
      const response = await api.deleteItem(code);
      if (response.success) {
        setItems(prev => prev.filter(item => item.code !== code));
        return { success: true };
      }
      return { success: false, error: response.message };
    } catch (err) {
      return { success: false, error: err instanceof Error ? err.message : 'Failed to delete' };
    }
  }, []);

  return { items, loading, error, fetchItems, createItem, updateItem, deleteItem };
}
```

## Testing Checklist

### Per Page Verification
- [ ] Page loads API data (not mock)
- [ ] Add button opens form
- [ ] Create saves to database
- [ ] Add form clears after success
- [ ] New item appears in list
- [ ] View button shows details (if modal exists)
- [ ] Edit button opens modal with filled data
- [ ] Edit saves changes to database
- [ ] List updates after edit
- [ ] Delete button shows confirmation
- [ ] Delete removes from database
- [ ] Item disappears from list

### API Verification
- [ ] GET /api/{entity} returns data
- [ ] GET /api/{entity}/{code} returns single item
- [ ] POST /api/{entity} creates new item
- [ ] PUT /api/{entity}/{code} updates item
- [ ] DELETE /api/{entity}/{code} deletes item
- [ ] All responses include entity_code

## Files to Update

### Pages (44 total)
All pages in `src/pages/` need to be updated to use real API

### Hooks (create ~20 new)
New hooks in `src/hooks/useApi.ts`:
- useTeachers
- useParents
- useStaff
- useClasses
- useSubjects
- useSchools
- useExams
- useGrades
- useAssignments
- useAttendance
- useHealth
- useDiscipline
- useTimetable
- useInvoices
- usePayments
- usePayroll
- useFeeStructures
- useLibrary
- useTransport
- useEvents

### Modals (create ~10 new)
New modals in `src/components/modals/`:
- ViewStudentModal
- ViewTeacherModal
- ViewParentModal
- ViewStaffModal
- EditClassesModal
- EditSchoolsModal
- EditInvoicesModal
- EditPaymentsModal
- EditPayrollModal
- EditEventsModal

### API Client Methods (add ~20 new)
New methods in `src/lib/api.ts` for each entity

## Success Criteria

1. ✅ All 44 pages use real API data (no mock data)
2. ✅ All action buttons (View/Edit/Delete/Add) work correctly
3. ✅ All required modals exist and display correctly
4. ✅ Add forms create items in database
5. ✅ Edit modals update items in database
6. ✅ Delete confirmation removes items from database
7. ✅ All pages refresh list after mutations
8. ✅ Loading states show while fetching
9. ✅ Error states handled gracefully
10. ✅ Success toasts shown after mutations

## Priority Order

**HIGH** (Complete Today):
1. Remove all mock data from pages
2. Create missing API hooks
3. Connect Students, Teachers, Parents, Staff, Classes, Subjects
4. Create missing edit modals for main entities

**MEDIUM** (Complete This Week):
1. Connect all academic pages
2. Connect all financial pages
3. Create missing view modals
4. Test all CRUD operations

**LOW** (Nice to Have):
1. Add filtering/sorting to all pages
2. Add bulk actions
3. Add export functionality
4. Add advanced search

---

**Last Updated**: 2026-01-18
**Status**: Ready for Implementation
