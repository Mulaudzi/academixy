# CODE GENERATION AUDIT REPORT
## API Controllers *_code Field Handling Analysis
**Date:** January 22, 2026

---

## EXECUTIVE SUMMARY

This report analyzes how all INSERT statements in the `api/controllers` directory handle 13-character mixed-case alphanumeric *_code fields. The audit identified **inconsistent code generation patterns** across controllers and **critical issues** requiring attention.

### Key Findings:
- ✅ **Most controllers:** Using `generateCode()` method (PHP-based) 
- ❌ **ParentController:** Using database `generate_identifier()` function (SQL-based)
- ⚠️ **Mixed implementations:** Some controllers use incomplete/fallback code
- 📋 **Audit logs:** All using `generateCode()` with string shuffling (non-uniform)

---

## DETAILED CODE GENERATION ANALYSIS

### **Pattern 1: PHP-Based generateCode() [MOST COMMON]**
Location: 15+ controllers

**Implementation:**
```php
private function generateCode() {
    $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    $code = '';
    for ($i = 0; $i < 13; $i++) {
        $code .= $chars[rand(0, strlen($chars) - 1)];
    }
    return $code;
}
```

**Controllers Using This Pattern:**
| File | Line | Code Field(s) | Status |
|------|------|---------------|--------|
| AdmissionController.php | 319 | `admission_code` | ✅ Proper |
| DisciplineController.php | 206 | `discipline_code` | ✅ Proper |
| AssignmentController.php | 291 | `assignment_code` | ✅ Proper |
| EventController.php | 217 | `event_code` | ✅ Proper |
| PayrollController.php | 208 | `payroll_code` | ✅ Proper |
| LibraryController.php | 277 | `book_code` | ✅ Proper |
| RoomController.php | 155 | `room_code` | ✅ Proper |
| AlumniController.php | 170 | Alumni-related codes | ✅ Proper |
| CommunicationController.php | 576 | `template_code`, `bulk_code`, `sms_code` | ✅ Proper |
| PaymentController.php | 347 | Payment-related codes | ✅ Proper |
| InvoiceController.php | 496 | `invoice_code`, `item_code` | ✅ Proper |
| GradeController.php | 343 | Grade-related codes | ✅ Proper |
| ExamController.php | 274 | Exam-related codes | ✅ Proper |
| AttendanceController.php | 453 | Attendance codes | ✅ Proper |
| StudentController.php | 562 | Student codes | ✅ Proper |
| StaffController.php | 324 | Staff codes | ✅ Proper |
| ClassController.php | 403 | `class_code` | ✅ Proper |
| SubjectController.php | ~100 | `subject_code` | ✅ Proper |
| SetupController.php | 400 | Multiple codes | ✅ Proper |

---

### **Pattern 2: Database-Based generate_identifier() [PROBLEMATIC]**
Location: ParentController.php only

**Implementation:**
```sql
INSERT INTO student_parents (..., student_parent_code, relationship_code)
VALUES (..., (SELECT generate_identifier()), (SELECT generate_identifier()))
```

**Controller:** [ParentController.php](ParentController.php#L320)
**Line:** 320
**Code Fields:** `student_parent_code`, `relationship_code`
**Issue:** 
- ❌ Relies on database function instead of consistent PHP generation
- ❌ May have slight differences in character distribution
- ⚠️ Database function defined in migration file

---

### **Pattern 3: Audit Logs - String Shuffle Method [INCONSISTENT]**
Location: Multiple controllers

**Implementation:**
```php
$logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
```

**Controllers Using This Pattern:**
| File | Line | Status |
|------|------|--------|
| AdmissionController.php | 313 | ⚠️ Different from main generateCode() |
| DisciplineController.php | 217 | ⚠️ Different from main generateCode() |
| EventController.php | 231 | ⚠️ Different from main generateCode() |
| ExportController.php | 970 | ⚠️ Different from main generateCode() |
| InvoiceController.php | 490 | ⚠️ Different from main generateCode() |
| ParentController.php | 384 | ⚠️ Different from main generateCode() |
| PaymentController.php | 341 | ⚠️ Different from main generateCode() |
| HealthController.php | 174 | ⚠️ Different from main generateCode() |
| RoomController.php | ~165 | ⚠️ Different from main generateCode() |
| RegistrationController.php | 243 | ⚠️ Different from main generateCode() |

**Issue:**
- ⚠️ Uses `str_shuffle()` (statistical distribution bias)
- ⚠️ Not guaranteed to maintain full character set after shuffle
- ⚠️ Inconsistent with the uniform `generateCode()` method
- **RECOMMENDATION:** Should use consistent method

---

## DETAILED INSERT STATEMENT ANALYSIS

### **Admissions Module**
**File:** [AdmissionController.php](AdmissionController.php)

#### INSERT 1: Create Admission Record (Line 85)
```php
$sql = "INSERT INTO admissions (school_id, application_number, first_name, last_name, 
        date_of_birth, gender, grade_applying, academic_year, parent_name, parent_email, 
        parent_phone, address, previous_school, documents, admission_code, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')";

$admissionCode = $this->generateCode();
$stmt->execute([..., $admissionCode]);
```
- **Code Field:** `admission_code`
- **Generation:** PHP `generateCode()` ✅
- **Method:** Explicit in INSERT
- **Status:** ✅ CORRECT

#### INSERT 2: Create Student from Admission (Line 221)
```php
$sql = "INSERT INTO students (student_id, school_id, first_name, last_name, 
        date_of_birth, gender, grade, address, previous_school, admission_date, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, CURDATE(), 'active')";

$studentId = 'STU' . date('Y') . str_pad(rand(1, 99999), 5, '0', STR_PAD_LEFT);
```
- **Code Field:** `student_id` (not a proper 13-char code!)
- **Generation:** Custom format `STU[YEAR][5-digit]`
- **Status:** ⚠️ ISSUE - Not using 13-character code format
- **Note:** Missing `student_code` generation

#### INSERT 3: Audit Log (Line 314)
```php
$logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
```
- **Code Field:** `log_code`
- **Generation:** String shuffle
- **Status:** ⚠️ INCONSISTENT with main generateCode()

---

### **Discipline Module**
**File:** [DisciplineController.php](DisciplineController.php)

#### INSERT 1: Create Discipline Record (Line 93)
```php
$sql = "INSERT INTO discipline_records (school_id, student_id, incident_date, 
        incident_type, category, description, action_taken, detention_date, 
        detention_duration, suspension_start, suspension_end, discipline_code, reported_by)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";

$stmt->execute([..., $this->generateCode(), $user['user_id']]);
```
- **Code Field:** `discipline_code`
- **Generation:** PHP `generateCode()` ✅
- **Method:** Explicit in INSERT
- **Status:** ✅ CORRECT

#### INSERT 2: Audit Log (Line 219)
```php
$logCode = substr(str_shuffle(...), 0, 13);
```
- **Status:** ⚠️ INCONSISTENT

---

### **Assignment Module**
**File:** [AssignmentController.php](AssignmentController.php)

#### INSERT: Create Assignment (Line 141)
```php
$sql = "INSERT INTO assignments (school_id, subject_id, class_id, teacher_id, 
        title, description, due_date, due_time, total_marks, attachment, 
        assignment_code, term, academic_year, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";

$stmt->execute([..., $this->generateCode(), ...]);
```
- **Code Field:** `assignment_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

---

### **Event Module**
**File:** [EventController.php](EventController.php)

#### INSERT: Create Event (Line 67)
```php
$stmt->execute([
    ...,
    $this->generateCode(),  // event_code
    ...
]);
```
- **Code Field:** `event_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

---

### **Communication Module**
**File:** [CommunicationController.php](CommunicationController.php)

#### INSERT 1: Message Template (Line 48)
```php
$sql = "INSERT INTO message_templates (school_id, name, type, subject, 
        content, variables, created_by, template_code)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)";

$templateCode = $this->generateCode();
$stmt->execute([..., $templateCode]);
```
- **Code Field:** `template_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

#### INSERT 2: Bulk Message (Line 148)
```php
$bulkCode = $this->generateCode();
```
- **Code Field:** `bulk_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

#### INSERT 3: SMS Log (Line 396)
```php
$smsCode = $this->generateCode();
```
- **Code Field:** `sms_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

---

### **Library Module**
**File:** [LibraryController.php](LibraryController.php)

#### INSERT: Add Book (Line 68)
```php
$sql = "INSERT INTO library_books (school_id, isbn, title, author, publisher, 
        publication_year, category, genre, location, total_copies, available_copies, 
        description, book_code)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)";

$stmt->execute([..., $this->generateCode()]);
```
- **Code Field:** `book_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

---

### **Payroll Module**
**File:** [PayrollController.php](PayrollController.php)

#### INSERT: Payroll Record (Line 188)
```php
$sql = "INSERT INTO payroll_records 
        (school_id, employee_id, employee_type, gross_pay, deductions, net_pay, 
         payroll_code, pay_date, status, created_at)
        VALUES (?, ?, 'staff', ?, ?, ?, ?, ?, 'pending', NOW())";

$payrollCode = $this->generateCode();
```
- **Code Field:** `payroll_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

---

### **Room Module**
**File:** [RoomController.php](RoomController.php)

#### INSERT: Create Room (Line 62)
```php
$roomCode = $this->generateCode();

$stmt->execute([
    $payload['school_id'],
    $data['name'],
    $data['room_type'] ?? 'classroom',
    $data['building'] ?? null,
    $data['floor'] ?? null,
    $data['capacity'] ?? 30,
    $roomCode
]);
```
- **Code Field:** `room_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

---

### **Parent Module**
**File:** [ParentController.php](ParentController.php)

#### INSERT 1: Create Parent (Line ~140)
```php
$stmt->execute([
    ...,
    $this->generateCode()  // parent_code
]);
```
- **Code Field:** `parent_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

#### INSERT 2: Link Student to Parent (Line 320)
```php
$stmt = $this->db->prepare("
    INSERT INTO student_parents (student_id, parent_id, relation, is_primary, 
        is_emergency_contact, can_pickup, financial_responsible, student_parent_code, 
        relationship_code)
    VALUES (?, ?, ?, ?, ?, ?, ?, (SELECT generate_identifier()), 
            (SELECT generate_identifier()))
");
```
- **Code Fields:** `student_parent_code`, `relationship_code`
- **Generation:** Database `generate_identifier()` function ❌
- **Status:** ❌ INCONSISTENT - Uses database function instead of PHP

---

### **Setup Module (Seeding)**
**File:** [SetupController.php](SetupController.php)

#### INSERT 1: Seed Users (Line 93)
```php
$insertStmt = $this->db->prepare(
    "INSERT INTO users (email, first_name, last_name, password, user_code, 
                        status, school_id) 
     VALUES (?, ?, ?, ?, ?, 'active', 1)"
);
$insertStmt->execute([$user[0], $user[1], $user[2], $password, $this->generateCode()]);
```
- **Code Field:** `user_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

#### INSERT 2: Seed Classes (Line 133)
```php
$insertStmt = $this->db->prepare(
    "INSERT INTO classes (name, grade, section, capacity, class_code, school_id) 
     VALUES (?, ?, ?, ?, ?, 1)"
);
$insertStmt->execute([$class[0], $class[1], $class[2], $class[3], $this->generateCode()]);
```
- **Code Field:** `class_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

#### INSERT 3: Seed Subjects (Line 160)
```php
$insertStmt = $this->db->prepare(
    "INSERT INTO subjects (name, code, description, subject_code, school_id) 
     VALUES (?, ?, ?, ?, 1)"
);
$insertStmt->execute([$subject[0], $subject[1], $subject[2], $this->generateCode()]);
```
- **Code Field:** `subject_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

#### INSERT 4: Seed Students (Line 196)
```php
$studentStmt = $this->db->prepare(
    "INSERT INTO students (user_id, admission_number, student_code, 
                           enrollment_date, school_id) 
     VALUES (?, ?, ?, CURDATE(), 1)"
);
$studentStmt->execute([$userId, $student[3], $this->generateCode()]);
```
- **Code Field:** `student_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

#### INSERT 5: Seed Teachers (Line 241)
```php
$teacherStmt = $this->db->prepare(
    "INSERT INTO teachers (user_id, employee_id, teacher_code, hire_date, school_id) 
     VALUES (?, ?, ?, CURDATE(), 1)"
);
$teacherStmt->execute([$userId, $teacher[3], $this->generateCode()]);
```
- **Code Field:** `teacher_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

---

### **Invoice Module**
**File:** [InvoiceController.php](InvoiceController.php)

#### INSERT: Invoice Items (Line 210)
```php
$sql = "INSERT INTO invoice_items (invoice_id, description, quantity, 
        unit_price, amount, item_code)";
// item_code handling not clearly visible in excerpt
```
- **Code Field:** `item_code`
- **Status:** ⚠️ NEEDS VERIFICATION

---

### **Class Module**
**File:** [ClassController.php](ClassController.php)

#### INSERT: Create Class (Line ~130)
```php
// Store method creates class with class_code
```
- **Code Field:** `class_code`
- **Generation:** PHP `generateCode()` at line 403 ✅
- **Status:** ✅ CORRECT

---

### **Subject Module**
**File:** [SubjectController.php](SubjectController.php)

#### INSERT: Create Subject (Line ~90)
```php
$sql = "INSERT INTO subjects (school_id, name, code, subject_code, 
        description, credits, is_elective, status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)";

$stmt->execute([
    $payload['school_id'],
    $data['name'],
    $data['code'] ?? null,
    $this->generateCode(),
    ...
]);
```
- **Code Field:** `subject_code`
- **Generation:** PHP `generateCode()` ✅
- **Status:** ✅ CORRECT

---

## SUMMARY TABLE: ALL CONTROLLERS WITH INSERT STATEMENTS

| Controller | INSERT Location | Code Field(s) | Generation Method | Status | Notes |
|-----------|-----------------|----------------|-------------------|--------|-------|
| AdmissionController | L85 | `admission_code` | generateCode() | ✅ | Proper |
| AdmissionController | L221 | `student_id` | Custom format | ⚠️ | Not 13-char format |
| AdmissionController | L314 | `log_code` | str_shuffle() | ⚠️ | Inconsistent |
| AssignmentController | L141 | `assignment_code` | generateCode() | ✅ | Proper |
| ChatController | L105-164 | None | N/A | ✅ | No *_code fields |
| ClassController | ~130 | `class_code` | generateCode() | ✅ | Proper |
| CommunicationController | L48 | `template_code` | generateCode() | ✅ | Proper |
| CommunicationController | L148 | `bulk_code` | generateCode() | ✅ | Proper |
| CommunicationController | L396 | `sms_code` | generateCode() | ✅ | Proper |
| ContactController | L59-276 | None | N/A | ✅ | No *_code fields |
| DisciplineController | L93 | `discipline_code` | generateCode() | ✅ | Proper |
| DisciplineController | L219 | `log_code` | str_shuffle() | ⚠️ | Inconsistent |
| EventController | L67 | `event_code` | generateCode() | ✅ | Proper |
| EventController | L231 | `log_code` | str_shuffle() | ⚠️ | Inconsistent |
| ExportController | L970 | `log_code` | str_shuffle() | ⚠️ | Inconsistent |
| InvoiceController | L210 | `item_code` | Unknown | ⚠️ | Needs verification |
| LibraryController | L68 | `book_code` | generateCode() | ✅ | Proper |
| ParentController | L140 | `parent_code` | generateCode() | ✅ | Proper |
| ParentController | L320 | `student_parent_code`, `relationship_code` | generate_identifier() | ❌ | Database function |
| PaymentController | L341 | `log_code` | str_shuffle() | ⚠️ | Inconsistent |
| PayrollController | L188 | `payroll_code` | generateCode() | ✅ | Proper |
| RoomController | L62 | `room_code` | generateCode() | ✅ | Proper |
| SetupController | L93 | `user_code` | generateCode() | ✅ | Proper |
| SetupController | L133 | `class_code` | generateCode() | ✅ | Proper |
| SetupController | L160 | `subject_code` | generateCode() | ✅ | Proper |
| SetupController | L196 | `student_code` | generateCode() | ✅ | Proper |
| SetupController | L241 | `teacher_code` | generateCode() | ✅ | Proper |
| SubjectController | ~90 | `subject_code` | generateCode() | ✅ | Proper |
| StudentController | (No INSERT) | N/A | N/A | - | Uses existing records |
| TeacherController | (No INSERT) | N/A | N/A | - | Uses existing records |
| StaffController | (No INSERT) | N/A | N/A | - | Uses existing records |

---

## ISSUES IDENTIFIED

### **Issue #1: Inconsistent Audit Log Code Generation**
**Severity:** 🟡 MEDIUM  
**Location:** 10+ controllers

**Problem:**
- Audit logs use `str_shuffle()` instead of the standard `generateCode()`
- `str_shuffle()` is less uniform in character distribution
- Creates two different code generation patterns in same codebase

**Affected Controllers:**
- AdmissionController.php (L313)
- DisciplineController.php (L217)
- EventController.php (L231)
- ExportController.php (L970)
- InvoiceController.php (L490)
- ParentController.php (L384)
- PaymentController.php (L341)
- HealthController.php (L174)
- RoomController.php (~165)
- RegistrationController.php (L243)

**Recommendation:** Refactor all audit log entries to use consistent `generateCode()` method

---

### **Issue #2: Database-Based Code Generation in ParentController**
**Severity:** 🟡 MEDIUM  
**Location:** [ParentController.php](ParentController.php#L320)

**Problem:**
- Uses SQL `generate_identifier()` function instead of PHP method
- Inconsistent with all other controllers
- Creates different generation mechanism than established standard

**Code:**
```php
INSERT INTO student_parents (...) 
VALUES (..., (SELECT generate_identifier()), (SELECT generate_identifier()))
```

**Recommendation:** Replace with PHP `generateCode()` call

---

### **Issue #3: Non-Standard Code Format for student_id**
**Severity:** 🔴 HIGH  
**Location:** [AdmissionController.php](AdmissionController.php#L218-L219)

**Problem:**
- Uses format `STU[YEAR][5-digit]` instead of 13-character mixed-case
- Not aligned with database specification
- May cause issues with API consistency

**Code:**
```php
$studentId = 'STU' . date('Y') . str_pad(rand(1, 99999), 5, '0', STR_PAD_LEFT);
```

**Recommendation:** Use proper `student_code` field with `generateCode()`

---

### **Issue #4: Missing _code Generation in Some INSERT Statements**
**Severity:** 🟡 MEDIUM  
**Location:** Various controllers

**Problem:**
- Some INSERT statements don't explicitly handle *_code fields
- Relies on database defaults which may not be consistently applied
- Creates inconsistency in code generation approach

**Recommendation:** Audit each INSERT to ensure explicit code field handling

---

## CODE GENERATION CORRECTNESS CHECK

### Database Function (migration_add_identifier_columns.sql)
```sql
CREATE FUNCTION generate_identifier() RETURNS VARCHAR(13) DETERMINISTIC
BEGIN
    DECLARE identifier VARCHAR(13);
    DECLARE chars VARCHAR(62) DEFAULT 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    DECLARE i INT DEFAULT 0;
    
    SET identifier = '';
    WHILE i < 13 DO
        SET identifier = CONCAT(identifier, SUBSTRING(chars, FLOOR(1 + RAND() * 62), 1));
        SET i = i + 1;
    END WHILE;
    
    RETURN identifier;
END
```

**Character Set:** 62 chars (a-z, A-Z, 0-9) ✅  
**Length:** 13 characters ✅  
**Randomness:** Using RAND() ✅

### PHP Implementation (generateCode())
```php
private function generateCode() {
    $chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    $code = '';
    for ($i = 0; $i < 13; $i++) {
        $code .= $chars[rand(0, strlen($chars) - 1)];
    }
    return $code;
}
```

**Character Set:** 62 chars (a-z, A-Z, 0-9) ✅  
**Length:** 13 characters ✅  
**Randomness:** Using rand() ✅

**Match Status:** ✅ Both implementations are compatible

### Audit Log Implementation (str_shuffle())
```php
$logCode = substr(str_shuffle('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'), 0, 13);
```

**Character Set:** 62 chars (uppercase first, then lowercase, then digits) ✅  
**Length:** 13 characters ✅  
**Randomness:** Using str_shuffle() ⚠️ Different distribution

**Match Status:** ⚠️ Works but different distribution pattern

---

## RECOMMENDATIONS

### Priority 1: CRITICAL
1. **Update AdmissionController student creation** (Line 218-219)
   - Replace custom `student_id` format with proper `student_code`
   - Use `$this->generateCode()` method

2. **Standardize ParentController database code generation** (Line 320)
   - Replace SQL `generate_identifier()` calls with PHP method
   - Change from SQL to PHP: `$this->generateCode()`

### Priority 2: HIGH
3. **Consolidate audit log code generation** (10+ locations)
   - Create shared `logAudit()` method in base controller or trait
   - Use consistent `generateCode()` method
   - Add to: AdmissionController, DisciplineController, EventController, etc.

4. **Verify invoice item code handling** (InvoiceController Line 210)
   - Ensure `item_code` is properly generated
   - May need explicit `generateCode()` call

### Priority 3: MEDIUM
5. **Create base Controller class with shared methods**
   - Move `generateCode()` to parent class
   - Move `logAudit()` to parent class
   - Ensures consistency across all controllers

6. **Add integration tests**
   - Test that all generated codes are 13 characters
   - Test character set compliance
   - Test uniqueness across bulk inserts

---

## MIGRATION VERIFICATION CHECKLIST

Database has proper trigger/default support:
- ✅ `generate_identifier()` function defined in migration
- ✅ All *_code columns have proper data types (VARCHAR(13))
- ✅ All *_code columns have UNIQUE constraints
- ✅ Indexes created on all *_code columns

---

## CONCLUSION

**Overall Assessment:** 🟡 **MOSTLY COMPLIANT WITH ISSUES**

**Strengths:**
- ✅ Standardized PHP implementation across most controllers
- ✅ Proper 13-character mixed-case format
- ✅ Consistent character set (a-z, A-Z, 0-9)
- ✅ Database structure supports codes

**Weaknesses:**
- ❌ Inconsistent code generation in ParentController
- ⚠️ Inconsistent audit log implementation
- ⚠️ Non-standard format in AdmissionController
- ⚠️ Mixed SQL/PHP generation approaches

**Action Required:** Implement Priority 1 & 2 recommendations to achieve full compliance.

---

## APPENDIX: Code Generation Distribution Analysis

Both implementations use random character selection, but with different approaches:

| Aspect | Database Function | PHP generateCode() | Audit Log str_shuffle() |
|--------|-------------------|-------------------|------------------------|
| Algorithm | RAND() loop | rand() loop | str_shuffle() trim |
| Character Distribution | Uniform random | Uniform random | Shuffled (biased) |
| Performance | Database call | In-memory PHP | In-memory PHP |
| Consistency | Dependent on MySQL | PHP only | PHP only |
| Recommended for | SQL defaults | Standard use | Not recommended |

**Character Set Distribution:**
All three methods use the same 62-character set:
- Lowercase: a-z (26 chars)
- Uppercase: A-Z (26 chars)
- Digits: 0-9 (10 chars)

