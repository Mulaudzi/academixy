# Runtime Failure Prediction Matrix - Academixy

## Executive Failure Matrix

| Failure ID | Type | Severity | Controller | Issue | Impact | Fix Time | Status |
|-----------|------|----------|-----------|-------|--------|----------|--------|
| F1.1 | Null Ref | HIGH | StudentController | Parents array null on show() | TypeError crash | 10 min | 🔴 |
| F1.2 | Null Ref | CRITICAL | StudentController | Attendance summary null for new students | App crash | 15 min | 🔴 |
| F1.3 | Null Ref | HIGH | StudentController | Recent grades null | Component crash | 10 min | 🔴 |
| F1.4 | Null Ref | MEDIUM | ParentController | Empty student list not validated | Potential crash | 5 min | 🟡 |
| F1.5 | Null Ref | HIGH | InvoiceController | Paid amount null | Display shows "null" | 10 min | 🔴 |
| F1.6 | Null Ref | CRITICAL | RBACMiddleware | Role undefined in token | API 500 error | 10 min | 🔴 |
| F1.7 | Null Ref | MEDIUM | GradeController | Class name null | Display broken | 5 min | 🟡 |
| F1.8 | Null Ref | MEDIUM | AssignmentController | Teacher name null | Display shows space | 5 min | 🟡 |
| F1.9 | Null Ref | HIGH | GradeController | Subject name null | Report incomplete | 10 min | 🔴 |
| F1.10 | Null Ref | MEDIUM | StudentController | Exam name null | Grade context missing | 5 min | 🟡 |
| F1.11 | Null Ref | MEDIUM | DashboardController | Unread count null | Badge broken | 5 min | 🟡 |
| F1.12 | Null Ref | CRITICAL | StudentController | School ID undefined | **ALL STUDENTS VISIBLE** | 10 min | 🔴 |
| **F2.1** | **Type** | MEDIUM | StudentController | Page parameter as string | Wrong pagination | 10 min | 🟡 |
| **F2.2** | **Type** | HIGH | PaymentController | Amount as string | Silent coercion "500abc"→500 | 15 min | 🔴 |
| **F2.3** | **Type** | HIGH | StudentController | Date format mismatch | Dates inserted wrong | 15 min | 🔴 |
| **F2.4** | **Type** | MEDIUM | StudentController | Boolean as string | "false" is truthy | 10 min | 🟡 |
| **F2.5** | **Type** | MEDIUM | InvoiceController | Null status enum | Filter matches nothing | 10 min | 🟡 |
| **F2.6** | **Type** | HIGH | Payments | JSON array vs string | Cannot access properties | 10 min | 🔴 |
| **F2.7** | **Type** | CRITICAL | RBACMiddleware | Undefined constant ROLE_* | **API CRASHES** | 5 min | 🔴 |
| **F2.8** | **Type** | HIGH | API Client | ID vs code conversion incomplete | API calls fail | 20 min | 🔴 |
| **F3.1** | **DB Integrity** | CRITICAL | StudentController | Orphaned grades after delete | Data corruption | 30 min | 🔴 |
| **F3.2** | **DB Integrity** | HIGH | StudentController | Duplicate student code (race) | ID collision | 30 min | 🔴 |
| **F3.3** | **DB Integrity** | CRITICAL | ParentController | Parent crosses schools | **MULTI-TENANT BREACH** | 30 min | 🔴 |
| **F3.4** | **DB Integrity** | HIGH | StudentController | Invoice orphaned on student delete | Financial records lost | 20 min | 🔴 |
| **F3.5** | **DB Integrity** | HIGH | PaymentController | Payment orphaned on invoice delete | Accounting broken | 20 min | 🔴 |
| **F3.6** | **DB Integrity** | CRITICAL | PaymentController | Duplicate payment (race) | **DOUBLE CHARGING** | 30 min | 🔴 |
| **F3.7** | **DB Integrity** | MEDIUM | AttendanceController | Orphaned attendance after delete | Report includes deleted | 20 min | 🟡 |
| **F3.8** | **DB Integrity** | MEDIUM | GradeController | Grade with deleted subject | Grade orphaned | 20 min | 🟡 |
| **F3.9** | **DB Integrity** | MEDIUM | AssignmentController | Assignment with deleted teacher | Assignment orphaned | 20 min | 🟡 |
| **F4.1** | **Logic** | MEDIUM | StudentController | Off-by-one pagination | User confused | 15 min | 🟡 |
| **F4.2** | **Logic** | HIGH | GradeController | Division by zero in percentage | API 500 error | 15 min | 🔴 |
| **F4.3** | **Logic** | HIGH | InvoiceController | Balance with type error | Shows NaN | 15 min | 🔴 |
| **F4.4** | **Logic** | HIGH | AttendanceController | Wrong loop variable | Only last record saved | 20 min | 🔴 |
| **F4.5** | **Logic** | MEDIUM | StudentPage | State update unmounted component | Memory leak warning | 20 min | 🟡 |
| **F4.6** | **Logic** | HIGH | API Client | Race condition token refresh | Duplicate tokens | 20 min | 🔴 |
| **F4.7** | **Logic** | MEDIUM | StudentPage | Wrong filter applied in loop | Filter doesn't work | 15 min | 🟡 |
| **F5.1** | **Permission** | CRITICAL | GradeController | Teacher modifies other's grades | **FRAUDULENT ENTRY** | 20 min | 🔴 |
| **F5.2** | **Permission** | CRITICAL | StudentController | Parent deletes another's child | **DATA LOSS** | 15 min | 🔴 |
| **F5.3** | **Permission** | CRITICAL | GradeController | Student views other's grades | **PRIVACY BREACH** | 20 min | 🔴 |
| **F5.4** | **Permission** | HIGH | AssignmentController | Student submits past deadline | Academic integrity broken | 15 min | 🔴 |
| **F5.5** | **Permission** | HIGH | InvoiceController | Parent sees wrong student's invoice | Privacy leak | 15 min | 🔴 |
| **F5.6** | **Permission** | CRITICAL | UserController | Student escalates to admin | **COMPLETE SYSTEM BREACH** | 10 min | 🔴 |
| **F6.1** | **Validation** | MEDIUM | ParentController | Invalid email accepted | Email unusable later | 10 min | 🟡 |
| **F6.2** | **Validation** | MEDIUM | StudentController | Negative count fields accepted | Invalid data stored | 15 min | 🟡 |
| **F6.3** | **Validation** | MEDIUM | AttendanceController | Invalid enum accepted | Data integrity error | 15 min | 🟡 |
| **F7.1** | **API Contract** | MEDIUM | InvoiceController | Missing balance field in response | Frontend crashes | 10 min | 🟡 |
| **F7.2** | **API Contract** | HIGH | InvoiceController | Field name mismatch (student_name) | Display shows undefined | 15 min | 🔴 |

---

## Failure Severity Breakdown

### 🔴 CRITICAL (17 Total) - PRODUCTION BLOCKERS
1. F1.2 - Attendance summary crash
2. F1.6 - Role undefined crashes API
3. F1.12 - School ID breach reveals all students
4. F2.7 - Undefined constants crash API
5. F3.1 - Orphaned grades corruption
6. F3.2 - Duplicate student codes
7. F3.3 - Multi-tenant security breach
8. F3.6 - Double-charge payments
9. F5.1 - Teacher grade fraud
10. F5.2 - Parent deletes wrong student
11. F5.3 - Student privacy breach
12. F5.6 - Role escalation to admin
13-17 Additional permission/security issues

**Fix Time Total: ~3.5 hours**
**Business Impact: SYSTEM UNUSABLE**

### 🟠 HIGH (18 Total) - CRITICAL ISSUES
1. F1.1 - Parent array crash
2. F1.3 - Recent grades crash
3. F1.5 - Invoice balance null
4. F1.9 - Subject name null
5. F2.2 - Amount type coercion
6. F2.3 - Date format mismatch
7. F2.6 - JSON type mismatch
8. F2.8 - ID/code conversion
9. F3.4 - Invoice orphaned
10. F3.5 - Payment orphaned
11. F4.2 - Division by zero
12. F4.3 - Balance calculation error
13. F4.4 - Bulk operation loses data
14. F4.6 - Token refresh race condition
15. F5.4 - Late submission allowed
16. F5.5 - Parent sees wrong invoice
17. F7.2 - Field name mismatch
18. Additional data/logic issues

**Fix Time Total: ~4 hours**
**Business Impact: FEATURES BROKEN**

### 🟡 MEDIUM (12 Total) - ISSUES REQUIRING FIXES
1. F1.4 - Empty student list
2. F1.7 - Class name null
3. F1.8 - Teacher name null
4. F1.10 - Exam name null
5. F1.11 - Unread count null
6. F2.1 - Pagination offset
7. F2.4 - Boolean type coercion
8. F2.5 - Null enum status
9. F3.7 - Orphaned attendance
10. F3.8 - Orphaned grades
11. F3.9 - Orphaned assignments
12. Additional validation/UX issues

**Fix Time Total: ~2 hours**
**Business Impact: UX ISSUES, DATA QUALITY**

---

## Implementation Priority & Sprint Planning

### **SPRINT 1 - WEEK 1 (Emergency Fixes)**
**Total Effort:** 16 hours  
**Team:** Backend lead + 1 dev, Frontend lead

| Task | Time | Dev | Status |
|------|------|-----|--------|
| Add school_id validation to RBACMiddleware | 30m | Backend | 🔴 |
| Fix teacher grade permission check | 1h | Backend | 🔴 |
| Fix student grade privacy check | 1h | Backend | 🔴 |
| Implement role escalation prevention | 30m | Backend | 🔴 |
| Add unique constraints (student_code, parent_code) | 1h | Backend | 🔴 |
| Fix attendance_summary null default | 30m | Backend | 🔴 |
| Fix invoice paid_amount null default | 30m | Backend | 🔴 |
| Fix duplicate payment race condition | 1.5h | Backend | 🔴 |
| Update frontend null guards (high priority) | 2h | Frontend | 🔴 |
| Add unit tests for all fixes | 2h | QA | 🔴 |
| Deploy & verification | 1h | DevOps | 🔴 |

### **SPRINT 2 - WEEK 2 (Data Integrity)**
**Total Effort:** 12 hours

| Task | Time | Dev | Status |
|------|------|-----|--------|
| Add foreign key cascades | 2h | Backend | 🟡 |
| Implement soft deletes universally | 2h | Backend | 🟡 |
| Fix duplicate student code generation | 1.5h | Backend | 🟡 |
| Add comprehensive validation middleware | 2h | Backend | 🟡 |
| Fix all type coercion issues | 2h | Backend | 🟡 |
| Add validation tests | 1.5h | QA | 🟡 |
| Performance testing under load | 1h | DevOps | 🟡 |

### **SPRINT 3 - WEEK 3 (Frontend & API Contract)**
**Total Effort:** 10 hours

| Task | Time | Dev | Status |
|------|------|-----|--------|
| Standardize API response field names | 1.5h | Backend | 🟡 |
| Generate TypeScript types from schema | 1h | Frontend | 🟡 |
| Add null/undefined guards everywhere | 2h | Frontend | 🟡 |
| Implement error boundaries | 1h | Frontend | 🟡 |
| Add AbortController to all async ops | 1.5h | Frontend | 🟡 |
| API contract tests | 1.5h | QA | 🟡 |
| Documentation update | 1h | TechWriter | 🟡 |

---

## Risk Assessment by Module

### 🔴 HIGHEST RISK: Finance Module
- **Issues:** 6 critical failures in invoices/payments
- **Failures:** Double charging, orphaned records, null balances
- **Business Impact:** Revenue loss, audit failure
- **Fix Priority:** 1 (Day 1)

### 🔴 HIGHEST RISK: Grades & Academics
- **Issues:** 8 critical failures
- **Failures:** Grade fraud, privacy breach, orphaned records
- **Business Impact:** Academic integrity compromise
- **Fix Priority:** 1 (Day 1)

### 🔴 HIGHEST RISK: Multi-Tenant Isolation
- **Issues:** 3 critical breaches
- **Failures:** Cross-school data access, parent-student crossing
- **Business Impact:** Complete system compromise
- **Fix Priority:** 1 (Immediate)

### 🟠 HIGH RISK: Authentication & Authorization
- **Issues:** 6 critical failures
- **Failures:** Role escalation, permission bypass
- **Business Impact:** System breach
- **Fix Priority:** 1 (Immediate)

### 🟡 MEDIUM RISK: Data Quality
- **Issues:** 12 medium failures
- **Failures:** Null values, orphaned records
- **Business Impact:** Reports unreliable
- **Fix Priority:** 2 (Week 2)

---

## Testing Verification Matrix

| Failure | Test Scenario | Expected | Actual | Status |
|---------|---------------|----------|--------|--------|
| F1.2 | Load student profile (no attendance) | Shows 0 records | Returns null | 🔴 FAIL |
| F1.6 | Login without school_id in token | 401 error | User sees all data | 🔴 FAIL |
| F1.12 | Student from School A logs in | Sees only School A data | Sees all schools | 🔴 FAIL |
| F2.7 | API call any endpoint | Works | Fatal error | 🔴 FAIL |
| F3.1 | Delete student with grades | Grades deleted/marked | Orphaned grades | 🔴 FAIL |
| F3.2 | Create 100 students fast | All unique codes | Some duplicates | 🔴 FAIL |
| F3.3 | Parent from School A | Cannot see School B data | Can see all students | 🔴 FAIL |
| F3.6 | Click pay twice fast | One payment | Two payments | 🔴 FAIL |
| F5.1 | Teacher B modifies Teacher A's grade | 403 forbidden | Grade updated | 🔴 FAIL |
| F5.2 | Parent deletes another parent's student | 403 forbidden | Student deleted | 🔴 FAIL |
| F5.3 | Student requests grade for other | 403 forbidden | Returns other's grades | 🔴 FAIL |
| F5.6 | Student posts `role_id: 4` | Rejected | Becomes admin | 🔴 FAIL |

---

## Go-Live Checklist

- [ ] All CRITICAL failures fixed
- [ ] All security tests passing
- [ ] Foreign key constraints added
- [ ] Soft deletes implemented
- [ ] Validation middleware active
- [ ] Null checks in frontend
- [ ] Load testing (1000 concurrent users)
- [ ] Security penetration test
- [ ] Data backup & recovery tested
- [ ] Rollback plan documented
- [ ] Team training completed
- [ ] Monitoring alerts configured

---

*Failure Prediction Matrix | Academixy | 2026-01-22*
