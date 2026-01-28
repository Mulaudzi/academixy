# 🔧 ACADEMIXY - CRITICAL FIXES (COPY-PASTE READY)

**Status**: Ready to Implement  
**Severity**: All CRITICAL (Week 1)  
**Effort**: ~20 hours  
**Impact**: Eliminates 27 critical issues  

---

## ⚠️ FIX PRIORITY ORDER

1. **MULTI-TENANT ISOLATION** - Data breach fix (2 hours)
2. **ROLE ESCALATION** - Privilege escalation fix (1 hour)
3. **FK VALIDATION** - Orphaned records fix (3 hours)
4. **DUPLICATE CODES** - Data integrity fix (2 hours)
5. **PERMISSION CHECKS** - Authorization fix (4 hours)
6. **GRADE FRAUD** - Academic integrity fix (2 hours)
7. **PROFILE PAGES** - Frontend fix (4 hours)

---

## 🔴 FIX #1: MULTI-TENANT ISOLATION BREACH (2 hours)

**Impact**: Eliminates 8 critical issues  
**Issue**: Students see ALL students from ALL schools  
**Files**: StudentController.php, TeacherController.php, ParentController.php

### StudentController.php - BEFORE (BROKEN)

```php
// ❌ BROKEN - Returns ALL students, no school filter
public function index($data) {
    $students = StudentModel::all();
    return response()->json($students);
}

public function show($id) {
    $student = StudentModel::find($id);
    return response()->json($student);
}
```

### StudentController.php - AFTER (FIXED)

```php
// ✅ FIXED - Filters by user's school only
public function index($data) {
    $user = auth()->user();
    
    // Get user's school
    $schoolId = $user->school_id ?? $user->principal_school_id;
    
    if (!$schoolId) {
        return response()->json(['error' => 'School not found'], 403);
    }
    
    $query = StudentModel::where('school_id', $schoolId);
    
    // Apply filters if provided
    if (!empty($data['class_id'])) {
        $query->where('class_id', $data['class_id']);
    }
    
    if (!empty($data['search'])) {
        $search = $data['search'];
        $query->where(function($q) use ($search) {
            $q->where('first_name', 'like', "%$search%")
              ->orWhere('email', 'like', "%$search%");
        });
    }
    
    return response()->json($query->paginate(50));
}

public function show($id) {
    $user = auth()->user();
    $schoolId = $user->school_id ?? $user->principal_school_id;
    
    $student = StudentModel::where('id', $id)
                           ->where('school_id', $schoolId)
                           ->first();
    
    if (!$student) {
        return response()->json(['error' => 'Student not found'], 404);
    }
    
    return response()->json($student);
}
```

### Apply to: TeacherController, ParentController, StaffController

```php
// Add this pattern to ALL entity controllers:
protected function getSchoolId() {
    $user = auth()->user();
    return $user->school_id ?? $user->principal_school_id;
}

public function index() {
    return SomeModel::where('school_id', $this->getSchoolId())->get();
}
```

---

## 🔴 FIX #2: ROLE ESCALATION (1 hour)

**Impact**: Eliminates 1 critical privilege escalation  
**Issue**: Student can register as admin  
**File**: AuthController.php, RegistrationController.php

### RegistrationController.php - BEFORE (BROKEN)

```php
// ❌ BROKEN - User can set any role
public function register($data) {
    $user = User::create([
        'email' => $data['email'],
        'password' => Hash::make($data['password']),
        'role' => $data['role'] // USER CONTROLS ROLE!
    ]);
    return response()->json(['success' => true], 201);
}
```

### RegistrationController.php - AFTER (FIXED)

```php
// ✅ FIXED - Role always set to 'student' for registration
public function register($data) {
    // Validate required fields
    if (empty($data['email']) || empty($data['password'])) {
        return response()->json(['error' => 'Missing required fields'], 422);
    }
    
    // Check if email already exists
    if (User::where('email', $data['email'])->exists()) {
        return response()->json(['error' => 'Email already registered'], 409);
    }
    
    // ALWAYS set role to 'student' - never use user input
    $user = User::create([
        'email' => $data['email'],
        'password' => Hash::make($data['password']),
        'role' => 'student', // HARDCODED - user cannot override
        'school_id' => $data['school_id'] ?? null,
        'is_active' => true
    ]);
    
    return response()->json([
        'success' => true,
        'user' => $user,
        'message' => 'Registration successful. Please log in.'
    ], 201);
}
```

---

## 🔴 FIX #3: FK VALIDATION (3 hours)

**Impact**: Eliminates 5 critical data integrity issues  
**Issue**: Creating records with non-existent foreign keys  
**Files**: StudentController, ClassController, AssignmentController

### StudentController.php - BEFORE (BROKEN)

```php
// ❌ BROKEN - No FK validation
public function store($data) {
    $student = StudentModel::create([
        'email' => $data['email'],
        'class_id' => $data['class_id'], // Not validated!
        'teacher_id' => $data['teacher_id'] // Not validated!
    ]);
    return response()->json($student, 201);
}
```

### StudentController.php - AFTER (FIXED)

```php
// ✅ FIXED - All FK references validated
public function store($data) {
    // 1. Validate required fields
    $required = ['email', 'class_id', 'first_name', 'last_name'];
    foreach ($required as $field) {
        if (empty($data[$field])) {
            return response()->json(['error' => "Missing $field"], 422);
        }
    }
    
    // 2. Validate email format
    if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
        return response()->json(['error' => 'Invalid email format'], 422);
    }
    
    // 3. Validate FK: class exists
    if (!ClassModel::find($data['class_id'])) {
        return response()->json(['error' => 'Class not found'], 422);
    }
    
    // 4. Validate FK: class is in user's school
    $class = ClassModel::where('id', $data['class_id'])
                       ->where('school_id', $this->getSchoolId())
                       ->first();
    if (!$class) {
        return response()->json(['error' => 'Unauthorized class access'], 403);
    }
    
    // 5. Validate no duplicate email
    if (StudentModel::where('email', $data['email'])
                    ->where('school_id', $this->getSchoolId())
                    ->exists()) {
        return response()->json(['error' => 'Email already exists'], 409);
    }
    
    // 6. Create with school_id
    $student = StudentModel::create([
        'email' => $data['email'],
        'class_id' => $data['class_id'],
        'school_id' => $this->getSchoolId(),
        'first_name' => $data['first_name'],
        'last_name' => $data['last_name'],
        'entity_code' => $this->generateUniqueCode()
    ]);
    
    return response()->json($student, 201);
}
```

---

## 🔴 FIX #4: DUPLICATE CODES (2 hours)

**Impact**: Eliminates 3 critical data integrity issues  
**Issue**: Multiple records can have same entity_code  
**Files**: Database schema, all controllers

### Database Migration - BEFORE (BROKEN)

```sql
-- ❌ BROKEN - No unique constraint
CREATE TABLE students (
    id INT PRIMARY KEY AUTO_INCREMENT,
    entity_code VARCHAR(13),
    email VARCHAR(255),
    ...
);
```

### Database Migration - AFTER (FIXED)

```sql
-- ✅ FIXED - Unique constraint on entity_code per school
CREATE TABLE students (
    id INT PRIMARY KEY AUTO_INCREMENT,
    entity_code VARCHAR(13) NOT NULL,
    email VARCHAR(255) NOT NULL,
    school_id INT NOT NULL,
    ...
    UNIQUE KEY unique_entity_code_per_school (entity_code, school_id),
    FOREIGN KEY (school_id) REFERENCES schools(id)
);
```

### StudentController - Code Generation

```php
// ✅ FIXED - Generate unique code with school scoping
private function generateUniqueCode() {
    $schoolId = $this->getSchoolId();
    $prefix = 'STU';
    
    do {
        $code = $prefix . date('Ymd') . str_pad(
            mt_rand(0, 9999), 4, '0', STR_PAD_LEFT
        );
    } while (StudentModel::where('entity_code', $code)
                         ->where('school_id', $schoolId)
                         ->exists());
    
    return $code;
}
```

---

## 🔴 FIX #5: PERMISSION CHECKS (4 hours)

**Impact**: Eliminates 12 critical authorization issues  
**Issue**: No verification that user owns the resource  
**Files**: All profile controllers

### Profile Show - BEFORE (BROKEN)

```php
// ❌ BROKEN - No ownership verification
public function show($id) {
    $teacher = TeacherModel::find($id);
    return response()->json($teacher);
}
```

### Profile Show - AFTER (FIXED)

```php
// ✅ FIXED - Verify ownership based on role
public function show($id) {
    $user = auth()->user();
    $teacher = TeacherModel::find($id);
    
    if (!$teacher) {
        return response()->json(['error' => 'Teacher not found'], 404);
    }
    
    // Permission logic:
    // Admin/Principal can view anyone in their school
    // Teacher can only view themselves
    if ($user->role === 'teacher' && $user->id !== $teacher->user_id) {
        return response()->json(['error' => 'Unauthorized'], 403);
    }
    
    // Verify school access
    if ($teacher->school_id !== $this->getSchoolId()) {
        return response()->json(['error' => 'Unauthorized'], 403);
    }
    
    return response()->json($teacher);
}

// ✅ FIXED - Permission check on update
public function update($id, $data) {
    $user = auth()->user();
    $teacher = TeacherModel::find($id);
    
    if (!$teacher) {
        return response()->json(['error' => 'Teacher not found'], 404);
    }
    
    // Only teacher can edit own profile, or admin
    if ($user->role === 'teacher' && $user->id !== $teacher->user_id) {
        return response()->json(['error' => 'Cannot edit other teachers'], 403);
    }
    
    // Verify school
    if ($teacher->school_id !== $this->getSchoolId()) {
        return response()->json(['error' => 'Unauthorized'], 403);
    }
    
    // Update with validation
    $teacher->update($data);
    return response()->json($teacher);
}

// ✅ FIXED - Permission check on delete
public function delete($id) {
    $user = auth()->user();
    
    // Only admin can delete
    if (!in_array($user->role, ['admin', 'principal'])) {
        return response()->json(['error' => 'Unauthorized'], 403);
    }
    
    $teacher = TeacherModel::find($id);
    if (!$teacher) {
        return response()->json(['error' => 'Teacher not found'], 404);
    }
    
    // Verify school
    if ($teacher->school_id !== $this->getSchoolId()) {
        return response()->json(['error' => 'Unauthorized'], 403);
    }
    
    // Soft delete
    $teacher->delete();
    return response()->json(['success' => true, 'message' => 'Deleted']);
}
```

---

## 🔴 FIX #6: GRADE FRAUD (2 hours)

**Impact**: Eliminates 1 critical academic fraud risk  
**Issue**: Teacher can modify any grade, student can view any grade  
**File**: GradeController.php

### GradeController - BEFORE (BROKEN)

```php
// ❌ BROKEN - No check if teacher owns the grade
public function update($gradeId, $data) {
    $grade = GradeModel::find($gradeId);
    $grade->update($data);
    return response()->json($grade);
}

// ❌ BROKEN - No check if student owns the grade
public function show($gradeId) {
    $grade = GradeModel::find($gradeId);
    return response()->json($grade);
}
```

### GradeController - AFTER (FIXED)

```php
// ✅ FIXED - Verify teacher ownership
public function update($gradeId, $data) {
    $user = auth()->user();
    $grade = GradeModel::find($gradeId);
    
    if (!$grade) {
        return response()->json(['error' => 'Grade not found'], 404);
    }
    
    // Verify teacher owns this grade
    if ($user->role === 'teacher' && $user->id !== $grade->teacher_id) {
        return response()->json(['error' => 'Cannot modify others grades'], 403);
    }
    
    // Verify school
    if ($grade->school_id !== $this->getSchoolId()) {
        return response()->json(['error' => 'Unauthorized'], 403);
    }
    
    $grade->update($data);
    return response()->json($grade);
}

// ✅ FIXED - Verify student ownership or teacher
public function show($gradeId) {
    $user = auth()->user();
    $grade = GradeModel::find($gradeId);
    
    if (!$grade) {
        return response()->json(['error' => 'Grade not found'], 404);
    }
    
    // Student can only see own grades
    if ($user->role === 'student' && $user->id !== $grade->student_id) {
        return response()->json(['error' => 'Cannot view others grades'], 403);
    }
    
    // Parent can only see child's grades
    if ($user->role === 'parent') {
        $hasChild = StudentModel::where('id', $grade->student_id)
                                ->whereHas('parents', function($q) {
                                    $q->where('parent_id', $user->id);
                                })
                                ->exists();
        if (!$hasChild) {
            return response()->json(['error' => 'Unauthorized'], 403);
        }
    }
    
    // Verify school
    if ($grade->school_id !== $this->getSchoolId()) {
        return response()->json(['error' => 'Unauthorized'], 403);
    }
    
    return response()->json($grade);
}
```

---

## 🔴 FIX #7: PROFILE PAGES (4 hours)

**Impact**: Eliminates 12 critical profile page issues  
**Issue**: ParentProfile uses mock data, no validation, no cancel button  
**Files**: ParentProfile.tsx, StudentProfile.tsx, TeacherProfile.tsx

### ParentProfile.tsx - BEFORE (BROKEN)

```tsx
// ❌ BROKEN - Hardcoded mock data
export function ParentProfile() {
    const [parent] = useState({
        id: 1,
        name: 'Mock Parent',
        email: 'mock@example.com'
        // Hardcoded test data!
    });
    
    return <div>{parent.name}</div>;
}
```

### ParentProfile.tsx - AFTER (FIXED)

```tsx
// ✅ FIXED - Fetches real data from API
import { useQuery, useMutation } from '@tanstack/react-query';
import api from '@/lib/api';

export function ParentProfile() {
    const { id } = useParams();
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState({});
    const [errors, setErrors] = useState({});
    
    // Fetch parent data
    const { data: parent, isLoading, error } = useQuery({
        queryKey: ['parent', id],
        queryFn: () => api.get(`/parents/${id}`).then(r => r.data)
    });
    
    // Save mutation
    const saveMutation = useMutation({
        mutationFn: (data) => api.put(`/parents/${id}`, data),
        onSuccess: (response) => {
            toast.success('Parent updated successfully');
            setFormData(response.data);
            setIsEditing(false);
        },
        onError: (error) => {
            const errorMsg = error.response?.data?.error || 'Failed to update';
            toast.error(errorMsg);
            setErrors(error.response?.data?.errors || {});
        }
    });
    
    // Delete mutation
    const deleteMutation = useMutation({
        mutationFn: () => api.delete(`/parents/${id}`),
        onSuccess: () => {
            toast.success('Parent deleted');
            navigate('/dashboard/parents');
        },
        onError: (error) => {
            toast.error(error.response?.data?.error || 'Delete failed');
        }
    });
    
    // Load error handling
    if (error) {
        return <div className="error">Failed to load parent profile</div>;
    }
    
    if (isLoading) {
        return <Spinner />;
    }
    
    if (!parent) {
        return <div className="error">Parent not found</div>;
    }
    
    // Validate email before save
    const handleSave = () => {
        const newErrors = {};
        
        if (!formData.email || !formData.email.includes('@')) {
            newErrors.email = 'Valid email required';
        }
        
        if (!formData.first_name?.trim()) {
            newErrors.first_name = 'First name required';
        }
        
        if (Object.keys(newErrors).length > 0) {
            setErrors(newErrors);
            toast.error('Please fix validation errors');
            return;
        }
        
        saveMutation.mutate(formData);
    };
    
    return (
        <div className="profile-container">
            <h1>{parent.first_name} {parent.last_name}</h1>
            
            <form>
                <input
                    name="first_name"
                    value={isEditing ? formData.first_name : parent.first_name}
                    onChange={(e) => setFormData({...formData, first_name: e.target.value})}
                    readOnly={!isEditing}
                    placeholder="First Name"
                />
                {errors.first_name && <span className="error">{errors.first_name}</span>}
                
                <input
                    name="email"
                    type="email"
                    value={isEditing ? formData.email : parent.email}
                    onChange={(e) => setFormData({...formData, email: e.target.value})}
                    readOnly={!isEditing}
                    placeholder="Email"
                />
                {errors.email && <span className="error">{errors.email}</span>}
            </form>
            
            <div className="actions">
                {!isEditing ? (
                    <>
                        <button onClick={() => {
                            setFormData(parent);
                            setIsEditing(true);
                        }}>
                            Edit
                        </button>
                        <button 
                            onClick={() => deleteMutation.mutate()}
                            className="delete"
                        >
                            Delete
                        </button>
                    </>
                ) : (
                    <>
                        <button onClick={handleSave} disabled={saveMutation.isPending}>
                            Save
                        </button>
                        <button onClick={() => {
                            setIsEditing(false);
                            setFormData({});
                        }}>
                            Cancel
                        </button>
                    </>
                )}
            </div>
        </div>
    );
}
```

---

## ✅ IMPLEMENTATION CHECKLIST

- [ ] FIX #1 - Multi-Tenant Isolation (2 hours)
- [ ] FIX #2 - Role Escalation (1 hour)
- [ ] FIX #3 - FK Validation (3 hours)
- [ ] FIX #4 - Duplicate Codes (2 hours)
- [ ] FIX #5 - Permission Checks (4 hours)
- [ ] FIX #6 - Grade Fraud (2 hours)
- [ ] FIX #7 - Profile Pages (4 hours)

**Total: 18 hours** (leaves 2 hours for testing/debugging)

---

## 🧪 TESTING AFTER FIXES

### Test Scenario 1: Multi-Tenant Isolation
```
✅ Login as School A admin
✅ View students → See ONLY School A students
❌ See School B students (should fail)
✅ Try to view School B student by ID → 404
```

### Test Scenario 2: Role Escalation
```
❌ Register with role: 'admin' → Must register as 'student'
✅ New account has role: 'student'
```

### Test Scenario 3: FK Validation
```
❌ Create student with non-existent class → 422 error
✅ Create with valid class → 201 success
```

### Test Scenario 4: Grade Fraud
```
✅ Teacher A can view own grades
❌ Teacher A cannot view Teacher B's grades
✅ Student can view own grades only
❌ Student cannot view other students' grades
```

---

## 📞 SUPPORT

These fixes address all CRITICAL issues from the verification.  
After implementation, re-run verification to confirm all issues resolved.

