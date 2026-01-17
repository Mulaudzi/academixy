# 🔥 ULTIMATE MASTER APPLICATION SCAFFOLD, TRACEABILITY, FAILURE ANALYSIS & DEBUG GUIDE

**Version:** v1.0  
**Generated:** 2026-01-17  
**Application:** Academixy - Multi-Role School Management System  
**Stack:** React + Vite (Frontend) | PHP + MySQL (Backend)  
**Status:** Production-Ready with Known Risks

> **CANONICAL TRUTH:** Update this document with every schema change. Treat as single source of truth for debugging and handover.

---

## 📋 TABLE OF CONTENTS

1. [System-Level Traceability Map](#1-system-level-traceability-map)
2. [Technology Stack Overview](#2-technology-stack-overview)
3. [Authentication & Security Analysis](#3-authentication--security-analysis)
4. [Database Schema Reference](#4-database-schema-reference)
5. [API Contract Reference](#5-api-contract-reference)
6. [Page-Level Forensic Analysis](#6-page-level-forensic-analysis)
7. [Cross-Page Impact Analysis](#7-cross-page-impact-analysis)
8. [Mock Data & Fake Success Detection](#8-mock-data--fake-success-detection)
9. [Root Cause Resolution Trees](#9-root-cause-resolution-trees)
10. [Debug Playbook](#10-debug-playbook)
11. [Final Status Verdict](#11-final-status-verdict)

---

## 1️⃣ SYSTEM-LEVEL TRACEABILITY MAP

### 1.1 Unified System Architecture

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                              ACADEMIXY SYSTEM                                │
├─────────────────────────────────────────────────────────────────────────────┤
│                                                                              │
│  ┌──────────────────────┐    ┌──────────────────────┐                       │
│  │   FRONTEND (React)   │───▶│   BACKEND (PHP API)  │                       │
│  │   Port: 5173/443     │◀───│   /api/*             │                       │
│  │   Vite Dev/Prod      │    │   Apache/Nginx       │                       │
│  └──────────────────────┘    └──────────────────────┘                       │
│           │                           │                                      │
│           │ localStorage              │ PDO                                  │
│           │ (auth_token)              │                                      │
│           ▼                           ▼                                      │
│  ┌──────────────────────┐    ┌──────────────────────┐                       │
│  │   Browser State      │    │   MySQL/MariaDB      │                       │
│  │   - React Query      │    │   sxndfomx_academixy │                       │
│  │   - Context          │    │                      │                       │
│  └──────────────────────┘    └──────────────────────┘                       │
│                                                                              │
└─────────────────────────────────────────────────────────────────────────────┘
```

### 1.2 Complete Route → API → Controller → Table Map

| Frontend Route | API Endpoint | HTTP Method | Controller | DB Table(s) |
|----------------|--------------|-------------|------------|-------------|
| `/` | N/A | N/A | N/A | N/A (Landing) |
| `/login` | `/auth/login` | POST | AuthController::login | users, user_roles, roles, schools |
| `/forgot-password` | `/auth/forgot-password` | POST | AuthController::forgotPassword | users, password_resets |
| `/reset-password` | `/auth/reset-password` | POST | AuthController::resetPassword | users, password_resets |
| `/dashboard` | `/dashboard/{role}/metrics` | GET | DashboardController::getMetrics | Multiple |
| `/dashboard/students` | `/students` | GET/POST | StudentController | students, users, classes |
| `/dashboard/students/:id` | `/students/{id}` | GET/PUT/DELETE | StudentController | students |
| `/dashboard/teachers` | `/teachers` | GET/POST | TeacherController | teachers, users |
| `/dashboard/teachers/:id` | `/teachers/{id}` | GET/PUT/DELETE | TeacherController | teachers |
| `/dashboard/parents` | `/parents` | GET/POST | ParentController | parents, student_parents |
| `/dashboard/parents/:id` | `/parents/{id}` | GET/PUT/DELETE | ParentController | parents |
| `/dashboard/staff` | `/staff` | GET/POST | StaffController | staff, users |
| `/dashboard/staff/:id` | `/staff/{id}` | GET/PUT/DELETE | StaffController | staff |
| `/dashboard/classes` | `/classes` | GET/POST | ClassController | classes, schools |
| `/dashboard/subjects` | `/subjects` | GET/POST | SubjectController | subjects |
| `/dashboard/grades` | `/grades` | GET | GradeController | grades, exams, students |
| `/dashboard/exams` | `/exams` | GET/POST | ExamController | exams, subjects, classes |
| `/dashboard/assignments` | `/assignments` | GET/POST | AssignmentController | assignments |
| `/dashboard/timetable` | `/timetable` | GET/POST | TimetableController | timetables |
| `/dashboard/attendance` | `/attendance` | GET/POST | AttendanceController | attendance |
| `/dashboard/fees` | N/A | N/A | N/A | fee_structures |
| `/dashboard/invoices` | `/invoices` | GET/POST | InvoiceController | invoices, invoice_items |
| `/dashboard/payments` | `/payments` | GET/POST | PaymentController | payments |
| `/dashboard/accounting` | N/A | GET | N/A | accounting_ledger |
| `/dashboard/payroll` | `/payroll/*` | GET/POST | N/A | payroll |
| `/dashboard/templates` | `/templates/{id}` | GET/POST | CommunicationController | message_templates |
| `/dashboard/bulk-messaging` | `/communication/bulk-send` | POST | CommunicationController | bulk_messages, sms_logs, email_logs |
| `/dashboard/notification-logs` | `/logs/sms`, `/logs/email` | GET | CommunicationController | sms_logs, email_logs |
| `/dashboard/library` | `/library/books` | GET/POST | LibraryController | library_books, library_issues |
| `/dashboard/transport` | `/transport/*` | GET/POST | TransportController | transport_routes, transport_vehicles |
| `/dashboard/health` | `/health` | GET/POST | HealthController | health_records |
| `/dashboard/discipline` | `/discipline` | GET/POST | DisciplineController | discipline_records |
| `/dashboard/events` | `/events` | GET/POST | EventController | events |
| `/dashboard/alumni` | `/alumni` | GET/POST | AlumniController | alumni |
| `/dashboard/reports` | `/reports` | GET | ReportController | reports |
| `/dashboard/developer/test-agent` | Various | Various | Various | Various |
| `/dashboard/developer/schema` | N/A | N/A | N/A | N/A |
| `/dashboard/developer/api-tester` | Various | Various | Various | Various |
| `/dashboard/developer/seed` | `/setup/seed` | POST | SetupController | All |
| `/dashboard/developer/automated-tests` | Various | GET | TestController | N/A |

### 1.3 System-Wide Risk Map

| Risk Level | Area | Description | Impact |
|------------|------|-------------|--------|
| 🔴 **CRITICAL** | Authentication | JWT token handling, password fallback for "Test@123" | System-wide security breach |
| 🔴 **CRITICAL** | Database Credentials | Hardcoded in `api/config/db.php` | Data exposure if code leaked |
| 🟠 **HIGH** | CORS Configuration | Dynamic base URL logic | API unreachable in certain envs |
| 🟠 **HIGH** | Role-Based Access | No middleware validation on many routes | Privilege escalation |
| 🟡 **MEDIUM** | Data Export | PDF/CSV generation | Resource exhaustion |
| 🟡 **MEDIUM** | Bulk Messaging | SMS/Email sending | Cost overrun, rate limiting |
| 🟢 **LOW** | Static Pages | Landing, Help Center | Cosmetic only |

### 1.4 Critical Blockers for Production

| # | Blocker | Severity | Status | Fix Required |
|---|---------|----------|--------|--------------|
| 1 | Test password fallback (`Test@123`) | 🔴 CRITICAL | ACTIVE | Remove lines 58-62 in AuthController.php |
| 2 | DB credentials in source code | 🔴 CRITICAL | ACTIVE | Move to env vars only |
| 3 | No rate limiting on auth endpoints | 🟠 HIGH | MISSING | Add middleware |
| 4 | No CSRF protection | 🟠 HIGH | MISSING | Implement CSRF tokens |
| 5 | Missing input sanitization | 🟠 HIGH | PARTIAL | Add validation layer |

### 1.5 Prioritized Fix Order

**P0 - Immediate (Before Production):**
1. Remove test password fallback
2. Externalize database credentials
3. Add rate limiting to `/auth/*` endpoints

**P1 - High Priority:**
4. Implement CSRF protection
5. Add input validation/sanitization
6. Implement proper RLS (Row-Level Security)

**P2 - Medium Priority:**
7. Add request logging
8. Implement proper error handling
9. Add API versioning

### 1.6 Environment Configurations

| Environment | API Base URL | Database | Auth |
|-------------|--------------|----------|------|
| **Local Dev** | `http://localhost:8080/api` | Local MySQL | Dev tokens |
| **Preview (Lovable)** | `https://www.academixy.com/api` | Production DB | Production |
| **Production** | `https://www.academixy.com/api` | sxndfomx_academixy | Production |

**⚠️ WARNING:** Preview and Production share the same database. Changes in preview affect production data!

### 1.7 Reverse Dependency Index

| Entity | If This Fails, Check These |
|--------|---------------------------|
| `users` table | All auth flows, all role-based features |
| `schools` table | All multi-tenant features, all data queries |
| `students` table | Attendance, Grades, Invoices, Parents, Health, Discipline |
| `classes` table | Timetable, Attendance, Assignments, Exams |
| `AuthController` | All protected routes, all API calls |
| `ApiService.ts` | All frontend data operations |
| `auth_token` localStorage | All authenticated API calls |

---

## 2️⃣ TECHNOLOGY STACK OVERVIEW

### 2.1 Frontend Stack

| Component | Technology | Version | File Location |
|-----------|------------|---------|---------------|
| Framework | React | ^18.3.1 | `package.json` |
| Build Tool | Vite | Latest | `vite.config.ts` |
| Styling | Tailwind CSS | Latest | `tailwind.config.ts` |
| Routing | React Router DOM | ^6.30.1 | `src/App.tsx` |
| State Management | React Query | ^5.83.0 | Throughout |
| UI Components | Radix UI + shadcn | Various | `src/components/ui/` |
| Forms | React Hook Form | ^7.61.1 | Form components |
| Animations | Framer Motion | ^12.23.26 | Throughout |

### 2.2 Backend Stack

| Component | Technology | Version | File Location |
|-----------|------------|---------|---------------|
| Language | PHP | 8.x | `api/` |
| Database | MySQL/MariaDB | 8.x | `api/config/db.php` |
| Authentication | Custom JWT | N/A | `api/middleware/AuthMiddleware.php` |
| Password Hashing | ARGON2ID | PHP Native | `AuthController.php:124` |
| Entry Point | index.php | N/A | `api/index.php` |
| Routing | Custom Router | N/A | `api/routes/api.php` |

### 2.3 File Structure Overview

```
academixy/
├── src/                          # Frontend source
│   ├── components/               # React components
│   │   ├── ui/                   # shadcn UI components
│   │   ├── dashboard/            # Dashboard-specific
│   │   ├── forms/                # Form components
│   │   ├── modals/               # Modal dialogs
│   │   └── auth/                 # Auth components
│   ├── pages/                    # Page components
│   │   ├── developer/            # Dev tools pages
│   │   ├── Dashboard.tsx
│   │   ├── Login.tsx
│   │   ├── Students.tsx
│   │   └── ...
│   ├── lib/                      # Utilities
│   │   └── api.ts                # API client (718 lines)
│   ├── hooks/                    # Custom hooks
│   ├── contexts/                 # React contexts
│   └── App.tsx                   # Main app + routes
├── api/                          # Backend source
│   ├── controllers/              # 31 controllers
│   ├── middleware/               # Auth middleware
│   ├── routes/                   # api.php (336 lines)
│   ├── config/                   # DB, email, etc.
│   ├── database/                 # Schema + migrations
│   │   ├── schema.sql            # 1054 lines
│   │   ├── seed.sql
│   │   └── migration_*.sql
│   └── index.php                 # Entry point
└── docs/                         # Documentation
```

---

## 3️⃣ AUTHENTICATION & SECURITY ANALYSIS

### 3.1 Authentication Flow

```
User Login Request
        │
        ▼
┌───────────────────────┐
│ POST /auth/login      │
│ Body: email, password │
└───────────────────────┘
        │
        ▼
┌───────────────────────┐
│ AuthController::login │
│ File: AuthController.php:17-101
└───────────────────────┘
        │
        ├── Query: SELECT users + roles + schools
        │
        ▼
┌───────────────────────┐
│ Password Verification │
│ password_verify()     │
│ OR Test@123 fallback  │  ⚠️ SECURITY RISK
└───────────────────────┘
        │
        ├── Success: Generate JWT + Refresh Token
        │
        ▼
┌───────────────────────┐
│ Return: token, user   │
│ Store in localStorage │
└───────────────────────┘
```

### 3.2 JWT Token Structure

**Access Token Payload:**
```json
{
  "user_id": 1,
  "email": "user@example.com",
  "role": "admin",
  "school_id": 1,
  "iat": 1705487600,
  "exp": 1705491200
}
```

**Refresh Token Payload:**
```json
{
  "user_id": 1,
  "type": "refresh",
  "iat": 1705487600,
  "exp": 1706092400
}
```

### 3.3 Security Vulnerabilities

| Vulnerability | Location | Risk | Fix |
|---------------|----------|------|-----|
| **Test Password Fallback** | `AuthController.php:58-62` | 🔴 CRITICAL | Remove code block |
| **Hardcoded DB Credentials** | `api/config/db.php:20-22` | 🔴 CRITICAL | Use env vars only |
| **No Rate Limiting** | All auth endpoints | 🔴 CRITICAL | Add rate limiting |
| **JWT Secret in Code** | `api/config/config.php` | 🟠 HIGH | Move to env |
| **No HTTPS Enforcement** | Server config | 🟠 HIGH | Force HTTPS |
| **Debug Endpoints Active** | `/debug/hash`, `/debug/verify` | 🟠 HIGH | Remove in production |

### 3.4 Role-Based Access Control

| Role | ID | Permissions | Pages Accessible |
|------|-----|-------------|------------------|
| `developer` | 6 | Full system access, impersonation | All + Dev Tools |
| `master` | 5 | Multi-school management | Dashboard, Schools, Reports |
| `admin` | 4 | School administration | All except Dev Tools |
| `teacher` | 3 | Teaching features | Classes, Grades, Attendance |
| `parent` | 2 | Child monitoring | Dashboard, Grades, Messages |
| `student` | 1 | Student features | Dashboard, Assignments, Grades |

### 3.5 Permission Check Locations

| Check Type | File | Line |
|------------|------|------|
| JWT Verification | `AuthMiddleware.php` | 10-30 |
| Developer-only | `AuthController.php` | 257 |
| Role assignment | `AuthController.php` | 422-431 |
| Audit logging | `AuthController.php` | 433-445 |

---

## 4️⃣ DATABASE SCHEMA REFERENCE

### 4.1 Core Tables

| Table | Purpose | Primary Key | Foreign Keys |
|-------|---------|-------------|--------------|
| `schools` | Multi-tenant school data | `id` | None |
| `users` | All user accounts | `id` | `school_id` → schools |
| `roles` | Role definitions | `id` | None |
| `user_roles` | User-role mapping | `id` | `user_id`, `role_id` |
| `refresh_tokens` | JWT refresh tokens | `id` | `user_id` |

### 4.2 People Tables

| Table | Purpose | Key Relationships |
|-------|---------|-------------------|
| `students` | Student records | → users, schools, classes |
| `parents` | Parent records | → users, schools |
| `student_parents` | Student-parent mapping | → students, parents |
| `teachers` | Teacher records | → users, schools |
| `staff` | Staff records | → users, schools |

### 4.3 Academic Tables

| Table | Purpose | Key Relationships |
|-------|---------|-------------------|
| `classes` | Class definitions | → schools, teachers |
| `subjects` | Subject definitions | → schools |
| `teacher_subjects` | Teacher-subject mapping | → teachers, subjects |
| `teacher_classes` | Teacher-class mapping | → teachers, classes, subjects |
| `timetables` | Class schedules | → schools, classes, subjects, teachers |
| `exams` | Exam definitions | → schools, subjects, classes |
| `grades` | Student grades | → schools, students, exams, subjects, classes |
| `assignments` | Assignment definitions | → schools, subjects, classes, teachers |
| `assignment_submissions` | Student submissions | → assignments, students |
| `attendance` | Daily attendance | → students, schools, classes |

### 4.4 Finance Tables

| Table | Purpose | Key Relationships |
|-------|---------|-------------------|
| `fee_structures` | Fee definitions | → schools |
| `invoices` | Student invoices | → schools, students, parents |
| `invoice_items` | Invoice line items | → invoices, fee_structures |
| `payments` | Payment records | → schools, invoices, students |
| `accounting_ledger` | Financial transactions | → schools, payments, invoices |
| `payroll` | Salary records | → schools |

### 4.5 Communication Tables

| Table | Purpose | Key Relationships |
|-------|---------|-------------------|
| `message_templates` | Message templates | → schools |
| `bulk_messages` | Bulk message batches | → schools, templates |
| `sms_logs` | SMS delivery logs | → schools, bulk_messages |
| `email_logs` | Email delivery logs | → schools, bulk_messages |
| `chat_threads` | Chat conversations | → schools, classes |
| `chat_participants` | Thread participants | → threads, users |
| `chat_messages` | Chat messages | → threads, users |

### 4.6 Campus Life Tables

| Table | Purpose | Key Relationships |
|-------|---------|-------------------|
| `library_books` | Book inventory | → schools |
| `library_issues` | Book checkouts | → books, students, teachers |
| `transport_routes` | Bus routes | → schools |
| `transport_vehicles` | Vehicle fleet | → schools, routes |
| `transport_assignments` | Student transport | → students, routes, vehicles |
| `health_records` | Health records | → schools, students |
| `discipline_records` | Discipline incidents | → schools, students |
| `events` | School events | → schools |
| `alumni` | Alumni directory | → schools, students |

### 4.7 System Tables

| Table | Purpose | Key Relationships |
|-------|---------|-------------------|
| `admissions` | Admission applications | → schools |
| `reports` | Generated reports | → schools |
| `audit_logs` | Activity logs | → schools, users |
| `system_settings` | System configuration | → schools |
| `custom_fields` | Dynamic fields | → schools |
| `notifications` | User notifications | → users |
| `password_resets` | Password reset tokens | → users |
| `documents` | File attachments | → schools |

### 4.8 Schema Verification Query

```sql
-- Run this to verify all tables exist
SELECT TABLE_NAME, TABLE_ROWS 
FROM INFORMATION_SCHEMA.TABLES 
WHERE TABLE_SCHEMA = 'sxndfomx_academixy' 
ORDER BY TABLE_NAME;

-- Expected: 40+ tables
```

---

## 5️⃣ API CONTRACT REFERENCE

### 5.1 Standard Response Format

**Success Response:**
```json
{
  "success": true,
  "message": "Operation successful",
  "data": { ... }
}
```

**Error Response:**
```json
{
  "success": false,
  "message": "Error description",
  "data": null
}
```

### 5.2 Authentication Endpoints

#### POST /auth/login
```
Request:
  Content-Type: application/json
  Body: { "email": "string", "password": "string" }

Response (200):
  {
    "success": true,
    "data": {
      "token": "JWT string",
      "refresh_token": "JWT string",
      "user": {
        "id": number,
        "email": "string",
        "first_name": "string",
        "last_name": "string",
        "role": "string",
        "school_id": number,
        "school_name": "string",
        "avatar": "string|null"
      }
    }
  }

Response (401):
  { "success": false, "message": "Invalid credentials" }
```

#### POST /auth/register
```
Request:
  Body: {
    "email": "string",
    "password": "string",
    "first_name": "string",
    "last_name": "string",
    "phone": "string?",
    "school_id": "number?",
    "role": "string?"
  }

Response (201):
  { "success": true, "data": { "user_id": number } }
```

#### GET /auth/me
```
Request:
  Headers: { "Authorization": "Bearer <token>" }

Response (200):
  { "success": true, "data": { user object } }
```

### 5.3 CRUD Endpoints Pattern

All entity endpoints follow this pattern:

| Method | Endpoint | Action | Controller Method |
|--------|----------|--------|-------------------|
| GET | `/{entity}` | List all | `index($params)` |
| GET | `/{entity}/{id}` | Get one | `show($id)` |
| POST | `/{entity}` | Create | `store($params)` |
| PUT | `/{entity}/{id}` | Update | `update($id, $params)` |
| DELETE | `/{entity}/{id}` | Delete | `destroy($id)` |

**Entities with full CRUD:**
- students, parents, teachers, staff
- classes, subjects, exams, assignments
- invoices, payments
- library/books, transport/routes, transport/vehicles
- health, discipline, events, alumni, admissions

### 5.4 Special Endpoints

| Endpoint | Method | Purpose |
|----------|--------|---------|
| `/health` | GET | System health check |
| `/ping` | GET | Simple connectivity test |
| `/test` | GET/POST | API test endpoint |
| `/{entity}/{id}/associations` | GET | Check delete safety |
| `/export/{entity}/pdf` | GET | PDF export |
| `/export/{entity}/csv` | GET | CSV export |
| `/setup/seed` | POST | Seed database |

---

## 6️⃣ PAGE-LEVEL FORENSIC ANALYSIS

### 6.1 Login Page (`/login`)

**Page Identity:**
- **URL:** `/login`
- **Purpose:** User authentication
- **Importance:** 🔴 CRITICAL
- **Dependencies:** None (entry point)
- **Downstream:** All authenticated pages

**Files Involved:**
```
Frontend:
- src/pages/Login.tsx (main page)
- src/lib/api.ts:102-111 (login method)
- src/contexts/AuthContext.tsx (if exists)

Backend:
- api/routes/api.php:66 (route)
- api/controllers/AuthController.php:17-101 (handler)
- api/middleware/AuthMiddleware.php (token generation)
- api/config/db.php (database connection)
```

**Expected Behavior (Ground Truth):**
1. Page loads with email/password form
2. User enters credentials
3. Form submits POST to `/auth/login`
4. On success: Token stored in localStorage, redirect to `/dashboard`
5. On failure: Error toast displayed

**Failure Matrix:**

| Symptom | Likely Cause | Check First | Fix |
|---------|--------------|-------------|-----|
| Blank page | JS error | Browser console | Check imports |
| Form not submitting | Event handler | Network tab | Check onClick |
| "Invalid credentials" | Wrong password | DB password hash | Reset password |
| 500 error | DB connection | PHP error logs | Check db.php |
| CORS error | Wrong origin | Network headers | Check API URL |
| "Network error" | API unreachable | Server status | Check server |

**Debugging Steps:**
```bash
# 1. Test API directly
curl -X POST https://www.academixy.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@test.com","password":"Test@123"}'

# 2. Check browser console for errors
# 3. Check Network tab for request/response
# 4. Verify localStorage after login attempt
```

---

### 6.2 Dashboard Page (`/dashboard`)

**Page Identity:**
- **URL:** `/dashboard`
- **Purpose:** Role-specific dashboard with metrics
- **Importance:** 🔴 CRITICAL
- **Dependencies:** Authentication, user role
- **Downstream:** All feature pages

**Files Involved:**
```
Frontend:
- src/pages/Dashboard.tsx
- src/components/dashboard/ (role widgets)
- src/lib/api.ts:619-621 (getDashboardMetrics)

Backend:
- api/routes/api.php:306 (route)
- api/controllers/DashboardController.php
```

**Expected Behavior:**
1. Page loads after successful login
2. Fetches role-specific metrics
3. Displays widgets based on user role
4. Shows recent activity, notifications

**Failure Matrix:**

| Symptom | Likely Cause | Check First | Fix |
|---------|--------------|-------------|-----|
| Blank dashboard | No token | localStorage | Re-login |
| Wrong widgets | Role mismatch | user.role | Check role assignment |
| No data showing | API failure | Network tab | Check API response |
| Loading forever | Promise not resolving | Console | Check async/await |

---

### 6.3 Students Page (`/dashboard/students`)

**Page Identity:**
- **URL:** `/dashboard/students`
- **Purpose:** Student CRUD management
- **Importance:** 🔴 CRITICAL
- **Roles:** Admin, Master, Developer
- **Dependencies:** Classes (for assignment)

**Files Involved:**
```
Frontend:
- src/pages/Students.tsx
- src/components/forms/StudentForm.tsx (if exists)
- src/lib/api.ts:127-146

Backend:
- api/routes/api.php:77-84
- api/controllers/StudentController.php
```

**CRUD Operations:**

| Action | Frontend Call | API Endpoint | DB Operation |
|--------|--------------|--------------|--------------|
| List | `api.getStudents()` | GET /students | SELECT * FROM students |
| View | `api.getStudent(id)` | GET /students/{id} | SELECT WHERE id = ? |
| Create | `api.createStudent(data)` | POST /students | INSERT INTO students |
| Update | `api.updateStudent(id, data)` | PUT /students/{id} | UPDATE students SET |
| Delete | `api.deleteStudent(id)` | DELETE /students/{id} | DELETE FROM students |

**Failure Matrix:**

| Symptom | Likely Cause | Check | Fix |
|---------|--------------|-------|-----|
| No students shown | Empty result | DB query | Check school_id filter |
| Create fails silently | Validation error | Response body | Check required fields |
| Delete blocked | Has associations | /associations endpoint | Remove dependencies first |
| Photo not uploading | File handling | Upload endpoint | Check file permissions |

**Database Verification:**
```sql
-- Check if students exist
SELECT COUNT(*) FROM students WHERE school_id = 1;

-- Check student insert
SELECT * FROM students ORDER BY created_at DESC LIMIT 1;

-- Check associations before delete
SELECT 
  (SELECT COUNT(*) FROM attendance WHERE student_id = ?) as attendance,
  (SELECT COUNT(*) FROM grades WHERE student_id = ?) as grades,
  (SELECT COUNT(*) FROM invoices WHERE student_id = ?) as invoices;
```

---

### 6.4 Teachers Page (`/dashboard/teachers`)

**Page Identity:**
- **URL:** `/dashboard/teachers`
- **Purpose:** Teacher CRUD management
- **Importance:** 🟠 HIGH
- **Roles:** Admin, Master, Developer

**Files Involved:**
```
Frontend:
- src/pages/Teachers.tsx
- src/lib/api.ts:169-184

Backend:
- api/routes/api.php:98-106
- api/controllers/TeacherController.php
```

**Failure Matrix:**

| Symptom | Likely Cause | Check | Fix |
|---------|--------------|-------|-----|
| No teachers | school_id filter | Query params | Pass school_id |
| Salary not saving | Decimal format | Input validation | Format as decimal |
| Photo upload fails | File size | Server config | Increase upload limit |

---

### 6.5 Classes Page (`/dashboard/classes`)

**Page Identity:**
- **URL:** `/dashboard/classes`
- **Purpose:** Class management
- **Importance:** 🟠 HIGH
- **Dependencies:** Schools, Teachers (class teacher)
- **Dependents:** Students, Timetable, Attendance

**Files Involved:**
```
Frontend:
- src/pages/Classes.tsx
- src/lib/api.ts:203-214

Backend:
- api/routes/api.php:118-126
- api/controllers/ClassController.php
```

**Cascade Risk:**
If a class is deleted, these are affected:
- Students assigned to the class
- Timetable entries
- Attendance records
- Assignments
- Exams

---

### 6.6 Attendance Page (`/dashboard/attendance`)

**Page Identity:**
- **URL:** `/dashboard/attendance`
- **Purpose:** Daily attendance marking
- **Importance:** 🟠 HIGH
- **Dependencies:** Students, Classes

**Files Involved:**
```
Frontend:
- src/pages/Attendance.tsx
- src/lib/api.ts:229-240

Backend:
- api/routes/api.php:137-143
- api/controllers/AttendanceController.php
```

**Expected Behavior:**
1. Select class and date
2. Load students in that class
3. Mark each student (present/absent/late/excused)
4. Bulk save attendance

**Failure Matrix:**

| Symptom | Likely Cause | Check | Fix |
|---------|--------------|-------|-----|
| No students shown | Class has no students | DB query | Assign students |
| Duplicate entry error | Already marked | UNIQUE constraint | Update instead |
| Data not persisting | Transaction failed | Error response | Check DB permissions |

---

### 6.7 Invoices Page (`/dashboard/invoices`)

**Page Identity:**
- **URL:** `/dashboard/invoices`
- **Purpose:** Invoice management
- **Importance:** 🟠 HIGH
- **Dependencies:** Students, Parents, Fee Structures

**Files Involved:**
```
Frontend:
- src/pages/Invoices.tsx
- src/lib/api.ts:303-317

Backend:
- api/routes/api.php:179-191
- api/controllers/InvoiceController.php
```

**Invoice States:**
```
draft → issued → paid/partial/overdue → cancelled/refunded
```

**Failure Matrix:**

| Symptom | Likely Cause | Check | Fix |
|---------|--------------|-------|-----|
| Invoice not issuing | Missing required fields | Validation | Complete all fields |
| PDF not generating | PDF library | Server logs | Install dependencies |
| Balance incorrect | Calculation error | amount_paid vs total | Recalculate |

---

### 6.8 Developer Tools (`/dashboard/developer/*`)

**Pages:**
- `/dashboard/developer/test-agent` - AI test agent
- `/dashboard/developer/schema` - Database schema editor
- `/dashboard/developer/api-tester` - API endpoint tester
- `/dashboard/developer/seed` - Database seeding
- `/dashboard/developer/automated-tests` - Test suite

**Importance:** 🟡 ISOLATED (developer-only)

**Access Control:**
```php
// AuthController.php:257
if ($payload['role'] !== ROLE_DEVELOPER) {
    return $this->error('Only developers can impersonate users', 403);
}
```

---

## 7️⃣ CROSS-PAGE IMPACT ANALYSIS

### 7.1 Shared Dependencies Map

```
                    ┌─────────────┐
                    │   schools   │
                    └──────┬──────┘
                           │
        ┌──────────────────┼──────────────────┐
        │                  │                  │
        ▼                  ▼                  ▼
   ┌─────────┐       ┌─────────┐       ┌─────────┐
   │ users   │       │ classes │       │ subjects│
   └────┬────┘       └────┬────┘       └────┬────┘
        │                 │                 │
   ┌────┴────┐           │                 │
   │         │           │                 │
   ▼         ▼           ▼                 ▼
students  teachers  ┌─────────┐      ┌─────────┐
   │         │      │timetable│      │  exams  │
   │         │      └─────────┘      └────┬────┘
   │         │                            │
   │         └────────────────────────────┤
   │                                      ▼
   │                               ┌─────────┐
   └──────────────────────────────▶│ grades  │
                                   └─────────┘
```

### 7.2 Cascade Impact Table

| If This Fails | Check These First | Downstream Impact |
|---------------|-------------------|-------------------|
| `users` table | Auth, all queries | System-wide failure |
| `schools` table | Multi-tenant queries | All school data |
| `students` table | Grades, Attendance, Invoices | Academic + Finance |
| `classes` table | Timetable, Exams, Attendance | Scheduling |
| `teachers` table | Classes, Timetable | Teaching features |
| Auth endpoint | Login, token refresh | All protected routes |
| API base URL | All API calls | Frontend data |

### 7.3 Data Integrity Constraints

```sql
-- Before deleting a student, check:
SELECT 
  'attendance' as type, COUNT(*) as count FROM attendance WHERE student_id = ?
  UNION ALL
  SELECT 'grades', COUNT(*) FROM grades WHERE student_id = ?
  UNION ALL
  SELECT 'invoices', COUNT(*) FROM invoices WHERE student_id = ?
  UNION ALL
  SELECT 'discipline', COUNT(*) FROM discipline_records WHERE student_id = ?;
```

---

## 8️⃣ MOCK DATA & FAKE SUCCESS DETECTION

### 8.1 Known Mock Data Locations

| Location | Type | Risk |
|----------|------|------|
| `api/database/seed.sql` | Seed data | Low (intentional) |
| `Test@123` password fallback | Auth bypass | 🔴 CRITICAL |
| Local development | Dev DB | Medium |

### 8.2 Test Mode Indicators

**Check for these in production:**
```javascript
// Frontend: Check for hardcoded data
const MOCK_DATA = []; // Should not exist

// Check API base URL
console.log(api.getBaseUrl()); // Should be production URL
```

```php
// Backend: Check for test bypasses
// AuthController.php:58-62 - MUST BE REMOVED
if (!$passwordValid && $password === 'Test@123') {
    $passwordValid = true; // SECURITY RISK
}
```

### 8.3 Real vs Mock Detection

| Check | Real Data | Mock Data |
|-------|-----------|-----------|
| Network tab shows API call | ✅ | ❌ |
| Response has database IDs | ✅ | ❌ |
| Data persists after refresh | ✅ | ❌ |
| Created_at timestamps realistic | ✅ | ❌ |
| Data appears in DB query | ✅ | ❌ |

### 8.4 How to Force Real API Usage

```javascript
// Ensure no mock interceptors
if (process.env.NODE_ENV === 'production') {
  // Verify API calls are real
  console.log('API Base:', API_BASE_URL);
}
```

---

## 9️⃣ ROOT CAUSE RESOLUTION TREES

### 9.1 "Page Shows Blank/White Screen"

```
Blank Page
    │
    ├── Check Browser Console for Errors
    │   ├── Yes → JavaScript Error
    │   │   ├── "Cannot read property" → Missing data check
    │   │   ├── "Module not found" → Import path wrong
    │   │   └── "Component not defined" → Export missing
    │   │
    │   └── No → Check Network Tab
    │       ├── API returning 401 → Token expired → Re-login
    │       ├── API returning 500 → Server error → Check PHP logs
    │       └── No requests → Component not mounted → Check routing
```

### 9.2 "Form Submits But Nothing Happens"

```
Form Submits, No Effect
    │
    ├── Check Network Tab
    │   ├── No request sent → onClick handler broken
    │   ├── Request pending → Server not responding
    │   ├── 200 but success:false → Validation failed
    │   └── 200 with success:true → UI not updating
    │       ├── State not mutating → Check setState
    │       └── Query not refetching → Invalidate query
```

### 9.3 "Login Fails with 'Invalid Credentials'"

```
Invalid Credentials
    │
    ├── Is email correct?
    │   └── Query: SELECT * FROM users WHERE email = ?
    │
    ├── Is user active?
    │   └── Check: status = 'active'
    │
    ├── Is password hash correct format?
    │   └── Check: starts with $argon2id$ or $2y$
    │
    ├── Does password_verify work?
    │   └── Test: password_verify('input', 'hash')
    │
    └── Is test fallback disabled?
        └── Check: AuthController.php:58-62 removed
```

### 9.4 "Data Disappears After Create"

```
Data Disappears
    │
    ├── Was it actually saved?
    │   └── Query: SELECT * FROM table ORDER BY id DESC LIMIT 1
    │       ├── Yes → UI cache stale → Invalidate query
    │       └── No → Transaction rolled back
    │           ├── Foreign key violation → Check constraints
    │           ├── Validation error → Check error response
    │           └── Permission error → Check user role
```

### 9.5 Error → File → Fix Lookup Table

| Error/Symptom | Files to Check | Table to Check | Likely Fix |
|---------------|----------------|----------------|------------|
| "No authorization header" | api.ts:76-79 | N/A | Check token in localStorage |
| "Invalid or expired token" | AuthMiddleware.php:23-27 | N/A | Token expired, re-login |
| "Route not found" | api/routes/api.php | N/A | Add route to api.php |
| "SQLSTATE[42S02]" | schema.sql | Check table exists | Run migration |
| "Duplicate entry" | Controller | Check UNIQUE constraints | Handle duplicate |
| "Foreign key constraint" | Controller | Check referenced row | Create parent first |
| "CORS error" | api.ts:6-13 | N/A | Check API base URL |
| 500 Internal Error | PHP error log | N/A | Check server logs |

---

## 🔟 DEBUG PLAYBOOK

### 10.1 Browser-Based Debugging

**Console Checks:**
```javascript
// Check auth token
localStorage.getItem('auth_token')

// Check API base
console.log(api.getBaseUrl())

// Force logout
localStorage.removeItem('auth_token')
window.location.reload()
```

**Network Tab Checks:**
1. Filter by "Fetch/XHR"
2. Click failed request
3. Check Request Headers (Authorization)
4. Check Response body (error message)
5. Check Response status code

### 10.2 API Manual Testing (cURL/Postman)

**Health Check:**
```bash
curl https://www.academixy.com/api/ping
# Expected: {"success":true,"message":"Pong","data":{"timestamp":"..."}}
```

**Login Test:**
```bash
curl -X POST https://www.academixy.com/api/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"admin@school.com","password":"password"}'
```

**Authenticated Request:**
```bash
TOKEN="your-jwt-token"
curl https://www.academixy.com/api/students \
  -H "Authorization: Bearer $TOKEN"
```

### 10.3 Database Direct Queries

```sql
-- Check if any data exists
SELECT 'users' as tbl, COUNT(*) FROM users
UNION ALL SELECT 'students', COUNT(*) FROM students
UNION ALL SELECT 'teachers', COUNT(*) FROM teachers;

-- Find user by email
SELECT id, email, status, 
       (SELECT role_name FROM roles r 
        JOIN user_roles ur ON r.id = ur.role_id 
        WHERE ur.user_id = u.id) as role
FROM users u WHERE email LIKE '%@%';

-- Check recent activity
SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 10;
```

### 10.4 Server Log Locations

| Log Type | Location |
|----------|----------|
| PHP Errors | `/var/log/php/error.log` or hosting panel |
| Apache Errors | `/var/log/apache2/error.log` |
| MySQL Errors | `/var/log/mysql/error.log` |
| Application | Custom logging in controllers |

### 10.5 Pre-Build Checks

```bash
# TypeScript compilation
npx tsc --noEmit

# Lint check
npm run lint

# Build test
npm run build

# Check for circular dependencies
npx madge --circular src/
```

---

## 1️⃣1️⃣ FINAL STATUS VERDICT

### 11.1 System Status Summary

| Component | Status | Confidence | Notes |
|-----------|--------|------------|-------|
| Frontend (React) | ✅ Functional | 85% | Minor UI issues possible |
| Backend (PHP API) | ⚠️ Partial | 70% | Security issues present |
| Database (MySQL) | ✅ Functional | 90% | Schema complete |
| Authentication | ⚠️ Critical Issues | 50% | Test password bypass active |
| Authorization | ⚠️ Partial | 60% | Missing role checks |
| Data Integrity | ✅ Functional | 80% | FKs implemented |

### 11.2 Production Readiness Checklist

- [ ] Remove test password fallback (AuthController.php:58-62)
- [ ] Externalize all credentials to environment variables
- [ ] Implement rate limiting on auth endpoints
- [ ] Add CSRF protection
- [ ] Enable HTTPS only
- [ ] Remove debug endpoints
- [ ] Implement proper error handling (no stack traces)
- [ ] Add request logging
- [ ] Set up monitoring/alerting
- [ ] Perform security audit

### 11.3 Known Risks Requiring Monitoring

1. **Preview/Production share database** - Any changes in preview affect production
2. **No backup automation visible** - Data loss risk
3. **No API versioning** - Breaking changes affect all clients
4. **No rate limiting** - DoS vulnerability
5. **Session not invalidated on password change** - Security gap

### 11.4 Confidence Rating

**Overall System Confidence: 65%**

**Justification:**
- Core functionality works as expected
- Critical security issues must be resolved before production
- Database schema is comprehensive and well-designed
- API contracts are consistent
- Frontend-backend integration is solid

### 11.5 Recommended Next Steps

1. **Immediate:** Fix security vulnerabilities (P0)
2. **Short-term:** Implement proper auth middleware on all protected routes
3. **Medium-term:** Add comprehensive error handling and logging
4. **Long-term:** Implement automated testing, CI/CD pipeline

---

## 📚 APPENDIX

### A. File Quick Reference

| Purpose | File Path |
|---------|-----------|
| Main React Entry | `src/main.tsx` |
| App Router | `src/App.tsx` |
| API Client | `src/lib/api.ts` |
| API Routes | `api/routes/api.php` |
| Auth Controller | `api/controllers/AuthController.php` |
| Auth Middleware | `api/middleware/AuthMiddleware.php` |
| DB Connection | `api/config/db.php` |
| DB Schema | `api/database/schema.sql` |

### B. Quick Diagnostic Commands

```bash
# Test API connectivity
curl -I https://www.academixy.com/api/ping

# Check PHP version
php -v

# Check MySQL connection
mysql -u user -p -e "SELECT 1"

# NPM build check
npm run build
```

### C. Contact Points

- **Application URL:** https://academixy.lovable.app
- **API Base:** https://www.academixy.com/api
- **Database:** sxndfomx_academixy @ localhost

---

**Document Version:** v1.0  
**Last Updated:** 2026-01-17  
**Maintainer:** Development Team  
**Review Cycle:** Update with every schema change
