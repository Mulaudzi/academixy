# CRUD VERIFICATION - RECOMMENDED CODE FIXES

## Quick Reference: All 23 Issues with Solutions

---

# CRITICAL FIXES (Must Do First)

## Issue 1: Email Format Validation Missing - StudentController
**File:** `StudentController.php` **Line:** 210-216

### Current Code (BROKEN):
```php
if (!empty($data['email'])) {
    // NO EMAIL VALIDATION - WRONG!
    $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
    $stmt->execute([$data['email']]);
    if ($stmt->fetch()) {
        return $this->error('Email already exists', 409);
    }
```

### Fixed Code:
```php
if (!empty($data['email'])) {
    // VALIDATE EMAIL FORMAT FIRST
    if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
        return $this->error('Invalid email format', 422);
    }
    
    // THEN CHECK UNIQUENESS
    $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
    $stmt->execute([$data['email']]);
    if ($stmt->fetch()) {
        return $this->error('Email already exists', 409);
    }
}
```

---

## Issue 2: Class ID Not Validated - StudentController
**File:** `StudentController.php` **Line:** 248

### Current Code (BROKEN):
```php
'class_id' => $data['class_id'] ?? null,  // ACCEPTS ANY VALUE - WRONG!
```

### Fixed Code - Add Validation in store():
```php
// Add this validation block before INSERT
if (!empty($data['class_id'])) {
    $stmt = $this->db->prepare("
        SELECT id FROM classes 
        WHERE id = ? AND school_id = ?
    ");
    $stmt->execute([$data['class_id'], $payload['school_id']]);
    if (!$stmt->fetch()) {
        return $this->error('Invalid class ID', 422);
    }
}

// Then proceed with insert
'class_id' => $data['class_id'] ?? null,
```

---

## Issue 3: Parent ID Not Validated - StudentController
**File:** `StudentController.php` **Lines:** 251-255

### Current Code (BROKEN):
```php
if (!empty($data['parent_id'])) {
    $stmt = $this->db->prepare("
        INSERT INTO student_parents (parent_id, student_id, relationship)
        VALUES (?, ?, ?)
    ");  // NO CHECK IF PARENT EXISTS - WRONG!
    $stmt->execute([$data['parent_id'], $id, $data['relationship'] ?? 'parent']);
}
```

### Fixed Code:
```php
if (!empty($data['parent_id'])) {
    // VALIDATE PARENT EXISTS AND BELONGS TO SCHOOL
    $stmt = $this->db->prepare("
        SELECT id FROM parents 
        WHERE id = ? AND school_id = ?
    ");
    $stmt->execute([$data['parent_id'], $payload['school_id']]);
    if (!$stmt->fetch()) {
        return $this->error('Invalid parent ID', 422);
    }
    
    // NOW INSERT
    $stmt = $this->db->prepare("
        INSERT INTO student_parents (parent_id, student_id, relationship)
        VALUES (?, ?, ?)
    ");
    $stmt->execute([$data['parent_id'], $id, $data['relationship'] ?? 'parent']);
}
```

---

## Issue 4: Subject IDs Not Validated - TeacherController
**File:** `TeacherController.php` **Lines:** 169-173

### Current Code (BROKEN):
```php
if (!empty($data['subject_ids']) && is_array($data['subject_ids'])) {
    $stmt = $this->db->prepare("INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)");
    foreach ($data['subject_ids'] as $subjectId) {
        $stmt->execute([$teacherId, $subjectId]);  // NO CHECK IF SUBJECT EXISTS - WRONG!
    }
}
```

### Fixed Code:
```php
if (!empty($data['subject_ids']) && is_array($data['subject_ids'])) {
    // VALIDATE ALL SUBJECTS FIRST
    foreach ($data['subject_ids'] as $subjectId) {
        $stmt = $this->db->prepare("
            SELECT id FROM subjects 
            WHERE id = ? AND school_id = ?
        ");
        $stmt->execute([$subjectId, $payload['school_id']]);
        if (!$stmt->fetch()) {
            return $this->error("Invalid subject ID: {$subjectId}", 422);
        }
    }
    
    // NOW INSERT
    $stmt = $this->db->prepare("INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)");
    foreach ($data['subject_ids'] as $subjectId) {
        $stmt->execute([$teacherId, $subjectId]);
    }
}
```

---

## Issue 5: Class IDs Not Validated - TeacherController
**File:** `TeacherController.php` **Lines:** 175-179

### Current Code (BROKEN):
```php
if (!empty($data['class_ids']) && is_array($data['class_ids'])) {
    $stmt = $this->db->prepare("INSERT INTO teacher_classes (teacher_id, class_id) VALUES (?, ?)");
    foreach ($data['class_ids'] as $classId) {
        $stmt->execute([$teacherId, $classId]);  // NO CHECK IF CLASS EXISTS - WRONG!
    }
}
```

### Fixed Code:
```php
if (!empty($data['class_ids']) && is_array($data['class_ids'])) {
    // VALIDATE ALL CLASSES FIRST
    foreach ($data['class_ids'] as $classId) {
        $stmt = $this->db->prepare("
            SELECT id FROM classes 
            WHERE id = ? AND school_id = ?
        ");
        $stmt->execute([$classId, $payload['school_id']]);
        if (!$stmt->fetch()) {
            return $this->error("Invalid class ID: {$classId}", 422);
        }
    }
    
    // NOW INSERT
    $stmt = $this->db->prepare("INSERT INTO teacher_classes (teacher_id, class_id) VALUES (?, ?)");
    foreach ($data['class_ids'] as $classId) {
        $stmt->execute([$teacherId, $classId]);
    }
}
```

---

## Issue 6: Email Format Not Validated - TeacherController
**File:** `TeacherController.php` **Lines:** 145-151

### Current Code (BROKEN):
```php
if (!empty($data['email'])) {
    // NO EMAIL VALIDATION - WRONG!
    $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
    $stmt->execute([$data['email']]);
    if ($stmt->fetch()) {
        return $this->error('Email already exists', 409);
    }
```

### Fixed Code:
```php
if (!empty($data['email'])) {
    // VALIDATE EMAIL FORMAT FIRST
    if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
        return $this->error('Invalid email format', 422);
    }
    
    // THEN CHECK UNIQUENESS
    $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
    $stmt->execute([$data['email']]);
    if ($stmt->fetch()) {
        return $this->error('Email already exists', 409);
    }
}
```

---

## Issue 7: School Isolation Violated - ParentController::linkStudent
**File:** `ParentController.php` **Lines:** 275-294

### Current Code (BROKEN - CRITICAL SECURITY ISSUE):
```php
public function linkStudent($parentId, $data) {
    $payload = RBACMiddleware::requirePermission('parents.update');
    
    if (empty($data['student_id']) || empty($data['relation'])) {
        return $this->error('student_id and relation are required', 400);
    }

    // NO VALIDATION THAT STUDENT_ID AND PARENT_ID EXIST
    // NO VALIDATION THAT THEY'RE IN SAME SCHOOL - WRONG!
    // NO VALIDATION THAT RELATION IS VALID ENUM - WRONG!
    
    $stmt = $this->db->prepare("
        INSERT INTO student_parents (student_id, parent_id, relation, is_primary, 
            is_emergency_contact, can_pickup, financial_responsible, student_parent_code, relationship_code)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE 
            relation = VALUES(relation),
            ...
    ");
```

### Fixed Code:
```php
public function linkStudent($parentId, $data) {
    $payload = RBACMiddleware::requirePermission('parents.update');
    
    if (empty($data['student_id']) || empty($data['relation'])) {
        return $this->error('student_id and relation are required', 422);
    }

    // STEP 1: VALIDATE PARENT EXISTS AND GET SCHOOL
    $stmt = $this->db->prepare("SELECT id, school_id FROM parents WHERE id = ?");
    $stmt->execute([$parentId]);
    $parent = $stmt->fetch();
    if (!$parent) {
        return $this->error('Parent not found', 404);
    }
    
    // STEP 2: VALIDATE STUDENT EXISTS AND IS IN SAME SCHOOL
    $stmt = $this->db->prepare("
        SELECT id FROM students 
        WHERE id = ? AND school_id = ?
    ");
    $stmt->execute([$data['student_id'], $parent['school_id']]);
    if (!$stmt->fetch()) {
        return $this->error('Student not found or not in same school', 404);
    }
    
    // STEP 3: VALIDATE RELATION IS VALID ENUM
    $validRelations = ['father', 'mother', 'guardian', 'grandparent', 'sibling', 'other'];
    if (!in_array($data['relation'], $validRelations)) {
        return $this->error('Invalid relation type. Must be one of: ' . implode(', ', $validRelations), 422);
    }
    
    // STEP 4: NOW PROCEED WITH INSERT
    $studentParentCode = $this->generateCode();
    $relationshipCode = $this->generateCode();

    $stmt = $this->db->prepare("
        INSERT INTO student_parents (student_id, parent_id, relation, is_primary, 
            is_emergency_contact, can_pickup, financial_responsible, student_parent_code, relationship_code)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE 
            relation = VALUES(relation),
            is_primary = VALUES(is_primary),
            is_emergency_contact = VALUES(is_emergency_contact),
            can_pickup = VALUES(can_pickup),
            financial_responsible = VALUES(financial_responsible)
    ");
    
    $stmt->execute([
        $data['student_id'],
        $parentId,
        $data['relation'],
        $data['is_primary'] ?? 0,
        $data['is_emergency_contact'] ?? 0,
        $data['can_pickup'] ?? 1,
        $data['financial_responsible'] ?? 0,
        $studentParentCode,
        $relationshipCode
    ]);

    $this->logAudit($payload['user_id'], 'parent_student_linked', "Linked parent {$parentId} to student {$data['student_id']}");

    return $this->success(null, 'Student linked successfully');
}
```

---

# HIGH PRIORITY FIXES

## Issue 8: HTTP Status Codes - All Controllers

### All Controllers - Lines indicated:

**StudentController:**
- Line 201: `return $this->error("$field is required", 400);`
- Line 210: `return $this->error('Invalid email format', 400);` (when added)
- Line 334: `return $this->error('Invalid email format', 400);`
- Line 340: `return $this->error('First name must be at least 2 characters', 400);`

**TeacherController:**
- Line 141: `return $this->error("$field is required", 400);`
- Line 276: `return $this->error('First name must be at least 2 characters', 400);`
- Line 278: `return $this->error('Last name must be at least 2 characters', 400);`

**ParentController:**
- Line 115: `return $this->error("Field '{$field}' is required", 400);`
- Line 121: `return $this->error('Invalid email format', 400);`
- Line 125: `return $this->error('Invalid phone number format', 400);`

### Fix Pattern:
```php
// BEFORE:
return $this->error("$field is required", 400);

// AFTER:
return $this->error("$field is required", 422);
```

---

## Issue 9: Class ID Not Validated on Update - StudentController
**File:** `StudentController.php` **Line:** 354-367

### Current Code (BROKEN):
```php
$updatable = [
    'first_name', 'last_name', 'date_of_birth', 'gender', 
    'grade', 'class_id', 'address', 'medical_info',  // class_id NOT VALIDATED
    'emergency_contact', 'status'
];

foreach ($updatable as $field) {
    if (isset($data[$field])) {
        $fields[] = "{$field} = ?";
        $values[] = $data[$field];  // NO VALIDATION
    }
}
```

### Fixed Code:
```php
// ADD VALIDATION BEFORE UPDATE
if (isset($data['class_id']) && !empty($data['class_id'])) {
    $stmt = $this->db->prepare("
        SELECT id FROM classes 
        WHERE id = ? AND school_id = ?
    ");
    $stmt->execute([$data['class_id'], $payload['school_id']]);
    if (!$stmt->fetch()) {
        return $this->error('Invalid class ID', 422);
    }
}

$updatable = [
    'first_name', 'last_name', 'date_of_birth', 'gender', 
    'grade', 'class_id', 'address', 'medical_info', 
    'emergency_contact', 'status'
];

foreach ($updatable as $field) {
    if (isset($data[$field])) {
        $fields[] = "{$field} = ?";
        $values[] = $data[$field];
    }
}
```

---

## Issue 10: Subject IDs Not Validated on Update - TeacherController
**File:** `TeacherController.php` **Line:** 295-300

### Current Code (BROKEN):
```php
if (isset($data['subject_ids']) && is_array($data['subject_ids'])) {
    $this->db->prepare("DELETE FROM teacher_subjects WHERE teacher_id = ?")->execute([$id]);
    $stmt = $this->db->prepare("INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)");
    foreach ($data['subject_ids'] as $subjectId) {
        $stmt->execute([$id, $subjectId]);  // NO VALIDATION
    }
}
```

### Fixed Code:
```php
if (isset($data['subject_ids']) && is_array($data['subject_ids'])) {
    // VALIDATE ALL SUBJECTS FIRST
    foreach ($data['subject_ids'] as $subjectId) {
        $stmt = $this->db->prepare("
            SELECT id FROM subjects 
            WHERE id = ? AND school_id = ?
        ");
        $stmt->execute([$subjectId, $payload['school_id']]);
        if (!$stmt->fetch()) {
            return $this->error("Invalid subject ID: {$subjectId}", 422);
        }
    }
    
    // NOW DELETE AND REINSERT
    $this->db->prepare("DELETE FROM teacher_subjects WHERE teacher_id = ?")->execute([$id]);
    $stmt = $this->db->prepare("INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)");
    foreach ($data['subject_ids'] as $subjectId) {
        $stmt->execute([$id, $subjectId]);
    }
}
```

---

## Issue 11: Class IDs Not Validated on Update - TeacherController
**File:** `TeacherController.php` **Line:** 302-307

### Current Code (BROKEN):
```php
if (isset($data['class_ids']) && is_array($data['class_ids'])) {
    $this->db->prepare("DELETE FROM teacher_classes WHERE teacher_id = ?")->execute([$id]);
    $stmt = $this->db->prepare("INSERT INTO teacher_classes (teacher_id, class_id) VALUES (?, ?)");
    foreach ($data['class_ids'] as $classId) {
        $stmt->execute([$id, $classId]);  // NO VALIDATION
    }
}
```

### Fixed Code:
```php
if (isset($data['class_ids']) && is_array($data['class_ids'])) {
    // VALIDATE ALL CLASSES FIRST
    foreach ($data['class_ids'] as $classId) {
        $stmt = $this->db->prepare("
            SELECT id FROM classes 
            WHERE id = ? AND school_id = ?
        ");
        $stmt->execute([$classId, $payload['school_id']]);
        if (!$stmt->fetch()) {
            return $this->error("Invalid class ID: {$classId}", 422);
        }
    }
    
    // NOW DELETE AND REINSERT
    $this->db->prepare("DELETE FROM teacher_classes WHERE teacher_id = ?")->execute([$id]);
    $stmt = $this->db->prepare("INSERT INTO teacher_classes (teacher_id, class_id) VALUES (?, ?)");
    foreach ($data['class_ids'] as $classId) {
        $stmt->execute([$id, $classId]);
    }
}
```

---

## Issue 12: Email Format Not Validated on Update - ParentController
**File:** `ParentController.php` **Line:** 175-185

### Current Code (BROKEN):
```php
$allowedFields = [
    'first_name', 'last_name', 'email', 'phone', 'alternate_phone',  // email NOT VALIDATED
    'id_number', 'occupation', 'employer', 'work_phone', 'address',
    'city', 'postal_code', 'preferred_contact', 'status', 'photo'
];

foreach ($allowedFields as $field) {
    if (isset($data[$field])) {
        $fields[] = "{$field} = ?";
        $values[] = $data[$field];  // NO VALIDATION
    }
}
```

### Fixed Code:
```php
// ADD VALIDATION FOR EMAIL AND PHONE
if (isset($data['email']) && !empty($data['email'])) {
    if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
        return $this->error('Invalid email format', 422);
    }
}

if (isset($data['phone']) && !empty($data['phone'])) {
    if (!preg_match('/^[\d\s\+\-\(\)]{7,20}$/', $data['phone'])) {
        return $this->error('Invalid phone number format', 422);
    }
}

if (isset($data['alternate_phone']) && !empty($data['alternate_phone'])) {
    if (!preg_match('/^[\d\s\+\-\(\)]{7,20}$/', $data['alternate_phone'])) {
        return $this->error('Invalid alternate phone number format', 422);
    }
}

$allowedFields = [
    'first_name', 'last_name', 'email', 'phone', 'alternate_phone',
    'id_number', 'occupation', 'employer', 'work_phone', 'address',
    'city', 'postal_code', 'preferred_contact', 'status', 'photo'
];

foreach ($allowedFields as $field) {
    if (isset($data[$field])) {
        $fields[] = "{$field} = ?";
        $values[] = $data[$field];
    }
}
```

---

# MEDIUM PRIORITY FIXES

## Issue 13: Deleted Students Still Returned - StudentController
**File:** `StudentController.php` **Line:** 89-112

### Current Code (BROKEN):
```php
$stmt = $this->db->prepare("
    SELECT s.*, u.email, u.phone, u.avatar,
           c.name as class_name, c.grade as class_grade,
           sch.name as school_name
    FROM students s
    LEFT JOIN users u ON s.user_id = u.id
    LEFT JOIN classes c ON s.class_id = c.id
    LEFT JOIN schools sch ON s.school_id = sch.id
    WHERE (s.id = ? OR s.student_code = ?) AND s.school_id = ?
");  // NO STATUS FILTER - WRONG!
```

### Fixed Code:
```php
$stmt = $this->db->prepare("
    SELECT s.*, u.email, u.phone, u.avatar,
           c.name as class_name, c.grade as class_grade,
           sch.name as school_name
    FROM students s
    LEFT JOIN users u ON s.user_id = u.id
    LEFT JOIN classes c ON s.class_id = c.id
    LEFT JOIN schools sch ON s.school_id = sch.id
    WHERE (s.id = ? OR s.student_code = ?) AND s.school_id = ? AND s.status = 'active'
");  // ADDED STATUS FILTER
```

---

## Issue 14: Deleted Teachers Still Returned - TeacherController
**File:** `TeacherController.php` **Line:** 75-81

### Current Code (BROKEN):
```php
$stmt = $this->db->prepare("
    SELECT t.*, u.email, u.phone, u.avatar
    FROM teachers t
    LEFT JOIN users u ON t.user_id = u.id
    WHERE t.id = ? AND t.school_id = ?
");  // NO STATUS FILTER - WRONG!
```

### Fixed Code:
```php
$stmt = $this->db->prepare("
    SELECT t.*, u.email, u.phone, u.avatar
    FROM teachers t
    LEFT JOIN users u ON t.user_id = u.id
    WHERE t.id = ? AND t.school_id = ? AND t.status = 'active'
");  // ADDED STATUS FILTER
```

---

## Issue 15: Deleted Parents Still Returned - ParentController
**File:** `ParentController.php` **Line:** 98-106

### Current Code (BROKEN):
```php
$stmt = $this->db->prepare("
    SELECT p.*, s.name as school_name
    FROM parents p
    LEFT JOIN schools s ON p.school_id = s.id
    WHERE p.id = ? AND p.school_id = ?
");  // NO STATUS FILTER - WRONG!
```

### Fixed Code:
```php
$stmt = $this->db->prepare("
    SELECT p.*, s.name as school_name
    FROM parents p
    LEFT JOIN schools s ON p.school_id = s.id
    WHERE p.id = ? AND p.school_id = ? AND p.status = 'active'
");  // ADDED STATUS FILTER
```

---

## Issue 16: Hardcoded Passwords - StudentController
**File:** `StudentController.php` **Line:** 217

### Current Code (WRONG - SECURITY RISK):
```php
$defaultPassword = password_hash('student123', PASSWORD_ARGON2ID);
```

### Fixed Code:
```php
// Generate random 12-character password
$randomPassword = bin2hex(random_bytes(6));  // 12 hex chars
$defaultPassword = password_hash($randomPassword, PASSWORD_ARGON2ID);

// TODO: Email password to user for secure delivery
// Don't store plaintext password anywhere
```

---

## Issue 17: Hardcoded Passwords - TeacherController
**File:** `TeacherController.php` **Line:** 152

### Same Fix as Issue 16

---

## Issue 18: Status Not Validated - StudentController
**File:** `StudentController.php` **Line:** 358

### Current Code (BROKEN):
```php
if (isset($data['status'])) {  // NO VALIDATION OF ENUM VALUES
    $fields[] = "status = ?";
    $values[] = $data['status'];
}
```

### Fixed Code:
```php
if (isset($data['status'])) {
    // VALIDATE STATUS IS VALID ENUM
    $validStatuses = ['active', 'inactive', 'suspended', 'graduated', 'transferred'];
    if (!in_array($data['status'], $validStatuses)) {
        return $this->error('Invalid status. Must be one of: ' . implode(', ', $validStatuses), 422);
    }
    $fields[] = "status = ?";
    $values[] = $data['status'];
}
```

---

## Issue 19: Status Not Validated - TeacherController
**File:** `TeacherController.php` **Line:** 287

### Current Code (BROKEN):
```php
if (isset($data['status'])) {  // NO VALIDATION OF ENUM VALUES
    $fields[] = "status = ?";
    $values[] = $data['status'];
}
```

### Fixed Code:
```php
if (isset($data['status'])) {
    // VALIDATE STATUS IS VALID ENUM
    $validStatuses = ['active', 'inactive', 'on_leave'];
    if (!in_array($data['status'], $validStatuses)) {
        return $this->error('Invalid status. Must be one of: ' . implode(', ', $validStatuses), 422);
    }
    $fields[] = "status = ?";
    $values[] = $data['status'];
}
```

---

## Issue 20: Duplicate Parent Prevention - ParentController
**File:** `ParentController.php` **Line:** 128-150

### Current Code (MISSING DUPLICATE CHECK):
```php
// Generate parent ID
$parentId = 'PAR' . date('Y') . str_pad(rand(1, 99999), 5, '0', STR_PAD_LEFT);

$stmt = $this->db->prepare("
    INSERT INTO parents (
        parent_id, school_id, first_name, last_name, email, phone, 
        ...
    ) VALUES (?, ?, ?, ?, ?, ?, ...)"
);  // NO CHECK IF EMAIL/PHONE ALREADY EXISTS
```

### Fixed Code:
```php
// Validate no duplicate email/phone in school
if (!empty($data['email'])) {
    $stmt = $this->db->prepare("
        SELECT id FROM parents 
        WHERE email = ? AND school_id = ?
    ");
    $stmt->execute([$data['email'], $payload['school_id']]);
    if ($stmt->fetch()) {
        return $this->error('Parent with this email already exists in school', 409);
    }
}

if (!empty($data['phone'])) {
    $stmt = $this->db->prepare("
        SELECT id FROM parents 
        WHERE phone = ? AND school_id = ?
    ");
    $stmt->execute([$data['phone'], $payload['school_id']]);
    if ($stmt->fetch()) {
        return $this->error('Parent with this phone already exists in school', 409);
    }
}

// Generate parent ID - use counter instead of random
$stmt = $this->db->prepare("
    SELECT COUNT(*) as count FROM parents 
    WHERE school_id = ? AND YEAR(created_at) = YEAR(NOW())
");
$stmt->execute([$payload['school_id']]);
$count = $stmt->fetch()['count'] + 1;
$parentId = 'PAR' . date('Y') . str_pad($count, 5, '0', STR_PAD_LEFT);

// Continue with insert
```

---

## Issue 21: Code Collision Risk - All Controllers

### Current Code (ALL CONTROLLERS):
```php
private function generateCode() {
    $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    $code = '';
    for ($i = 0; $i < 13; $i++) {
        $code .= $chars[rand(0, strlen($chars) - 1)];
    }
    return $code;  // NO COLLISION CHECK - WRONG!
}
```

### Fixed Code - Create Service:
```php
// api/services/CodeGenerator.php
class CodeGenerator {
    private $db;
    
    public function __construct() {
        $this->db = getDB();
    }
    
    public function generateUniqueCode($tableName, $columnName = 'code') {
        // Try up to 10 times to generate unique code
        for ($attempt = 0; $attempt < 10; $attempt++) {
            $code = $this->generate();
            
            // Check if code already exists
            $stmt = $this->db->prepare("SELECT id FROM {$tableName} WHERE {$columnName} = ?");
            $stmt->execute([$code]);
            if (!$stmt->fetch()) {
                return $code;  // UNIQUE CODE FOUND
            }
        }
        
        // Fallback: use UUID if random fails
        return bin2hex(random_bytes(16));
    }
    
    private function generate() {
        $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        $code = '';
        for ($i = 0; $i < 13; $i++) {
            $code .= $chars[rand(0, strlen($chars) - 1)];
        }
        return $code;
    }
}

// Usage in controllers:
$codeGenerator = new CodeGenerator();
$studentCode = $codeGenerator->generateUniqueCode('students', 'student_code');
```

---

# OPTIONAL ENHANCEMENTS (Nice to Have)

## Issue 22: Add Concurrency Protection
**Files:** All Controllers

### Option A: Use timestamps (Simple)
```php
// In UPDATE operations, check that record hasn't changed
if (isset($data['updated_at'])) {
    $stmt = $this->db->prepare("
        SELECT updated_at FROM students 
        WHERE id = ? AND school_id = ?
    ");
    $stmt->execute([$id, $payload['school_id']]);
    $existing = $stmt->fetch();
    
    if ($existing['updated_at'] !== $data['updated_at']) {
        return $this->error('Record has been modified by another user', 409);
    }
}
```

### Option B: Add version field (Better)
```sql
ALTER TABLE students ADD COLUMN IF NOT EXISTS version INT DEFAULT 1;

-- In UPDATE:
$stmt = $this->db->prepare("
    UPDATE students 
    SET ..., version = version + 1 
    WHERE id = ? AND version = ? AND school_id = ?
");
$result = $stmt->execute([$id, $currentVersion, $payload['school_id']]);

if ($stmt->rowCount() === 0) {
    return $this->error('Record has been modified by another user', 409);
}
```

---

## Issue 23: Implement Idempotency for POST Requests
**Files:** All Controllers

### Pattern:
```php
public function store($data) {
    // Generate idempotency key from request headers
    $idempotencyKey = $_SERVER['HTTP_IDEMPOTENCY_KEY'] ?? null;
    
    if ($idempotencyKey) {
        // Check if we've already processed this request
        $stmt = $this->db->prepare("
            SELECT response FROM idempotency_keys 
            WHERE key = ? AND created_at > DATE_SUB(NOW(), INTERVAL 24 HOUR)
        ");
        $stmt->execute([$idempotencyKey]);
        $existing = $stmt->fetch();
        
        if ($existing) {
            // Return cached response
            return json_decode($existing['response'], true);
        }
    }
    
    // Process request normally
    $result = $this->createStudent($data);
    
    // Cache response for idempotency
    if ($idempotencyKey) {
        $stmt = $this->db->prepare("
            INSERT INTO idempotency_keys (key, response, created_at)
            VALUES (?, ?, NOW())
            ON DUPLICATE KEY UPDATE response = VALUES(response), created_at = NOW()
        ");
        $stmt->execute([$idempotencyKey, json_encode($result)]);
    }
    
    return $result;
}
```

---

# IMPLEMENTATION ROADMAP

## Day 1 - Critical Security Fixes
- [ ] Fix email format validation (Issues 1, 6)
- [ ] Fix FK validation for IDs (Issues 2, 3, 4, 5, 8)
- [ ] Fix school isolation in linkStudent (Issue 7)
- [ ] Run tests

## Day 2 - Validation & Status Codes
- [ ] Fix all HTTP status codes to 422 (Issue 8)
- [ ] Add FK validation on UPDATE (Issues 9, 10, 11, 12)
- [ ] Add validation for PATCH operations

## Day 3 - Data Integrity
- [ ] Filter soft-deleted records (Issues 13, 14, 15)
- [ ] Add status enum validation (Issues 18, 19)
- [ ] Add relation enum validation (Issue 7)
- [ ] Add duplicate prevention (Issue 20)

## Day 4 - Robustness
- [ ] Fix code collision risk (Issue 21)
- [ ] Replace hardcoded passwords (Issues 16, 17)
- [ ] Add concurrency protection (Issue 22)
- [ ] Full regression testing

## Day 5 - Polish
- [ ] Implement idempotency (Issue 23)
- [ ] Performance optimization
- [ ] Security audit

---

**Total Estimated Effort:** 40-50 developer hours  
**Risk Level if Not Fixed:** HIGH  
**Priority:** CRITICAL

