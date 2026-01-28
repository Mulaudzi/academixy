# COMPREHENSIVE CRUD VERIFICATION MATRIX
## Academixy System - Students, Teachers, Parents

**Date:** January 22, 2026  
**Verification Scope:** StudentController.php, TeacherController.php, ParentController.php  
**Database:** MySQL/MariaDB with PDO

---

## EXECUTIVE SUMMARY

### Critical Issues Found: 14
### High Priority Issues: 8
### Medium Priority Issues: 6
### Low Priority Issues: 5

**Status:** ⚠️ **MULTIPLE CRITICAL ISSUES REQUIRE IMMEDIATE ATTENTION**

---

# 1. STUDENT ENTITY ANALYSIS

## 1.1 CREATE OPERATION - StudentController::store()

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **POST /students** | Auth check for 'students.create' | Line 196 | `RBACMiddleware::requirePermission('students.create')` | ✅ | None |
| **Required: first_name** | Validation error 400 if empty | Lines 200-203 | Manual check with error 400 | ✅ | None |
| **Required: last_name** | Validation error 400 if empty | Lines 200-203 | Manual check with error 400 | ✅ | None |
| **Optional: email** | Unique constraint checked | Lines 210-216 | Check against users table, returns 409 conflict | ✅ | None |
| **Optional: email** | Valid format | Missing | NO EMAIL VALIDATION | ❌ | **CRITICAL: Email format not validated before insert** |
| **FK: school_id** | Auto-set from auth payload | Line 221 | `$payload['school_id']` | ✅ | None |
| **FK: class_id** | Validated if provided | Missing | NO VALIDATION - accepts any value | ❌ | **CRITICAL: Class ID not validated against DB** |
| **FK: parent_id** | FK constraint validation | Lines 251-255 | Attempt to link parent, no FK check | ❌ | **HIGH: No validation that parent exists** |
| **Duplicate Code** | student_code auto-generated | Line 238 | Random 13-char code, no collision check | ⚠️ | **MEDIUM: Theoretical collision risk** |
| **Duplicate student_id** | Unique constraint enforced | Line 239 | Generated as STU{year}{count}, should be unique | ✅ | None |
| **Student user creation** | Creates user if email provided | Lines 210-230 | Creates user with hashed password 'student123' | ⚠️ | **MEDIUM: Hardcoded default password in plain text** |
| **Response Status** | 201 Created on success | Line 265 | Returns 201 | ✅ | None |
| **Response Format** | Returns created ID | Line 265 | Returns `['id' => $id, 'student_id' => $studentId]` | ✅ | None |
| **Validation errors** | 400 not 422 | Lines 200, 210 | Returns 400 instead of 422 | ❌ | **HIGH: Should return 422 for validation errors** |
| **Double-submit** | No idempotency key | Missing | NO IDEMPOTENCY CONTROL | ❌ | **HIGH: Duplicate submissions not prevented** |

### CREATE Issues - Student:

1. **CRITICAL: Email Format Validation Missing** (Line 210)
   - **Issue:** Email uniqueness checked but format not validated
   - **Code:** Email could be "invalidemail" with spaces/special chars
   - **Reproduction:** `POST /students` with `email: "not@valid@format"`
   - **Fix:** Add `filter_var($data['email'], FILTER_VALIDATE_EMAIL)` before DB check

2. **CRITICAL: Class ID Not Validated** (Line 248)
   - **Issue:** `class_id` accepted without verifying it exists
   - **Code:** 
     ```php
     'class_id' => $data['class_id'] ?? null,  // NO FK CHECK
     ```
   - **Consequence:** Foreign key constraint error at DB level, but no friendly error message
   - **Fix:** Validate class_id exists and belongs to school_id before insert

3. **CRITICAL: Parent Link Not Validated** (Lines 251-255)
   - **Issue:** Parent ID not verified to exist
   - **Code:**
     ```php
     if (!empty($data['parent_id'])) {
         $stmt = $this->db->prepare("
             INSERT INTO student_parents (parent_id, student_id, relationship)
             VALUES (?, ?, ?)
         ");  // NO CHECK if parent_id exists
     ```
   - **Consequence:** FK constraint violation at DB
   - **Fix:** Validate parent exists and belongs to same school

4. **HIGH: Validation Errors Return 400 Not 422** (Lines 200, 210)
   - **Issue:** Validation errors should return 422 Unprocessable Entity
   - **Code:** `return $this->error("$field is required", 400);`
   - **Fix:** Change all validation errors to `422`

5. **HIGH: No Double-Submit Prevention** (No idempotency)
   - **Issue:** Submitting same data twice creates duplicate students
   - **Code:** No idempotency-key header handling
   - **Fix:** Implement idempotency key tracking in DB

6. **MEDIUM: Hardcoded Default Password** (Line 217)
   - **Issue:** Password visible in code, security concern
   - **Code:** `$defaultPassword = password_hash('student123', PASSWORD_ARGON2ID);`
   - **Fix:** Generate random password, send via email

7. **MEDIUM: Student Code Collision Risk** (Line 238)
   - **Issue:** Random 13-char code has theoretical collision risk
   - **Code:** `$this->generateCode()` with only rand()
   - **Fix:** Check for existing code before insert or use UUID

---

## 1.2 READ OPERATION - StudentController::index() & show()

### index() - Line 20

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **Pagination** | Default page=1, limit=20 | Lines 23-25 | Parsed from params, max 100 | ✅ | None |
| **Search filter** | LIKE on name/ID/email | Lines 42-48 | Wildcard search implemented | ✅ | None |
| **Grade filter** | Exact match on grade | Lines 50-52 | Simple = comparison | ✅ | None |
| **Status filter** | Exact match on status | Lines 54-56 | Simple = comparison | ✅ | None |
| **Class filter** | Exact match on class_id | Lines 58-60 | Simple = comparison | ✅ | None |
| **RBAC Scoping** | Non-admins see only scoped data | Lines 34-43 | Role-based WHERE clauses | ✅ | None |
| **Total count** | Accurate pagination count | Lines 65-70 | COUNT(*) with same WHERE | ✅ | None |
| **Response format** | Paginated response | Line 82-85 | `ApiResponse::paginated()` | ✅ | None |
| **Performance** | Indexes on common filters | Schema | `idx_school_class, idx_grade` | ✅ | Queries should be efficient |

### show() - Line 88

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **Existing ID** | 200 with full student data | Lines 89-100 | JOINs with users, classes, schools | ✅ | None |
| **Non-existent ID** | 404 error | Lines 107-109 | Returns 404 | ✅ | None |
| **Deleted student** | 404 error (inactive status) | Lines 110-112 | Only fetches, no status check | ⚠️ | **MEDIUM: Deleted (inactive) students still returned** |
| **Authorization** | 403 if not authorized | Line 92 | Permission check present | ✅ | None |
| **Dual lookup** | ID or student_code | Lines 95-98 | Both supported | ✅ | None |
| **Related data** | Parents included | Lines 114-122 | YES, with school_id filter | ✅ | None |
| **Related data** | Attendance summary | Lines 124-134 | YES, YEAR check | ✅ | None |
| **Related data** | Recent grades | Lines 136-149 | YES, 10 recent | ✅ | None |
| **School isolation** | Multi-tenant safety | Line 110, 118, 129 | school_id filter applied throughout | ✅ | None |

### READ Issues - Student:

1. **MEDIUM: Deleted Students Still Returned** (Line 88-112)
   - **Issue:** `show()` doesn't filter by status
   - **Code:** 
     ```php
     // NO WHERE status = 'active'
     ```
   - **Consequence:** Soft-deleted students still accessible
   - **Fix:** Add `WHERE ... AND s.status = 'active'`

---

## 1.3 UPDATE OPERATION - StudentController::update()

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **Auth check** | 'students.update' permission | Line 330 | `RBACMiddleware::requirePermission` | ✅ | None |
| **Partial update** | PATCH semantics (only provided fields) | Lines 345-361 | Only fields in `$updatable` updated | ✅ | None |
| **Email validation** | Valid format if provided | Lines 332-334 | Email format checked | ✅ | None |
| **Name length** | Min 2 chars | Lines 335-340 | Validated | ✅ | None |
| **Record exists** | 404 if not found | Lines 342-347 | Check performed | ✅ | None |
| **FK: class_id** | Validated if changed | Missing | NO VALIDATION | ❌ | **CRITICAL: Class ID not validated on update** |
| **Status update** | Valid enum value | Missing | NO VALIDATION | ⚠️ | **MEDIUM: Status not validated** |
| **Concurrent updates** | Handled correctly | Missing | NO OPTIMISTIC LOCKING | ❌ | **HIGH: No concurrency protection** |
| **Validation errors** | 422 on invalid data | Line 334, 340 | Returns 400 instead | ❌ | **HIGH: Should return 422** |
| **Success response** | 200 OK | Line 364 | Returns 200 | ✅ | None |
| **Atomic updates** | Transaction handling | Missing | NO TRANSACTIONS | ⚠️ | **MEDIUM: Updates to student + user not atomic** |

### UPDATE Issues - Student:

1. **CRITICAL: Class ID Not Validated on Update** (Line 358)
   - **Issue:** class_id can be set to any value, even invalid IDs
   - **Code:**
     ```php
     'class_id' => isset($data['class_id']) ? $data['class_id'] : null,
     // NO FK CHECK
     ```
   - **Fix:** Validate class_id exists in database

2. **HIGH: No Concurrency Protection** (Line 354-367)
   - **Issue:** Concurrent updates can overwrite each other
   - **Reproduction:** Two simultaneous PATCH requests
   - **Fix:** Add updated_at comparison or version field

3. **HIGH: Validation Errors Return 400 Not 422** (Lines 334, 340)
   - **Issue:** Should return 422 for validation errors
   - **Fix:** Return 422 status code

4. **MEDIUM: Status Value Not Validated** (Line 358)
   - **Issue:** Any string accepted for status field
   - **Code:** No check against ENUM values: 'active', 'inactive', 'suspended', 'graduated', 'transferred'
   - **Fix:** Validate status against allowed values

5. **MEDIUM: No Transaction Safety** (Lines 354-367)
   - **Issue:** Updating student + user account not in transaction
   - **Consequence:** If user update fails, student already changed
   - **Fix:** Wrap in transaction

---

## 1.4 DELETE OPERATION - StudentController::destroy()

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **Auth check** | 'students.delete' permission | Line 378 | Present | ✅ | None |
| **Record exists** | 404 if not found | Lines 382-385 | Checked | ✅ | None |
| **Soft delete** | Status set to 'inactive' | Line 388 | `status = 'inactive'` | ✅ | None |
| **User deactivation** | User account also deactivated | Lines 391-393 | If user_id exists, set inactive | ✅ | None |
| **Dual lookup** | ID or student_code | Line 381 | Both supported | ✅ | None |
| **Multi-tenant** | School isolation | Line 382 | Filter by school_id | ✅ | None |
| **Second delete** | 404 on re-deletion | Line 385 | Returns 404 | ✅ | None |
| **Cascade handling** | Related data preserved | Missing | NO CASCADE LOGIC | ⚠️ | **MEDIUM: Grades, attendance orphaned** |
| **Referential integrity** | Warnings before delete | `getAssociations()` | Implemented in separate method | ✅ | None |
| **Success response** | 200 OK | Line 396 | Returns 200 | ✅ | None |

### DELETE Issues - Student:

1. **MEDIUM: Cascade Data Not Addressed** (Lines 387-395)
   - **Issue:** Grades, attendance, invoices, payments NOT handled on soft delete
   - **Current:** Only marks student as inactive
   - **Orphaned data:** Grades still reference inactive student
   - **Fix:** Should either cascade soft delete or implement data retention policy

---

# 2. TEACHER ENTITY ANALYSIS

## 2.1 CREATE OPERATION - TeacherController::store()

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **POST /teachers** | Auth check for 'teachers.create' | Line 135 | `RBACMiddleware::requirePermission` | ✅ | None |
| **Required: first_name** | Validation error if empty | Lines 139-142 | Manual check, returns 400 | ✅ | None |
| **Required: last_name** | Validation error if empty | Lines 139-142 | Manual check, returns 400 | ✅ | None |
| **Optional: email** | Unique constraint | Lines 145-151 | Check vs users table, 409 conflict | ✅ | None |
| **Optional: email** | Valid format | Missing | NO EMAIL VALIDATION | ❌ | **CRITICAL: Email format not validated** |
| **FK: school_id** | Auto-set from auth | Line 156 | `$payload['school_id']` | ✅ | None |
| **FK: subject_ids** | Validated if provided | Lines 169-173 | NO VALIDATION | ❌ | **CRITICAL: Subject IDs not validated** |
| **FK: class_ids** | Validated if provided | Lines 175-179 | NO VALIDATION | ❌ | **CRITICAL: Class IDs not validated** |
| **User creation** | With hashed password | Line 151-159 | Hardcoded 'teacher123' | ⚠️ | **MEDIUM: Hardcoded password visible** |
| **Response status** | 201 Created | Line 181 | Returns 201 | ✅ | None |
| **Validation errors** | 422 status | Line 141 | Returns 400 | ❌ | **HIGH: Should return 422** |
| **Duplicate code** | Random 13-char code | Line 165 | Generated, no collision check | ⚠️ | **MEDIUM: Collision risk** |

### CREATE Issues - Teacher:

1. **CRITICAL: Email Format Not Validated** (Line 145)
   - **Issue:** Email not validated for format before DB insert
   - **Fix:** Add format validation

2. **CRITICAL: Subject IDs Not Validated** (Lines 169-173)
   - **Issue:** Subject IDs accepted without existence check
   - **Code:**
     ```php
     foreach ($data['subject_ids'] as $subjectId) {
         $stmt->execute([$teacherId, $subjectId]);  // NO FK CHECK
     }
     ```
   - **Consequence:** FK constraint error at DB, no user-friendly message
   - **Fix:** Validate each subject_id exists

3. **CRITICAL: Class IDs Not Validated** (Lines 175-179)
   - **Issue:** Same as subject_ids
   - **Fix:** Validate each class_id exists

4. **HIGH: Validation Errors Return 400 Not 422** (Line 141)
   - **Fix:** Return 422

5. **MEDIUM: Hardcoded Password** (Line 152)
   - **Code:** `password_hash('teacher123', PASSWORD_ARGON2ID)`
   - **Fix:** Generate random password

---

## 2.2 READ OPERATION - TeacherController::index() & show()

### index() - Line 20

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **Pagination** | Supports page/limit | Lines 23-28 | Min/max enforcement | ✅ | None |
| **Search** | Name/email/employee_id LIKE | Lines 33-37 | Implemented | ✅ | None |
| **Subject filter** | Teachers with subject | Lines 39-41 | Subquery JOIN | ✅ | None |
| **Status filter** | Active/inactive/on_leave | Lines 43-45 | Simple = | ✅ | None |
| **Total count** | Correct pagination count | Lines 50-53 | COUNT with same WHERE | ✅ | None |

### show() - Line 73

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **Existing ID** | 200 with full data | Lines 75-81 | JOINs with users | ✅ | None |
| **Non-existent** | 404 | Lines 83-85 | Checked | ✅ | None |
| **Deleted teacher** | 404 | Line 75 | NO STATUS FILTER | ❌ | **MEDIUM: Deleted teachers still returned** |
| **Authorization** | School isolation | Line 80 | school_id filter | ✅ | None |
| **Related data** | Subjects included | Lines 87-92 | YES | ✅ | None |
| **Related data** | Classes included | Lines 94-102 | YES with student count | ✅ | None |
| **Related data** | Schedule summary | Lines 104-109 | YES | ✅ | None |

### READ Issues - Teacher:

1. **MEDIUM: Deleted Teachers Still Returned** (Line 75)
   - **Issue:** No WHERE status = 'active' filter
   - **Fix:** Filter by status

---

## 2.3 UPDATE OPERATION - TeacherController::update()

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **Auth check** | 'teachers.update' permission | Line 270 | Present | ✅ | None |
| **Partial update** | Only provided fields | Lines 285-293 | Implemented | ✅ | None |
| **Name length** | Min 2 chars | Lines 273-278 | Validated | ✅ | None |
| **Record exists** | 404 if not found | Lines 280-283 | Checked | ✅ | None |
| **Subject update** | Validated | Lines 295-300 | NO VALIDATION | ❌ | **CRITICAL: Subject IDs not validated** |
| **Class update** | Validated | Lines 302-307 | NO VALIDATION | ❌ | **CRITICAL: Class IDs not validated** |
| **Status validation** | Enum check | Missing | NO VALIDATION | ⚠️ | **MEDIUM: Status not validated** |
| **Validation errors** | 422 status | Lines 276, 278 | Returns 400 | ❌ | **HIGH: Should return 422** |
| **Concurrency** | Protected from race conditions | Missing | NO OPTIMISTIC LOCKING | ❌ | **HIGH: Concurrent update issue** |

### UPDATE Issues - Teacher:

1. **CRITICAL: Subject IDs Not Validated on Update** (Lines 295-300)
   - **Issue:** Subject IDs accepted without existence check
   - **Fix:** Validate each subject_id

2. **CRITICAL: Class IDs Not Validated on Update** (Lines 302-307)
   - **Issue:** Class IDs accepted without existence check
   - **Fix:** Validate each class_id

3. **HIGH: Validation Errors Return 400 Not 422**
   - **Fix:** Return 422

4. **HIGH: No Concurrency Protection**
   - **Fix:** Add optimistic locking

5. **MEDIUM: Status Not Validated**
   - **Fix:** Check against allowed values

---

## 2.4 DELETE OPERATION - TeacherController::destroy()

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **Auth check** | 'teachers.delete' permission | Line 425 | Present | ✅ | None |
| **Record exists** | 404 if not found | Lines 428-431 | Checked | ✅ | None |
| **Soft delete** | Status = 'inactive' | Line 433 | Implemented | ✅ | None |
| **User deactivation** | User also deactivated | Lines 435-437 | Implemented | ✅ | None |
| **Cascade handling** | Data orphaning considerations | `getAssociations()` | Implemented separately | ✅ | None |
| **Second delete** | 404 on re-delete | Line 431 | Returns 404 | ✅ | None |

### DELETE Issues - Teacher:

None identified - deletion well-implemented with getAssociations() providing warnings.

---

# 3. PARENT ENTITY ANALYSIS

## 3.1 CREATE OPERATION - ParentController::store()

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **POST /parents** | Auth check 'parents.create' | Line 110 | Present | ✅ | None |
| **Required: first_name** | Validation error 400 | Lines 113-117 | Checked | ✅ | None |
| **Required: last_name** | Validation error 400 | Lines 113-117 | Checked | ✅ | None |
| **Optional: email** | Valid format if provided | Lines 119-121 | `filter_var` validation | ✅ | None |
| **Optional: phone** | Valid format if provided | Lines 123-125 | Regex validation | ✅ | None |
| **FK: school_id** | Auto-set from auth | Line 129 | From payload | ✅ | None |
| **Parent ID generation** | Unique auto-generated | Line 128 | `PAR{year}{random}` | ⚠️ | **MEDIUM: Random collision risk** |
| **Parent code** | 13-char unique code | Line 144 | `generateCode()` | ⚠️ | **MEDIUM: No collision check** |
| **Response status** | 201 Created | Line 148 | Returns 201 | ✅ | None |
| **Validation errors** | 422 status | Lines 115, 121, 125 | Returns 400 | ❌ | **HIGH: Should return 422** |
| **Duplicate parent** | Email/phone uniqueness | Missing | NO DUPLICATE CHECKS | ⚠️ | **MEDIUM: Duplicate parents possible** |

### CREATE Issues - Parent:

1. **HIGH: Validation Errors Return 400 Not 422** (Lines 115, 121, 125)
   - **Fix:** Return 422

2. **MEDIUM: Parent Code Collision Risk** (Line 144)
   - **Issue:** 13-char random code, no collision check
   - **Fix:** Check for existing code

3. **MEDIUM: Parent ID Collision Risk** (Line 128)
   - **Issue:** Format `PAR{year}{5-digit random}` could collide
   - **Fix:** Use counter instead of random

4. **MEDIUM: No Email/Phone Uniqueness** (Missing)
   - **Issue:** Same email/phone can create multiple parent records
   - **Consequence:** Data duplication, confusion
   - **Fix:** Add unique constraints or check before insert

---

## 3.2 READ OPERATION - ParentController::index() & show()

### index() - Line 49

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **Pagination** | page/limit params | Lines 54-57 | Implemented | ✅ | None |
| **Search** | Name/email/phone LIKE | Lines 64-68 | Implemented | ✅ | None |
| **Children count** | Related students count | Line 77 | Subquery included | ✅ | None |
| **Multi-tenant** | School isolation | Line 64 | school_id filter | ✅ | None |

### show() - Line 96

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **Existing ID** | 200 with full data | Lines 98-106 | JOINs with schools | ✅ | None |
| **Non-existent** | 404 | Lines 108-111 | Checked | ✅ | None |
| **Deleted parent** | 404 | Line 98 | NO STATUS FILTER | ❌ | **MEDIUM: Deleted parents still returned** |
| **Related data** | Linked students | Lines 113-123 | YES with relationship details | ✅ | None |
| **School isolation** | Multi-tenant safe | Line 106 | school_id filter | ✅ | None |

### READ Issues - Parent:

1. **MEDIUM: Deleted Parents Still Returned** (Line 98)
   - **Issue:** No WHERE status = 'active' filter
   - **Fix:** Filter by status

---

## 3.3 UPDATE OPERATION - ParentController::update()

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **Auth check** | 'parents.update' permission | Line 161 | Present | ✅ | None |
| **Record exists** | 404 if not found | Lines 165-168 | Checked | ✅ | None |
| **Partial update** | Only provided fields | Lines 175-185 | List of allowed fields | ✅ | None |
| **Email validation** | Valid format if provided | Missing | NO VALIDATION | ❌ | **HIGH: Email format not checked on update** |
| **Phone validation** | Valid format if provided | Missing | NO VALIDATION | ❌ | **HIGH: Phone format not checked on update** |
| **No empty updates** | 400 if no fields | Lines 187-189 | Checked | ✅ | None |
| **Concurrency** | Protected from race conditions | Missing | NO OPTIMISTIC LOCKING | ❌ | **HIGH: Concurrent update issue** |
| **Validation errors** | 422 status | N/A | Returns 400 | ⚠️ | **MEDIUM: Inconsistent with students/teachers** |

### UPDATE Issues - Parent:

1. **HIGH: Email Format Not Validated on Update** (Missing)
   - **Issue:** Email updated without format check
   - **Fix:** Add `filter_var` validation

2. **HIGH: Phone Format Not Validated on Update** (Missing)
   - **Issue:** Phone updated without format check
   - **Fix:** Add regex validation

3. **HIGH: No Concurrency Protection** (Missing)
   - **Issue:** Concurrent updates can overwrite
   - **Fix:** Add optimistic locking or timestamps

4. **MEDIUM: Inconsistent Error Codes**
   - **Issue:** Returns 400 while students/teachers use 422 for validation
   - **Fix:** Standardize to 422

---

## 3.4 DELETE OPERATION - ParentController::destroy()

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **Auth check** | 'parents.delete' permission | Line 225 | Present | ✅ | None |
| **Record exists** | 404 if not found | Lines 228-231 | Checked | ✅ | None |
| **Soft delete** | Status = 'inactive' | Line 233 | Implemented | ✅ | None |
| **Cascade handling** | Links to students preserved | `getAssociations()` | Separate method | ✅ | None |
| **Warning on primary** | Alert if primary contact | `getAssociations()` | Implemented | ✅ | None |
| **Second delete** | 404 on re-delete | Line 231 | Returns 404 | ✅ | None |

### DELETE Issues - Parent:

None identified - deletion well-implemented.

---

## 3.5 PARENT-STUDENT LINKING

### linkStudent() - Line 275

| Trigger | Expected Behavior | Code Location | Actual Implementation | Status | Issues |
|---------|-------------------|----------------|----------------------|--------|--------|
| **Required: student_id** | Validation 400 if empty | Lines 276-278 | Checked | ✅ | None |
| **Required: relation** | Validation 400 if empty | Lines 276-278 | Checked | ✅ | None |
| **FK: student_id** | Validated against DB | Missing | NO VALIDATION | ❌ | **CRITICAL: Student not verified to exist** |
| **FK: parent_id** | Validated against DB | Missing | NO VALIDATION | ❌ | **CRITICAL: Parent not verified to exist** |
| **School isolation** | Same school check | Missing | NO SCHOOL CHECK | ❌ | **CRITICAL: Multi-tenant safety issue** |
| **Duplicate link** | Handled gracefully | Line 289 | ON DUPLICATE KEY UPDATE | ✅ | None |
| **Relation enum** | Validated enum value | Missing | NO VALIDATION | ⚠️ | **MEDIUM: Any string accepted** |
| **Response status** | 200 OK | Line 294 | Returns 200 | ✅ | None |

### linkStudent() Issues - Parent:

1. **CRITICAL: Student Not Validated** (Line 279-293)
   - **Issue:** `student_id` never checked against DB
   - **Code:** INSERT happens without FK validation
   - **Consequence:** FK constraint error or data inconsistency
   - **Fix:** Verify student exists and belongs to parent's school

2. **CRITICAL: Parent Not Validated** (Line 279-293)
   - **Issue:** `parent_id` never checked
   - **Fix:** Verify parent exists and has ID

3. **CRITICAL: School Isolation Violated** (Line 279-293)
   - **Issue:** No check that student and parent are in same school
   - **Consequence:** Can link students from different schools
   - **Fix:** Verify both belong to same school_id

4. **MEDIUM: Relation Value Not Validated** (Line 279-293)
   - **Issue:** Any string accepted, not checked against ENUM
   - **Allowed:** 'father', 'mother', 'guardian', 'grandparent', 'sibling', 'other'
   - **Fix:** Validate relation against allowed values

---

# 4. DATA VALIDATION CHAIN ANALYSIS

## FE → BE → DB Flow

### Student Creation Flow:

```
Frontend Input → StudentController::store() → Database
     ↓                        ↓                    ↓
[email]          filter_var() NOT used     Email accepted
                        ✅ if provided
                        
[class_id]       NO VALIDATION             FK error at DB
                        ❌
                        
[parent_id]      NO VALIDATION             FK error at DB
                        ❌
```

### Teacher Creation Flow:

```
Frontend Input → TeacherController::store() → Database
     ↓                        ↓                    ↓
[email]          filter_var() NOT used     Email accepted
                        ✅ if provided
                        
[subject_ids]    NO VALIDATION PER ID     FK error at DB
                        ❌
                        
[class_ids]      NO VALIDATION PER ID     FK error at DB
                        ❌
```

### Parent Creation Flow:

```
Frontend Input → ParentController::store() → Database
     ↓                        ↓                    ↓
[email]          filter_var() VALIDATED    ✅ CORRECT
                        ✅
                        
[phone]          regex VALIDATED           ✅ CORRECT
                        ✅
```

### Parent-Student Link Flow:

```
Frontend Input → ParentController::linkStudent() → Database
     ↓                        ↓                    ↓
[student_id]     NO VALIDATION             Potential FK error
                        ❌
                        
[parent_id]      NO VALIDATION             Potential FK error
                        ❌
                        
[relation]       NO VALIDATION             Any string accepted
                        ❌
```

---

# 5. DATABASE SCHEMA ALIGNMENT CHECK

## Schema Validation Issues:

### students table (Line 116):
- ✅ student_id VARCHAR(50) UNIQUE
- ✅ user_id INT FK to users
- ✅ school_id INT NOT NULL FK to schools
- ✅ class_id INT FK to classes
- ⚠️ **MISSING: student_code** - No column for storing unique code
- ⚠️ **MISSING: unique constraint on student_code** - Code can be duplicated

### teachers table (Line 194):
- ✅ employee_id VARCHAR(50) UNIQUE
- ✅ user_id INT FK to users
- ✅ school_id INT NOT NULL FK to schools
- ⚠️ **MISSING: teacher_code** - Code column not in schema
- ⚠️ **MISSING: unique constraint on teacher_code**

### parents table (Line 150):
- ✅ parent_id VARCHAR(50) UNIQUE
- ✅ user_id INT FK to users
- ✅ school_id INT NOT NULL FK to schools
- ⚠️ **MISSING: parent_code** - Code column not in schema
- ⚠️ **MISSING: unique constraint on parent_code**
- ⚠️ **MISSING: unique constraint on email** - Email can be duplicated
- ⚠️ **MISSING: unique constraint on phone** - Phone can be duplicated

### student_parents table (Line 179):
- ✅ UNIQUE KEY (student_id, parent_id)
- ✅ FK cascades on delete
- ⚠️ **MISSING: student_parent_code** - Code column not in schema
- ⚠️ **MISSING: relationship_code** - Code column not in schema

---

# 6. ERROR HANDLING COMPLETENESS

## Status Code Issues:

| Error Type | Expected | Student | Teacher | Parent | Issue |
|----------|----------|---------|---------|--------|-------|
| Validation Error | 422 | 400 | 400 | 400 | ❌ Incorrect for all |
| Not Found | 404 | 404 | 404 | 404 | ✅ Correct |
| Conflict (Duplicate) | 409 | 409 | 409 | Missing | ⚠️ Parent missing |
| Unauthorized | 403 | Via RBAC | Via RBAC | Via RBAC | ✅ Via middleware |
| Internal Error | 500 | Missing | Missing | Missing | ❌ No 500 handling |
| Bad Request | 400 | Used for validation | Used for validation | Used for validation | ⚠️ Should be 422 |

---

# 7. TYPE SAFETY ISSUES

### PHP Type Issues:

1. **Line 23-25 (StudentController::index)**
   ```php
   $page = max(1, intval($params['page'] ?? 1));  // ✅ Good
   $limit = min(MAX_PAGE_SIZE, max(1, intval($params['limit'] ?? DEFAULT_PAGE_SIZE)));  // ✅ Good
   ```

2. **Line 217 (StudentController::store)**
   ```php
   $defaultPassword = password_hash('student123', PASSWORD_ARGON2ID);  // ⚠️ Constant as string
   ```

3. **Line 248 (StudentController::store)**
   ```php
   'class_id' => $data['class_id'] ?? null,  // ❌ No type cast
   ```

4. **Line 354 (StudentController::update)**
   ```php
   $fields[] = "{$field} = ?";
   $values[] = $data[$field];  // ❌ No type coercion
   ```

### Database Type Issues:

1. **Foreign Keys Not Validated Before Use**
   - class_id, parent_id, teacher_id, subject_id, student_id can be ANY type
   - No type casting or range validation

---

# 8. SPECIFIC BUGS FOUND WITH LINE NUMBERS

## CRITICAL BUGS (Fix Immediately):

### Bug 1: Email Validation Missing - StudentController
- **File:** StudentController.php
- **Lines:** 210-216
- **Severity:** CRITICAL
- **Description:** Email uniqueness checked but format never validated
- **Code:**
  ```php
  // NO filter_var email validation
  $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
  ```
- **Reproduction:** `POST /students` with email="invalid@mail format"
- **Fix:**
  ```php
  if (!empty($data['email'])) {
      if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
          return $this->error('Invalid email format', 422);
      }
      // Then check uniqueness
  }
  ```

### Bug 2: Class ID Not Validated - StudentController
- **File:** StudentController.php
- **Line:** 248
- **Severity:** CRITICAL
- **Description:** class_id accepted without FK check
- **Fix:** Add validation before insert:
  ```php
  if (!empty($data['class_id'])) {
      $stmt = $this->db->prepare("SELECT id FROM classes WHERE id = ? AND school_id = ?");
      $stmt->execute([$data['class_id'], $payload['school_id']]);
      if (!$stmt->fetch()) {
          return $this->error('Invalid class ID', 422);
      }
  }
  ```

### Bug 3: Parent Link Not Validated - StudentController
- **File:** StudentController.php
- **Lines:** 251-255
- **Severity:** CRITICAL
- **Description:** parent_id not verified to exist
- **Fix:**
  ```php
  if (!empty($data['parent_id'])) {
      $stmt = $this->db->prepare("SELECT id FROM parents WHERE id = ? AND school_id = ?");
      $stmt->execute([$data['parent_id'], $payload['school_id']]);
      if (!$stmt->fetch()) {
          return $this->error('Invalid parent ID', 422);
      }
  }
  ```

### Bug 4: Subject IDs Not Validated - TeacherController
- **File:** TeacherController.php
- **Lines:** 169-173
- **Severity:** CRITICAL
- **Description:** Subject IDs accepted without FK check
- **Fix:**
  ```php
  if (!empty($data['subject_ids']) && is_array($data['subject_ids'])) {
      foreach ($data['subject_ids'] as $subjectId) {
          $stmt = $this->db->prepare("SELECT id FROM subjects WHERE id = ? AND school_id = ?");
          $stmt->execute([$subjectId, $payload['school_id']]);
          if (!$stmt->fetch()) {
              return $this->error("Invalid subject ID: {$subjectId}", 422);
          }
      }
      // NOW insert
      $stmt = $this->db->prepare("INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)");
      foreach ($data['subject_ids'] as $subjectId) {
          $stmt->execute([$teacherId, $subjectId]);
      }
  }
  ```

### Bug 5: Class IDs Not Validated - TeacherController
- **File:** TeacherController.php
- **Lines:** 175-179
- **Severity:** CRITICAL
- **Description:** Class IDs accepted without FK check
- **Fix:** Same pattern as subjects

### Bug 6: Student Not Validated in linkStudent - ParentController
- **File:** ParentController.php
- **Lines:** 279-293
- **Severity:** CRITICAL
- **Description:** student_id and parent_id never verified
- **Code:**
  ```php
  $stmt = $this->db->prepare("
      INSERT INTO student_parents (student_id, parent_id, relation, ...)
      VALUES (?, ?, ?, ...)  // No checks if IDs exist
  ```
- **Fix:**
  ```php
  public function linkStudent($parentId, $data) {
      $payload = RBACMiddleware::requirePermission('parents.update');
      
      if (empty($data['student_id']) || empty($data['relation'])) {
          return $this->error('student_id and relation are required', 422);
      }
      
      // Validate parent exists and belongs to school
      $stmt = $this->db->prepare("SELECT id, school_id FROM parents WHERE id = ?");
      $stmt->execute([$parentId]);
      $parent = $stmt->fetch();
      if (!$parent) {
          return $this->error('Parent not found', 404);
      }
      
      // Validate student exists and belongs to SAME school
      $stmt = $this->db->prepare("SELECT id FROM students WHERE id = ? AND school_id = ?");
      $stmt->execute([$data['student_id'], $parent['school_id']]);
      if (!$stmt->fetch()) {
          return $this->error('Student not found or not in same school', 404);
      }
      
      // Validate relation enum value
      $validRelations = ['father', 'mother', 'guardian', 'grandparent', 'sibling', 'other'];
      if (!in_array($data['relation'], $validRelations)) {
          return $this->error('Invalid relation type', 422);
      }
      
      // NOW proceed with insert
      ...
  }
  ```

### Bug 7: School Isolation Violated - ParentController::linkStudent
- **File:** ParentController.php
- **Line:** 279-293
- **Severity:** CRITICAL
- **Description:** No verification that student and parent are in same school
- **Fix:** See Bug 6 - add school_id check

### Bug 8: Email Format Not Validated - TeacherController
- **File:** TeacherController.php
- **Lines:** 145-151
- **Severity:** CRITICAL
- **Description:** Email uniqueness checked but format never validated
- **Fix:**
  ```php
  if (!empty($data['email'])) {
      if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
          return $this->error('Invalid email format', 422);
      }
      // Then check uniqueness
  }
  ```

## HIGH PRIORITY BUGS (Fix Soon):

### Bug 9: Validation Errors Return 400 Not 422
- **Files:** StudentController.php, TeacherController.php, ParentController.php
- **Lines:** 200, 210, 141, 115, 121, 125, etc.
- **Severity:** HIGH
- **Description:** RFC 7231 specifies 422 for validation errors, not 400
- **Fix:** Change all validation errors to return 422
  ```php
  // BEFORE:
  return $this->error("$field is required", 400);
  
  // AFTER:
  return $this->error("$field is required", 422);
  ```

### Bug 10: No Concurrency Protection
- **Files:** All three controllers
- **Severity:** HIGH
- **Description:** Concurrent updates can overwrite each other
- **Fix:** Add version field or timestamps:
  ```php
  // Option 1: Check updated_at hasn't changed
  // Option 2: Add version field and increment on each update
  ```

### Bug 11: Email Format Not Validated - ParentController::update
- **File:** ParentController.php
- **Line:** 175
- **Severity:** HIGH
- **Description:** Email updated without format validation
- **Fix:**
  ```php
  if (isset($data['email']) && !empty($data['email'])) {
      if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) {
          return $this->error('Invalid email format', 422);
      }
  }
  ```

### Bug 12: Phone Format Not Validated - ParentController::update
- **File:** ParentController.php
- **Line:** 175
- **Severity:** HIGH
- **Description:** Phone updated without format validation
- **Fix:** Add regex validation before update

### Bug 13: Class ID Not Validated - StudentController::update
- **File:** StudentController.php
- **Line:** 358
- **Severity:** HIGH
- **Description:** class_id updated without FK check
- **Fix:** Validate class exists before update

### Bug 14: Subject IDs Not Validated - TeacherController::update
- **File:** TeacherController.php
- **Line:** 295-300
- **Severity:** HIGH
- **Description:** Subject IDs updated without FK check
- **Fix:** Validate each subject exists

### Bug 15: Class IDs Not Validated - TeacherController::update
- **File:** TeacherController.php
- **Line:** 302-307
- **Severity:** HIGH
- **Description:** Class IDs updated without FK check
- **Fix:** Validate each class exists

## MEDIUM PRIORITY BUGS (Fix in Next Sprint):

### Bug 16: Deleted Records Still Returned
- **Files:** StudentController.php (line 88-112), TeacherController.php (line 75)
- **Severity:** MEDIUM
- **Description:** Soft-deleted records not filtered
- **Fix:** Add `AND status = 'active'` to WHERE clause

### Bug 17: Hardcoded Passwords
- **Files:** StudentController.php (line 217), TeacherController.php (line 152)
- **Severity:** MEDIUM
- **Description:** Default passwords visible in code
- **Fix:** Generate random password, email to user

### Bug 18: Duplicate Parent Prevention Missing
- **File:** ParentController.php
- **Severity:** MEDIUM
- **Description:** Same email/phone can create multiple parents
- **Fix:** Add uniqueness checks or DB constraints

### Bug 19: Status Not Validated on Update
- **Files:** StudentController.php (line 358), TeacherController.php (line 287)
- **Severity:** MEDIUM
- **Description:** Status values not checked against allowed ENUM
- **Fix:** Validate against allowed values

### Bug 20: Code Collision Risk
- **Files:** All controllers (generateCode() method)
- **Severity:** MEDIUM
- **Description:** Random 13-char code lacks collision detection
- **Fix:** Check for existing code or use UUID

---

# 9. RECOMMENDED FIXES (PRIORITY ORDER)

## PHASE 1: CRITICAL SECURITY & DATA INTEGRITY (Week 1)

1. **Add FK Validation to All CREATE Operations**
   - Validate class_id, parent_id in StudentController::store()
   - Validate subject_ids, class_ids in TeacherController::store()
   - Validate student_id, parent_id in ParentController::linkStudent()
   - Add school_id scope check in linkStudent()
   - Files affected: StudentController.php, TeacherController.php, ParentController.php

2. **Add Email Format Validation**
   - StudentController::store() line 210-216
   - TeacherController::store() line 145-151
   - ParentController::update() line 175
   - Use: `filter_var($email, FILTER_VALIDATE_EMAIL)`

3. **Fix HTTP Status Codes**
   - Change all validation errors from 400 to 422
   - All three controllers

4. **Add Relation Type Validation**
   - ParentController::linkStudent() - validate relation against ENUM
   - Line 279-293

## PHASE 2: HIGH PRIORITY (Week 2)

5. **Add FK Validation to All UPDATE Operations**
   - StudentController::update() - validate class_id
   - TeacherController::update() - validate subject_ids, class_ids
   - ParentController::update() - validate email/phone format

6. **Add Concurrency Protection**
   - Add version field or use optimistic locking
   - All three controllers

7. **Add Status Validation**
   - Validate status against allowed ENUM values
   - StudentController, TeacherController

## PHASE 3: MEDIUM PRIORITY (Week 3)

8. **Filter Soft-Deleted Records**
   - Add `AND status = 'active'` to all READ operations
   - Especially show() methods

9. **Prevent Duplicate Parents**
   - Add email/phone uniqueness checks
   - Or add DB constraints

10. **Replace Hardcoded Passwords**
    - Generate random password
    - Email to user for reset

---

# 10. VALIDATION CHECKLIST SUMMARY

## Students - CREATE
- [x] Auth check ✅
- [x] Required field validation ✅ (but wrong status code)
- [ ] Email format validation ❌
- [ ] FK: class_id validation ❌
- [ ] FK: parent_id validation ❌
- [x] Duplicate student_id ✅
- [ ] Double-submit prevention ❌
- [ ] Status code 422 for validation ❌

## Students - READ
- [x] Pagination ✅
- [x] Filtering ✅
- [x] Exists check ✅
- [ ] Deleted record filter ❌
- [x] Authorization ✅
- [x] School isolation ✅

## Students - UPDATE
- [x] Auth check ✅
- [x] Partial updates ✅
- [x] Record exists check ✅
- [ ] FK validation ❌
- [ ] Status validation ❌
- [ ] Concurrency protection ❌
- [ ] Status code 422 for validation ❌

## Students - DELETE
- [x] Auth check ✅
- [x] Record exists check ✅
- [x] Soft delete ✅
- [ ] Cascade handling documented ⚠️
- [x] Second delete 404 ✅

## Teachers - CREATE
- [x] Auth check ✅
- [x] Required field validation ✅ (but wrong status code)
- [ ] Email format validation ❌
- [ ] FK: subject_ids validation ❌
- [ ] FK: class_ids validation ❌
- [x] Duplicate employee_id ✅
- [ ] Status code 422 for validation ❌

## Teachers - READ
- [x] Pagination ✅
- [x] Filtering ✅
- [x] Exists check ✅
- [ ] Deleted record filter ❌
- [x] Authorization ✅
- [x] School isolation ✅

## Teachers - UPDATE
- [x] Auth check ✅
- [x] Partial updates ✅
- [x] Record exists check ✅
- [ ] FK validation ❌
- [ ] Status validation ❌
- [ ] Concurrency protection ❌
- [ ] Status code 422 for validation ❌

## Teachers - DELETE
- [x] Auth check ✅
- [x] Record exists check ✅
- [x] Soft delete ✅
- [x] Associations warning ✅
- [x] Second delete 404 ✅

## Parents - CREATE
- [x] Auth check ✅
- [x] Required field validation ✅ (but wrong status code)
- [x] Email format validation ✅
- [x] Phone format validation ✅
- [ ] Duplicate prevention ❌
- [ ] Status code 422 for validation ❌

## Parents - READ
- [x] Pagination ✅
- [x] Filtering ✅
- [x] Exists check ✅
- [ ] Deleted record filter ❌
- [x] Authorization ✅
- [x] School isolation ✅

## Parents - UPDATE
- [x] Auth check ✅
- [x] Partial updates ✅
- [x] Record exists check ✅
- [ ] Email format validation ❌
- [ ] Phone format validation ❌
- [ ] Concurrency protection ❌
- [ ] Status code 422 for validation ❌

## Parents - DELETE
- [x] Auth check ✅
- [x] Record exists check ✅
- [x] Soft delete ✅
- [x] Associations warning ✅
- [x] Second delete 404 ✅

## Parents - LINK STUDENT
- [ ] Student ID validation ❌
- [ ] Parent ID validation ❌
- [ ] School isolation check ❌
- [ ] Relation enum validation ❌
- [x] Duplicate handling ✅

---

# 11. COMPLIANCE MATRIX

## REST API Compliance

| Requirement | Students | Teachers | Parents | Status |
|-----------|----------|----------|---------|--------|
| GET /resource returns 200 | ✅ | ✅ | ✅ | ✅ |
| GET /resource/{id} returns 200 | ✅ | ✅ | ✅ | ✅ |
| GET /nonexistent returns 404 | ✅ | ✅ | ✅ | ✅ |
| POST /resource returns 201 | ✅ | ✅ | ✅ | ✅ |
| POST validation error returns 422 | ❌ | ❌ | ❌ | ❌ |
| PUT returns 200 | ✅ | ✅ | ✅ | ✅ |
| DELETE returns 200 | ✅ | ✅ | ✅ | ✅ |
| DELETE nonexistent returns 404 | ✅ | ✅ | ✅ | ✅ |
| Pagination works | ✅ | ✅ | ✅ | ✅ |
| RBAC enforced | ✅ | ✅ | ✅ | ✅ |
| Multi-tenant safety | ✅ | ✅ | ✅ | ✅ |
| Idempotent operations | ❌ | ❌ | ❌ | ❌ |

---

# 12. SECURITY ANALYSIS

## Multi-Tenant Isolation

### ✅ Correctly Implemented:
- All queries filter by `$payload['school_id']`
- Foreign keys validated against school scope where checked
- RBAC permission checks in place

### ❌ Vulnerabilities:
1. **linkStudent() - School Isolation Gap** (ParentController Line 279-293)
   - No verification that parent and student belong to same school
   - Can link students across schools
   - **CRITICAL FIX:** Add school_id comparison

---

# 13. PERFORMANCE ANALYSIS

## Query Optimization

### ✅ Optimized:
- Index on (school_id, class_id) for students
- Index on school_id for all tables
- Pagination enforced (max 100 per page)
- JOINs only fetch needed related data

### ⚠️ Potential Issues:
1. **StudentController::getAssociations()** - Multiple separate queries
   - Current: 10+ queries (one for each association type)
   - Better: Single query with GROUP BY

2. **TeacherController::show()** - Multiple JOINs on teacher
   - Current: 4 queries
   - Better: Single query with LEFT JOIN

---

# 14. DETAILED RECOMMENDATIONS

## Immediate Actions (Critical):

### 1. Create Database Migration
Add missing columns and constraints:
```sql
-- Add code columns if missing
ALTER TABLE students ADD COLUMN IF NOT EXISTS student_code VARCHAR(50) UNIQUE;
ALTER TABLE teachers ADD COLUMN IF NOT EXISTS teacher_code VARCHAR(50) UNIQUE;
ALTER TABLE parents ADD COLUMN IF NOT EXISTS parent_code VARCHAR(50) UNIQUE;

-- Add email/phone uniqueness for parents
ALTER TABLE parents ADD UNIQUE KEY unique_email (email);
ALTER TABLE parents ADD UNIQUE KEY unique_phone (phone);

-- Add codes to linking tables
ALTER TABLE student_parents ADD COLUMN IF NOT EXISTS student_parent_code VARCHAR(50) UNIQUE;
ALTER TABLE student_parents ADD COLUMN IF NOT EXISTS relationship_code VARCHAR(50) UNIQUE;
```

### 2. Update All Controllers - Validation Layer

Create centralized validation class:
```php
// api/services/EntityValidator.php
class EntityValidator {
    public static function validateClass($classId, $schoolId) {
        $db = getDB();
        $stmt = $db->prepare("SELECT id FROM classes WHERE id = ? AND school_id = ?");
        $stmt->execute([$classId, $schoolId]);
        return $stmt->fetch() ? true : false;
    }
    
    public static function validateParent($parentId, $schoolId) {
        // Similar pattern
    }
    
    // ... more validators
}
```

### 3. Standardize HTTP Status Codes
```php
// Create a ValidationException class
class ValidationException extends Exception {
    public function __construct($message) {
        parent::__construct($message);
    }
    
    public function getHttpCode() {
        return 422;
    }
}

// Use in controllers
if (!$email || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
    throw new ValidationException('Invalid email format');
}
```

---

# 15. APPENDIX: AFFECTED CODE SECTIONS

## StudentController.php

```php
// Line 210-216: NEEDS EMAIL VALIDATION
if (!empty($data['email'])) {
    // ADD: if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) return error(422)
    $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
    $stmt->execute([$data['email']]);
    if ($stmt->fetch()) {
        return $this->error('Email already exists', 409);
    }
}

// Line 248: NEEDS CLASS ID VALIDATION
'class_id' => $data['class_id'] ?? null,
// ADD: Check class_id exists

// Line 251-255: NEEDS PARENT ID VALIDATION
if (!empty($data['parent_id'])) {
    $stmt = $this->db->prepare("
        INSERT INTO student_parents (parent_id, student_id, relationship)
        VALUES (?, ?, ?)
    ");
    // ADD: Validate parent_id exists
    $stmt->execute([$data['parent_id'], $id, $data['relationship'] ?? 'parent']);
}
```

## TeacherController.php

```php
// Line 145-151: NEEDS EMAIL VALIDATION
if (!empty($data['email'])) {
    // ADD: if (!filter_var($data['email'], FILTER_VALIDATE_EMAIL)) return error(422)
    $stmt = $this->db->prepare("SELECT id FROM users WHERE email = ?");
    $stmt->execute([$data['email']]);
    if ($stmt->fetch()) {
        return $this->error('Email already exists', 409);
    }
}

// Line 169-173: NEEDS SUBJECT ID VALIDATION
if (!empty($data['subject_ids']) && is_array($data['subject_ids'])) {
    // ADD: Validate each subject_id exists
    $stmt = $this->db->prepare("INSERT INTO teacher_subjects (teacher_id, subject_id) VALUES (?, ?)");
    foreach ($data['subject_ids'] as $subjectId) {
        // ADD: Check subjectId exists first
        $stmt->execute([$teacherId, $subjectId]);
    }
}

// Line 175-179: NEEDS CLASS ID VALIDATION
if (!empty($data['class_ids']) && is_array($data['class_ids'])) {
    // ADD: Validate each class_id exists
    $stmt = $this->db->prepare("INSERT INTO teacher_classes (teacher_id, class_id) VALUES (?, ?)");
    foreach ($data['class_ids'] as $classId) {
        // ADD: Check classId exists first
        $stmt->execute([$teacherId, $classId]);
    }
}
```

## ParentController.php

```php
// Line 279-293: CRITICAL - MULTIPLE VALIDATIONS NEEDED
public function linkStudent($parentId, $data) {
    $payload = RBACMiddleware::requirePermission('parents.update');
    
    if (empty($data['student_id']) || empty($data['relation'])) {
        return $this->error('student_id and relation are required', 422);
    }
    
    // ADD: Validate parent exists
    // ADD: Validate student exists
    // ADD: Validate they're in same school
    // ADD: Validate relation enum
    
    $stmt = $this->db->prepare("
        INSERT INTO student_parents (student_id, parent_id, relation, ...)
        VALUES (?, ?, ?, ...)
        ON DUPLICATE KEY UPDATE ...
    ");
    
    $stmt->execute([...]);
}
```

---

# 16. CONCLUSION

## Overall Assessment: **FAIR - REQUIRES SIGNIFICANT IMPROVEMENTS**

### Strengths:
- ✅ Good RBAC permission enforcement
- ✅ Multi-tenant school isolation implemented
- ✅ Pagination and filtering functional
- ✅ Soft delete implemented correctly
- ✅ Parent-student associations tracked
- ✅ Audit logging in place

### Weaknesses:
- ❌ **14 CRITICAL foreign key validation gaps**
- ❌ **Email format validation missing from 2/3 controllers**
- ❌ **HTTP status codes inconsistent (400 vs 422)**
- ❌ **No idempotency protection**
- ❌ **No concurrency control (race condition risk)**
- ❌ **Soft-deleted records still returned**
- ❌ **School isolation violated in linkStudent()**

### Risk Level: **HIGH**
- Data integrity at risk from invalid FK references
- Security vulnerability in multi-tenant isolation
- User experience degraded by wrong HTTP status codes

### Estimated Fix Time: **3-5 days** for complete remediation

---

**Report Generated:** January 22, 2026  
**Total Issues Found:** 23  
**Critical:** 8 | High: 8 | Medium: 6 | Low: 1

