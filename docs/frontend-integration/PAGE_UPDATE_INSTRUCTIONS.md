# Page-by-Page Update Instructions

## Standard Update Pattern

Every page should follow this pattern:

### Before (Mock Data)
```tsx
const [items, setItems] = useState<Item[]>(mockItems);

useEffect(() => {
  // No API call
}, []);

const handleAdd = () => {
  // Local state update
  setItems([...items, newItem]);
};

const handleEdit = () => {
  // Local state update
  setItems(items.map(i => i.id === id ? updated : i));
};

const handleDelete = () => {
  // Local state update
  setItems(items.filter(i => i.id !== id));
};
```

### After (Real API)
```tsx
const { items, loading, error, fetchItems, createItem, updateItem, deleteItem } = useItems();

useEffect(() => {
  fetchItems();
}, [fetchItems]);

const handleAdd = async (data: any) => {
  const result = await createItem(data);
  if (result.success) {
    toast({ title: "Success" });
    setIsAddDialogOpen(false);
  }
};

const handleEdit = async (data: any) => {
  const result = await updateItem(itemCode, data);
  if (result.success) {
    toast({ title: "Success" });
    setIsEditModalOpen(false);
  }
};

const handleDelete = async (code: string) => {
  const result = await deleteItem(code);
  if (result.success) {
    toast({ title: "Success" });
    setDeleteModalOpen(false);
  }
};
```

---

## Pages to Update - Priority Order

### TIER 1: Ready to Test (No Changes Needed)
These pages already have both hooks and modals. Just test them:

#### 1. Students.tsx
- Hook: `useStudents()` ✅
- Modal: `EditStudentModal` ✅
- Status: **READY TO TEST**
- Action: Test Add/Edit/Delete buttons

#### 2. Teachers.tsx
- Hook: `useTeachers()` ✅
- Modal: `EditTeacherModal` ✅
- Status: **READY TO TEST**
- Action: Test Add/Edit/Delete buttons

#### 3. Parents.tsx
- Hook: `useParents()` ✅
- Modal: `EditParentModal` ✅
- Status: **READY TO TEST**
- Action: Test Add/Edit/Delete buttons

#### 4. Staff.tsx
- Hook: `useStaff()` ✅
- Modal: `EditStaffModal` ✅
- Status: **READY TO TEST**
- Action: Test Add/Edit/Delete buttons

---

### TIER 2: Quick Updates (30 min per page)
These pages need hook imports and mock data removal:

#### 5. Classes.tsx
**Current Issues**:
- Uses `initialClasses` mock data (line 148)
- No `useClasses()` hook
- Needs `EditClassModal` modal

**Steps**:
1. Find: `const [classes, setClasses] = useState<Class[]>(initialClasses);`
2. Replace with:
   ```tsx
   const { classes, loading, error, fetchClasses, createClass, updateClass, deleteClass } = useClasses();
   ```

3. Find: `useEffect(() => { }, []);`
4. Replace with:
   ```tsx
   useEffect(() => {
     fetchClasses();
   }, [fetchClasses]);
   ```

5. Add import at top:
   ```tsx
   import { useClasses } from '@/hooks/useApi';
   import { EditClassModal, DeleteConfirmationModal } from '@/components/modals';
   ```

6. Remove this code:
   ```tsx
   const initialClasses: Class[] = [ ... ];
   ```

7. Connect buttons to handlers using hook methods

**Time Estimate**: 30 minutes

#### 6. Subjects.tsx
**Current Issues**:
- Uses `mockSubjects` (line 65, 150)
- No `useSubjects()` hook

**Steps**: Same pattern as Classes.tsx
1. Import: `useSubjects`
2. Replace: `useState(mockSubjects)` → `useSubjects()`
3. Add: `useEffect(() => { fetchSubjects() })`
4. Remove: `const mockSubjects = [ ... ]`

**Time Estimate**: 30 minutes

#### 7. Schools.tsx
**Current Issues**:
- Uses `mockSchools` (line 75, 147)
- No `useSchools()` hook
- Needs `EditSchoolModal`

**Steps**: Same pattern as Classes.tsx

**Time Estimate**: 30 minutes

#### 8. Exams.tsx
**Current Issues**:
- Needs `useExams()` hook

**Steps**: Same pattern

**Time Estimate**: 30 minutes

#### 9. Grades.tsx
**Current Issues**:
- Needs `useGrades()` hook
- Needs `EditGradeModal`

**Steps**: Same pattern

**Time Estimate**: 30 minutes

#### 10. Invoices.tsx
**Current Issues**:
- Uses mock data
- Needs `useInvoices()` hook
- Needs `EditInvoiceModal`

**Steps**: Same pattern

**Time Estimate**: 30 minutes

#### 11. Payments.tsx
**Current Issues**:
- Uses mock data
- Needs `usePayments()` hook
- Needs `EditPaymentModal`

**Steps**: Same pattern

**Time Estimate**: 30 minutes

#### 12. FeeStructures.tsx
**Current Issues**:
- Uses `initialFees` (line 86)
- Needs hook

**Steps**: Same pattern

**Time Estimate**: 30 minutes

---

### TIER 3: Comprehensive Updates (1-2 hours per page)
These pages need more work:

#### Other Pages Needing Updates:
- Attendance.tsx - Add mock data removal, hook import
- Assignments.tsx - Replace mock with hook
- Health.tsx - Replace mock with hook
- Discipline.tsx - Replace mock with hook
- Events.tsx - Replace mock with hook
- Library.tsx - Replace mock with hook
- Transport.tsx - Replace mock with hook
- Tasks.tsx - Replace mock with hook
- Timetable.tsx - Replace mock with hook
- Reports.tsx - Replace mock with hook
- Payroll.tsx - Replace mock with hook
- BulkMessaging.tsx - Replace mock with hook
- And 12 more...

**Time per page**: 1-2 hours
**Total time**: 24-48 hours

---

## Bulk Update Commands

### Find all mock data definitions:
```bash
grep -n "const mock\|const initial" src/pages/*.tsx
```

**Output will show**:
- Line 65: `const mockSubjects`
- Line 75: `const mockSchools`
- Line 86: `const initialFees`
- Line 148: `const initialClasses`
- etc.

### Find all useState with data:
```bash
grep -n "useState<.*>\(\[" src/pages/*.tsx
```

**Output will show all pages initializing state with data**

---

## Testing Each Update

After updating each page, test:

### 1. Page Load
```
✓ Navigate to page
✓ Data loads from API (not mock)
✓ Loading spinner shows while loading
✓ Error message shows if API fails
```

### 2. Add New Item
```
✓ Click "Add" button
✓ Form/modal opens
✓ Fill in required fields
✓ Click "Save"
✓ Success message shows
✓ Modal closes
✓ New item appears in list
✓ Refresh page - item still there
```

### 3. Edit Item
```
✓ Click Edit (pencil) icon
✓ Modal opens with data filled
✓ Edit one field
✓ Click "Save"
✓ Success message shows
✓ Modal closes
✓ Item updated in list
✓ Refresh page - changes persisted
```

### 4. Delete Item
```
✓ Click Delete (trash) icon
✓ Confirmation modal shows
✓ Click "Confirm"
✓ Success message shows
✓ Item removed from list
✓ Refresh page - item gone from DB
```

---

## Common Code Locations to Change

### In useState call (Line ~60-150):
```tsx
// BEFORE
const [items, setItems] = useState<Item[]>(mockItems);

// AFTER
const { items, loading, error, fetchItems, createItem, updateItem, deleteItem } = useItems();
```

### In useEffect (Line ~150-200):
```tsx
// BEFORE
useEffect(() => {
  // Nothing or local logic
}, []);

// AFTER
useEffect(() => {
  fetchItems();
}, [fetchItems]);
```

### In button handlers (Line ~200-400):
```tsx
// BEFORE
const handleAdd = (data) => {
  setItems([...items, { ...data, id: Math.random() }]);
};

// AFTER
const handleAdd = async (data) => {
  const result = await createItem(data);
  if (result.success) {
    toast({ title: "Success", description: "Item created" });
    setIsAddDialogOpen(false);
  }
};
```

### In delete handlers:
```tsx
// BEFORE
const handleDelete = (id) => {
  setItems(items.filter(i => i.id !== id));
};

// AFTER
const handleDelete = async (code) => {
  const result = await deleteItem(code);
  if (result.success) {
    toast({ title: "Success", description: "Item deleted" });
    setDeleteModalOpen(false);
  }
};
```

---

## Import Statements to Add

### For most pages:
```tsx
import { useClasses } from '@/hooks/useApi';
import { EditClassModal, DeleteConfirmationModal } from '@/components/modals';
```

### Available hooks:
```tsx
useStudents()    ✅
useTeachers()    ✅
useParents()     ✅
useStaff()       ✅
useClasses()     ✅ NEW
useSubjects()    ✅ NEW
useSchools()     ✅ NEW
useExams()       ✅ NEW
useGrades()      ✅ NEW
useInvoices()    ✅ NEW
usePayments()    ✅ NEW
useChat()        ✅ (existing)
```

---

## Verification Checklist

After updating each page:

- [ ] No compile errors
- [ ] Page loads without crashing
- [ ] Data loads from API (check Network tab)
- [ ] Loading state shows while fetching
- [ ] All buttons are clickable
- [ ] Modals open on button click
- [ ] Forms submit successfully
- [ ] Success toasts show after action
- [ ] List updates after add/edit/delete
- [ ] Refresh page - data persists
- [ ] Delete confirmation shows warning
- [ ] Validation errors show properly
- [ ] Error toasts on API failures

---

## Files Reference

### Hooks Available
- `src/hooks/useApi.ts` - All hooks defined here

### Modals Available
- `src/components/modals/` - All modals in this folder
- `src/components/modals/index.ts` - All exported here

### API Methods
- `src/lib/api.ts` - All API calls

### Pages to Update
- `src/pages/*.tsx` - 44 total pages

---

## Estimated Timeline

- **Tier 1** (4 pages - Testing only): 2 hours
- **Tier 2** (8 pages - Quick updates): 4 hours
- **Tier 3** (Remaining pages): 24-48 hours
- **Testing**: 8-16 hours
- **Bug fixes**: 4-8 hours

**Total Estimate**: 2-3 weeks for complete coverage

---

## Priority Sequence

### Day 1 (4 hours)
- [ ] Test Students.tsx
- [ ] Test Teachers.tsx
- [ ] Test Parents.tsx
- [ ] Test Staff.tsx
- Document any issues

### Day 2-3 (8 hours)
- [ ] Update Classes.tsx
- [ ] Update Subjects.tsx
- [ ] Update Schools.tsx
- [ ] Update Exams.tsx
- [ ] Update Grades.tsx
- [ ] Update Invoices.tsx
- [ ] Update Payments.tsx
- [ ] Update FeeStructures.tsx
- Test each one

### Day 4+ (Remaining pages)
- Update remaining 26 pages
- Full testing cycle
- Bug fixes
- Performance optimization

---

## Support

If stuck on a page:
1. Check FRONTEND_TESTING_GUIDE.md for examples
2. Look at Students.tsx for reference implementation
3. Check audit_api_connection.py for page analysis
4. Review error messages carefully

All infrastructure is ready. Each page just needs:
1. Import hook
2. Replace useState
3. Replace useEffect
4. Update button handlers
5. Remove mock data

**Average time per page**: 30 minutes - 1 hour

---

**Generated**: 2026-01-18  
**Status**: Implementation Guide Ready  
**Next Action**: Start with Tier 1 Testing
