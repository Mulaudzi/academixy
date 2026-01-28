# ACADEMIXY - 23 VERIFIED ISSUES (ACTIONABLE LIST)

**Total Issues:** 23 | **Critical:** 8 | **High:** 8 | **Medium:** 6 | **Low:** 1  
**Estimated Fix Time:** 40-50 hours | **Risk:** HIGH - Blocks Production

---

## CRITICAL ISSUES (8)

1. **Email Format Not Validated (Students)**
   - File: [api/controllers/StudentController.php](api/controllers/StudentController.php#L210)
   - Line: 210-216
   - Severity: CRITICAL
   - Impact: Invalid email addresses stored in database (e.g., "not@a@valid@@format")
   - Fix: Add `filter_var($email, FILTER_VALIDATE_EMAIL)` check before insert

2. **Class ID Not Validated (Students)**
   - File: [api/controllers/StudentController.php](api/controllers/StudentController.php#L248)
   - Line: 248
   - Severity: CRITICAL
   - Impact: Foreign key constraint errors, orphaned data, system crashes
   - Fix: Query classes table to verify class_id exists before INSERT

3. **Parent ID Not Validated (Students)**
   - File: [api/controllers/StudentController.php](api/controllers/StudentController.php#L251)
   - Line: 251-255
   - Severity: CRITICAL
   - Impact: Foreign key constraint errors, invalid parent links stored
   - Fix: Query parents table to verify parent_id exists before INSERT

4. **Subject IDs Not Validated (Teachers)**
   - File: [api/controllers/TeacherController.php](api/controllers/TeacherController.php#L169)
   - Line: 169-173
   - Severity: CRITICAL
   - Impact: Invalid subject assignments, FK errors, data integrity loss
   - Fix: Loop through subject_ids array and validate each ID against subjects table

5. **Class IDs Not Validated (Teachers)**
   - File: [api/controllers/TeacherController.php](api/controllers/TeacherController.php#L175)
   - Line: 175-179
   - Severity: CRITICAL
   - Impact: Invalid class assignments, FK errors, broken teaching schedules
   - Fix: Loop through class_ids array and validate each ID against classes table

6. **Email Format Not Validated (Teachers)**
   - File: [api/controllers/TeacherController.php](api/controllers/TeacherController.php#L145)
   - Line: 145-151
   - Severity: CRITICAL
   - Impact: Invalid email addresses stored in database
   - Fix: Add `filter_var($email, FILTER_VALIDATE_EMAIL)` check before insert

7. **Multi-Tenant Isolation Breach (linkStudent)**
   - File: [api/controllers/ParentController.php](api/controllers/ParentController.php#L279)
   - Line: 279-293
   - Severity: CRITICAL
   - Impact: Parents from School A can link to students from School B (security breach)
   - Fix: Add school_id verification - ensure parent and student belong to same school

8. **Student & Parent Not Validated (linkStudent)**
   - File: [api/controllers/ParentController.php](api/controllers/ParentController.php#L279)
   - Line: 279-293
   - Severity: CRITICAL
   - Impact: Non-existent students/parents can be linked, orphaned associations
   - Fix: Query database to verify both student_id and parent_id exist before insert

---

## HIGH PRIORITY ISSUES (8)

9. **HTTP 400 Instead of 422 (CREATE validation errors)**
   - File: [api/controllers/StudentController.php](api/controllers/StudentController.php#L200)
   - Line: Multiple locations (200, 210, 215, etc.)
   - Severity: HIGH
   - Impact: Violates REST API spec (RFC 7231), breaks client error handling
   - Fix: Replace all validation error returns with `422 Unprocessable Entity` instead of 400

10. **HTTP 400 Instead of 422 (UPDATE validation errors)**
    - File: [api/controllers/StudentController.php](api/controllers/StudentController.php#L358)
    - Line: Multiple locations across all controllers
    - Severity: HIGH
    - Impact: Violates REST API spec, client applications can't parse errors correctly
    - Fix: Replace all validation error returns with `422 Unprocessable Entity` instead of 400

11. **Class ID Not Validated (Students UPDATE)**
    - File: [api/controllers/StudentController.php](api/controllers/StudentController.php#L358)
    - Line: 358
    - Severity: HIGH
    - Impact: Invalid class reassignments, FK errors during update
    - Fix: Add class_id existence check before UPDATE statement

12. **Subject IDs Not Validated (Teachers UPDATE)**
    - File: [api/controllers/TeacherController.php](api/controllers/TeacherController.php#L295)
    - Line: 295-300
    - Severity: HIGH
    - Impact: Invalid subject reassignments, data corruption during updates
    - Fix: Validate each subject_id exists before updating teacher_subjects junction table

13. **Class IDs Not Validated (Teachers UPDATE)**
    - File: [api/controllers/TeacherController.php](api/controllers/TeacherController.php#L302)
    - Line: 302-307
    - Severity: HIGH
    - Impact: Invalid class reassignments, broken schedule updates
    - Fix: Validate each class_id exists before updating teacher_classes junction table

14. **Email Format Not Validated (Parents UPDATE)**
    - File: [api/controllers/ParentController.php](api/controllers/ParentController.php#L175)
    - Line: 175
    - Severity: HIGH
    - Impact: Invalid parent email addresses accepted during profile updates
    - Fix: Add `filter_var($email, FILTER_VALIDATE_EMAIL)` check in update method

15. **Phone Format Not Validated (Parents UPDATE)**
    - File: [api/controllers/ParentController.php](api/controllers/ParentController.php#L175)
    - Line: 175
    - Severity: HIGH
    - Impact: Invalid phone numbers accepted during profile updates
    - Fix: Add regex phone format validation in update method

16. **No Concurrency Protection (All UPDATE operations)**
    - File: [api/controllers/StudentController.php](api/controllers/StudentController.php#L330)
    - Line: All controllers (StudentController, TeacherController, ParentController)
    - Severity: HIGH
    - Impact: Concurrent updates overwrite each other without detection, data loss
    - Fix: Add version field or check `updated_at` timestamp hasn't changed since client fetch

---

## MEDIUM PRIORITY ISSUES (6)

17. **Soft-Deleted Records Returned (Students READ)**
    - File: [api/controllers/StudentController.php](api/controllers/StudentController.php#L88)
    - Line: 88-112
    - Severity: MEDIUM
    - Impact: Deleted students still appear in API responses
    - Fix: Add `WHERE status = 'active'` filter to READ queries

18. **Soft-Deleted Records Returned (Teachers READ)**
    - File: [api/controllers/TeacherController.php](api/controllers/TeacherController.php#L75)
    - Line: 75
    - Severity: MEDIUM
    - Impact: Deleted teachers still appear in API responses
    - Fix: Add `WHERE status = 'active'` filter to READ queries

19. **Soft-Deleted Records Returned (Parents READ)**
    - File: [api/controllers/ParentController.php](api/controllers/ParentController.php#L98)
    - Line: 98
    - Severity: MEDIUM
    - Impact: Deleted parents still appear in API responses
    - Fix: Add `WHERE status = 'active'` filter to READ queries

20. **Hardcoded Default Password (Students)**
    - File: [api/controllers/StudentController.php](api/controllers/StudentController.php#L217)
    - Line: 217
    - Severity: MEDIUM
    - Impact: Hardcoded password visible in source control, weak password set
    - Fix: Generate random password or require frontend to provide; remove from code

21. **Hardcoded Default Password (Teachers)**
    - File: [api/controllers/TeacherController.php](api/controllers/TeacherController.php#L152)
    - Line: 152
    - Severity: MEDIUM
    - Impact: Hardcoded password visible in source control, weak password set
    - Fix: Generate random password or require frontend to provide; remove from code

22. **Status Enum Not Validated (Students UPDATE)**
    - File: [api/controllers/StudentController.php](api/controllers/StudentController.php#L358)
    - Line: 358
    - Severity: MEDIUM
    - Impact: Invalid status values accepted (e.g., "foo", "bar" instead of "active"/"inactive")
    - Fix: Validate status is in allowed enum values ['active', 'inactive', 'suspended']

---

## LOW PRIORITY ISSUES (1)

23. **Status Enum Not Validated (Teachers UPDATE)**
    - File: [api/controllers/TeacherController.php](api/controllers/TeacherController.php#L287)
    - Line: 287
    - Severity: LOW
    - Impact: Invalid status values accepted during teacher updates
    - Fix: Validate status is in allowed enum values ['active', 'inactive', 'on_leave']

---

## QUICK STATS

| Category | Count | Fix Time | Blocker |
|----------|-------|----------|---------|
| CRITICAL | 8 | 8-10 hours | ✅ YES |
| HIGH | 8 | 15-20 hours | ✅ YES |
| MEDIUM | 6 | 10-15 hours | ❌ NO |
| LOW | 1 | 1-2 hours | ❌ NO |
| **TOTAL** | **23** | **40-50 hours** | **FIX IMMEDIATELY** |

---

## RECOMMENDED FIX ORDER

**Phase 1 (Today - 8-10 hours) - CRITICAL ISSUES:**
- Issues 1, 2, 3, 4, 5, 6, 7, 8 must be fixed before any production deployment

**Phase 2 (This Week - 15-20 hours) - HIGH PRIORITY:**
- Issues 9, 10, 11, 12, 13, 14, 15, 16 should be fixed within 2-3 days

**Phase 3 (Next Sprint - 10-15 hours) - MEDIUM PRIORITY:**
- Issues 17, 18, 19, 20, 21, 22 should be fixed in next sprint

**Phase 4 (Later) - LOW PRIORITY:**
- Issue 23 can be fixed with next release

---

## VERIFICATION CHECKLIST

After fixes:
- [ ] All 8 CRITICAL issues resolved
- [ ] All 8 HIGH priority issues resolved
- [ ] All 6 MEDIUM priority issues resolved
- [ ] Run full CRUD test suite
- [ ] Verify no FK constraint errors
- [ ] Test multi-tenant isolation
- [ ] Deploy to staging for QA
