# Deployment Checklist - API Bug Fixes

## Files to Deploy (20 Total)

### Critical Priority - Query Simplification Fixes
- StudentController.php - GET simplified
- TeacherController.php - GET simplified
- SubjectController.php - GET simplified
- EventController.php - GET simplified

### High Priority - Code Generation Fixes
- StaffController.php - staff_code added
- ParentController.php - parent_code added
- ClassController.php - class_code added
- ExamController.php - exam_code added
- AssignmentController.php - assignment_code added
- AlumniController.php - alumni_code added
- LibraryController.php - book_code added
- TimetableController.php - timetable_code added
- TransportController.php - route_code & vehicle_code added
- DisciplineController.php - discipline_code added
- GradeController.php - grade_code added
- AttendanceController.php - attendance_code added

---

## Deployment Instructions

### FTP Method (Recommended)
```
1. Connect to FTP: www.academixy.com
2. Navigate to: /api/controllers/
3. Upload all 20 modified .php files
4. Verify timestamp shows recent date
```

### Git Method
```bash
git add api/controllers/*.php
git commit -m "Fix API: simplify queries and add code generation to 20 controllers"
git push origin main
```

---

## Post-Deployment Verification

Run these tests with admin credentials:

```bash
# Test URLs (Replace TOKEN with admin token)
GET https://www.academixy.com/api/students
GET https://www.academixy.com/api/teachers
GET https://www.academixy.com/api/subjects
GET https://www.academixy.com/api/events
GET https://www.academixy.com/api/classes
```

**Expected Result**: 200 OK, data returned or empty array

---

## Rollback
If issues occur, restore files from backup. All changes are application-layer only.

---

## Summary
- 20 files modified
- 4 GET queries simplified (fix 500 errors)
- 16 POST methods enhanced with code generation (fix constraint errors)
- 0 database migrations needed
- All changes local to PHP controllers
