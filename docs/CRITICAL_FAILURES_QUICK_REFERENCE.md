# Academixy Runtime Failure - Quick Reference & Fixes

## Critical Failures Requiring Immediate Action

### 1. School ID Missing in Token - SECURITY BREACH
**Status:** 🔴 CRITICAL | **Impact:** Complete data isolation failure  
**File:** `api/middleware/RBACMiddleware.php`

**Failure:** User sees ALL students from ALL schools if school_id missing from JWT

**Quick Fix:**
```php
public static function requirePermission($permission) {
    $user = AuthMiddleware::authenticate();
    
    if (!isset($user['school_id'])) {
        http_response_code(401);
        die(json_encode(['success' => false, 'message' => 'School context missing']));
    }
    
    return $user;
}
```

**Test:** 
```bash
curl -H "Authorization: Bearer TOKEN_WITHOUT_SCHOOL_ID" http://localhost/api/students
# Should fail with 401, not return all students
```

---

### 2. Role Escalation via User Update - SECURITY BREACH
**Status:** 🔴 CRITICAL | **Impact:** User becomes admin  
**File:** `api/controllers/UserManagementController.php` (if exists)

**Failure:** Student can send `{ role_id: 4 }` and become admin

**Quick Fix:**
```php
public function updateProfile($userId, $data) {
    // NEVER allow role changes through user update
    unset($data['role_id']);
    
    // Only update safe fields
    $stmt = $this->db->prepare("
        UPDATE users 
        SET first_name = ?, last_name = ?, phone = ?
        WHERE id = ?
    ");
    $stmt->execute([...]);
}
```

---

### 3. Teacher Can Modify Other Teachers' Grades - SECURITY BREACH
**Status:** 🔴 CRITICAL | **Impact:** Fraudulent grade entry  
**File:** `api/controllers/GradeController.php` line 140

**Failure:** No verification that grade belongs to teacher's class

**Quick Fix:**
```php
public function update($id, $data) {
    $payload = RBACMiddleware::requirePermission('grades.update');
    
    // Get grade's class
    $stmt = $this->db->prepare("SELECT class_id FROM grades WHERE id = ?");
    $stmt->execute([$id]);
    $grade = $stmt->fetch();
    
    if ($payload['role'] === ROLE_TEACHER) {
        // Verify teacher teaches this class
        $stmt = $this->db->prepare("
            SELECT COUNT(*) as cnt FROM teacher_classes tc
            JOIN teachers t ON tc.teacher_id = t.id
            WHERE t.user_id = ? AND tc.class_id = ?
        ");
        $stmt->execute([$payload['user_id'], $grade['class_id']]);
        
        if ($stmt->fetch()['cnt'] == 0) {
            return $this->error('Not authorized', 403);
        }
    }
    
    // Safe to update
    $stmt = $this->db->prepare("UPDATE grades SET ... WHERE id = ?");
    $stmt->execute([$id, ...]);
}
```

---

### 4. Student Views Another Student's Grades - PRIVACY BREACH
**Status:** 🔴 CRITICAL | **Impact:** Privacy violation  
**File:** `api/controllers/GradeController.php` line 36

**Failure:** Query parameter `?student_id=123` overrides role-based filtering

**Quick Fix:**
```php
if ($payload['role'] === ROLE_STUDENT) {
    // Override any student_id parameter
    $stmt = $this->db->prepare("SELECT id FROM students WHERE user_id = ?");
    $stmt->execute([$payload['user_id']]);
    $myStudent = $stmt->fetch();
    $studentId = $myStudent['id'];  // Force to own ID
    
    // Cannot access student_id parameter!
}
```

---

### 5. Attendance Summary Returns NULL - CRASHES APP
**Status:** 🟠 HIGH | **Impact:** Student profile crash  
**File:** `api/controllers/StudentController.php` line 139

**Failure:** New students with no attendance crash profile page

**Quick Fix:**
```php
// Line 139-145
$result = $stmt->fetch();
$student['attendance_summary'] = $result ?: [
    'total_days' => 0,
    'present' => 0,
    'absent' => 0,
    'late' => 0
];
```

---

### 6. Invoice Balance is NULL - BROKEN DISPLAYS
**Status:** 🟠 HIGH | **Impact:** Finance module broken  
**File:** `api/controllers/InvoiceController.php` line 75

**Failure:** If `paid_amount` is NULL, balance calculation gives NULL

**Quick Fix:**
```php
// Line 75-82
(SELECT COALESCE(SUM(amount), 0) FROM payments 
 WHERE invoice_id = i.id AND status = 'completed') as paid_amount

// Line 87-88
foreach ($invoices as &$invoice) {
    $paid = (float)($invoice['paid_amount'] ?? 0);
    $invoice['balance'] = (float)$invoice['total_amount'] - $paid;
}
```

---

### 7. Duplicate Student Code Generation - DATA CORRUPTION
**Status:** 🟠 HIGH | **Impact:** Student ID collision  
**File:** `api/controllers/StudentController.php` line 212

**Failure:** Race condition creates duplicate `STU2025001` codes

**Quick Fix - Add Database Constraint:**
```sql
ALTER TABLE students 
ADD UNIQUE KEY unique_student_code (school_id, student_code);
```

**Fix - Add Retry Logic:**
```php
for ($attempt = 0; $attempt < 5; $attempt++) {
    try {
        $studentId = "STU{$year}" . str_pad(mt_rand(1000, 9999), 4, '0', STR_PAD_LEFT);
        
        $stmt = $this->db->prepare("
            INSERT INTO students (student_code, school_id, ...) 
            VALUES (?, ?, ...)
        ");
        $stmt->execute([$studentId, $payload['school_id'], ...]);
        break;
    } catch (PDOException $e) {
        if ($e->getCode() != 23000) throw $e;  // Only retry on duplicate
    }
}
```

---

### 8. Type Mismatch - Amount as String - DATA LOSS
**Status:** 🟠 HIGH | **Impact:** Wrong payment amounts  
**File:** `api/controllers/PaymentController.php` line 1

**Failure:** `"500abc"` accepted as `500` due to MySQL type coercion

**Quick Fix:**
```php
if (!is_numeric($data['amount'])) {
    return $this->error('Amount must be a number', 400);
}
$amount = (float)$data['amount'];
if ($amount <= 0) {
    return $this->error('Amount must be positive', 400);
}
```

---

### 9. Pagination Offset Negative - WRONG RESULTS
**Status:** 🟡 MEDIUM | **Impact:** Wrong page of students  
**File:** `api/controllers/StudentController.php` line 22

**Failure:** `?page=abc` becomes 0, offset = -20

**Quick Fix:**
```php
$page = isset($params['page']) ? max(1, (int)$params['page']) : 1;
$offset = ($page - 1) * $limit;

// Validate page not too high
if ($offset < 0) $offset = 0;
```

---

### 10. Parent Can Delete Student from Another Parent - AUTHORIZATION FAIL
**Status:** 🔴 CRITICAL | **Impact:** Student data loss  
**File:** `api/controllers/StudentController.php` line 330 (destroy)

**Failure:** Parent role shouldn't have delete permission

**Quick Fix - Correct Permissions:**
```php
// In RBACMiddleware::$permissions
'students.delete' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER],  // Remove PARENT
```

**Alternative - If parents need to unlink:**
```php
// Create: DELETE /parent-students/{studentId}
public function unlinkStudent($studentId) {
    $payload = RBACMiddleware::requirePermission('parents.update');
    
    // Verify parent owns this student
    $stmt = $this->db->prepare("
        SELECT COUNT(*) as cnt FROM student_parents sp
        JOIN parents p ON sp.parent_id = p.id
        WHERE p.user_id = ? AND sp.student_id = ?
    ");
    $stmt->execute([$payload['user_id'], $studentId]);
    
    if ($stmt->fetch()['cnt'] == 0) {
        return $this->error('Not your student', 403);
    }
    
    // Unlink (don't delete)
    $stmt = $this->db->prepare("DELETE FROM student_parents WHERE student_id = ?");
    $stmt->execute([$studentId]);
}
```

---

## Quick Fix Deployment Script

Create `api/emergency-fixes.php`:
```php
<?php
/**
 * Emergency Security & Data Fixes
 * Run BEFORE deploying to production
 */

require_once __DIR__ . '/config/db.php';

$db = getDB();

echo "=== EMERGENCY FIXES ===\n";

// Fix 1: Add unique constraint on student_code
try {
    $db->query("ALTER TABLE students ADD UNIQUE KEY unique_student_code (school_id, student_code)");
    echo "✓ Added unique student_code constraint\n";
} catch (Exception $e) {
    echo "ℹ Student code constraint already exists\n";
}

// Fix 2: Add unique constraint on parent codes
try {
    $db->query("ALTER TABLE parents ADD UNIQUE KEY unique_parent_code (school_id, parent_code)");
    echo "✓ Added unique parent_code constraint\n";
} catch (Exception $e) {
    echo "ℹ Parent code constraint already exists\n";
}

// Fix 3: Ensure invoice paid_amount defaults to 0
try {
    $db->query("ALTER TABLE invoices MODIFY paid_amount DECIMAL(10,2) DEFAULT 0");
    echo "✓ Set invoice paid_amount default to 0\n";
} catch (Exception $e) {
    echo "ℹ Paid amount already has default\n";
}

// Fix 4: Add foreign key constraints
try {
    $db->query("ALTER TABLE grades ADD CONSTRAINT fk_grades_student 
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE");
    echo "✓ Added grades->student cascade\n";
} catch (Exception $e) {
    if (strpos($e->getMessage(), 'Duplicate key') === false) {
        echo "ℹ Grades constraint already exists\n";
    } else {
        echo "✗ Error: " . $e->getMessage() . "\n";
    }
}

echo "\n=== COMPLETE ===\n";
?>
```

Run: `php api/emergency-fixes.php`

---

## Validation Middleware - Apply to All Controllers

Create `api/middleware/ValidationMiddleware.php`:
```php
<?php
class ValidationMiddleware {
    public static function validateAmount($value, $fieldName = 'amount') {
        if (!is_numeric($value)) {
            throw new Exception("$fieldName must be numeric");
        }
        $amount = (float)$value;
        if ($amount < 0) {
            throw new Exception("$fieldName cannot be negative");
        }
        if ($amount > 999999.99) {
            throw new Exception("$fieldName exceeds maximum");
        }
        return $amount;
    }
    
    public static function validateEmail($value, $allowEmpty = true) {
        if (empty($value)) return true;
        if (filter_var($value, FILTER_VALIDATE_EMAIL) === false) {
            throw new Exception('Invalid email format');
        }
        return $value;
    }
    
    public static function validateStatus($value, $allowed) {
        if (!in_array($value, $allowed)) {
            throw new Exception('Invalid status: ' . $value);
        }
        return $value;
    }
    
    public static function validateDate($value) {
        $date = DateTime::createFromFormat('Y-m-d', $value);
        if (!$date) {
            throw new Exception('Invalid date format. Use YYYY-MM-DD');
        }
        return $value;
    }
}
?>
```

---

## Testing Checklist - Run These Tests NOW

```bash
# Security Test 1: Student cannot view other grades
curl -H "Authorization: Bearer $STUDENT_TOKEN" \
     "http://localhost/api/grades?student_id=OTHER_STUDENT_ID"
# Must fail with 403 or return empty

# Security Test 2: Parent access control
curl -H "Authorization: Bearer $PARENT_TOKEN" \
     "http://localhost/api/students"
# Must only show their children

# Data Test 1: New student with no attendance
STUDENT_ID=NEW_STUDENT_ID
curl "http://localhost/api/students/$STUDENT_ID" \
     -H "Authorization: Bearer $ADMIN_TOKEN"
# Must include attendance_summary with 0 values, not null

# Data Test 2: Invoice without payments
INVOICE_ID=NEW_INVOICE_ID
curl "http://localhost/api/invoices/$INVOICE_ID" \
     -H "Authorization: Bearer $ADMIN_TOKEN"
# Must include balance (numeric), not null

# Data Test 3: Grade calculation
curl -X POST "http://localhost/api/grades" \
     -H "Authorization: Bearer $TEACHER_TOKEN" \
     -H "Content-Type: application/json" \
     -d '{"student_id": 1, "marks_obtained": 150, "total_marks": 100}'
# Must fail with "Marks cannot exceed exam total"
```

---

## Deployment Checklist

- [ ] Run `api/emergency-fixes.php`
- [ ] Add ValidationMiddleware to all POST/PUT endpoints
- [ ] Deploy school_id check in RBACMiddleware
- [ ] Test all security scenarios
- [ ] Add soft_delete_date to all deletion operations
- [ ] Update API response to include `balance` field
- [ ] Update frontend to use nullish coalescing operators

---

*Critical Failures Report | Updated: 2026-01-22*
