# Multi-School User Architecture - Visual Summary

## 🎯 The Problem & Solution

```
┌─────────────────────────────────────────────────────────────┐
│  PROBLEM: Your System Today                                 │
│                                                              │
│  One Teacher → One School ONLY                              │
│  ❌ Can't work at multiple schools                          │
│  ❌ No school groups                                        │
│  ❌ Cross-school staff impossible                           │
│                                                              │
│  Database: users.school_id = 1 (ONLY ONE!)                 │
└─────────────────────────────────────────────────────────────┘

                           ⬇️ SOLUTION ⬇️

┌─────────────────────────────────────────────────────────────┐
│  SOLUTION: What You Get                                     │
│                                                              │
│  One Teacher → Multiple Schools ✅                          │
│  ✅ Teachers across multiple schools                        │
│  ✅ School groups (umbrellas)                               │
│  ✅ Cross-school staff fully supported                      │
│  ✅ Enterprise multi-site management                        │
│                                                              │
│  Database: user_school_access (Many-to-Many!)              │
└─────────────────────────────────────────────────────────────┘
```

---

## 📊 Database Architecture

### Layer 1: User-School Relationship

```
┌──────────────────────────────────────────────────────────────┐
│ user_school_access (NEW)                                    │
├──────────────────────────────────────────────────────────────┤
│ user_id │ school_id │ role_in_school │ is_primary           │
├─────────┼───────────┼────────────────┼──────────────────────┤
│   5     │     1     │   principal    │  TRUE ← Primary      │
│   5     │     2     │   teacher      │  FALSE               │
│   5     │     3     │   support_staff│  FALSE               │
│   8     │     1     │   teacher      │  TRUE ← Primary      │
│   8     │     2     │   teacher      │  FALSE               │
└─────────┴───────────┴────────────────┴──────────────────────┘

USER 5:  School 1 (Principal) 
         School 2 (Teacher)
         School 3 (Support Staff)

USER 8:  School 1 (Teacher)
         School 2 (Teacher)
```

### Layer 2: School Groups

```
┌──────────────────────────────────────────────────────────────┐
│ school_groups (NEW)                                          │
├──────────────────────────────────────────────────────────────┤
│ id  │ name                  │ code    │ status              │
├─────┼───────────────────────┼─────────┼────────────────────┤
│  1  │ Metro Education       │ MEG001  │ active             │
│  2  │ Regional Schools      │ RS001   │ active             │
│  3  │ International Schools │ ISC001  │ active             │
└─────┴───────────────────────┴─────────┴────────────────────┘
```

### Layer 3: School-Group Mapping

```
┌──────────────────────────────────────────────────────────────┐
│ school_group_members (NEW)                                  │
├──────────────────────────────────────────────────────────────┤
│ group_id │ school_id │ is_headquarters                       │
├──────────┼───────────┼────────────────────────────────────────┤
│    1     │    101    │  TRUE  ← HQ                           │
│    1     │    102    │  FALSE ← Branch 1                     │
│    1     │    103    │  FALSE ← Branch 2                     │
│    2     │    201    │  TRUE  ← HQ                           │
│    2     │    202    │  FALSE ← Branch                       │
└──────────┴───────────┴────────────────────────────────────────┘

GROUP 1 (Metro Edu):     Schools: 101, 102, 103
GROUP 2 (Regional):      Schools: 201, 202
```

### Layer 4: Group Administration

```
┌──────────────────────────────────────────────────────────────┐
│ school_group_users (NEW)                                     │
├──────────────────────────────────────────────────────────────┤
│ user_id │ group_id │ group_role │ can_manage_schools        │
├─────────┼──────────┼────────────┼──────────────────────────┤
│   10    │    1     │ group_admin│ TRUE                     │
│   11    │    1     │ manager    │ FALSE                    │
│   20    │    2     │ group_admin│ TRUE                     │
└─────────┴──────────┴────────────┴──────────────────────────┘

USER 10: Group Admin for GROUP 1 (Metro Education)
         Can manage: School 101, 102, 103
         
USER 20: Group Admin for GROUP 2 (Regional Schools)
         Can manage: School 201, 202
```

---

## 🏢 Real-World Organization

```
┌─────────────────────────────────────────────────────────────────┐
│                    METRO EDUCATION GROUP                        │
│  (Single Organization with Multiple Campuses)                  │
├─────────────────────────────────────────────────────────────────┤
│                                                                  │
│  ┌──────────────────────────────────────────────────────────┐  │
│  │ 🏆 Group Admin: David (can_manage_schools: true)       │  │
│  │    └─ Can manage all 3 schools, staff, finances        │  │
│  └──────────────────────────────────────────────────────────┘  │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🏫 SCHOOL A (HQ)                                        │   │
│  │   - Principal: Maria (Full Access)                     │   │
│  │   - Teachers: [10 teachers]                            │   │
│  │   - Students: 500                                      │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🏫 SCHOOL B (Branch 1)                                 │   │
│  │   - Principal: James (Full Access)                     │   │
│  │   - Teachers: [8 teachers]                             │   │
│  │   - Students: 350                                      │   │
│  │   - Cross-School Staff: Sarah (Teacher) 🔗            │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                  │
│  ┌─────────────────────────────────────────────────────────┐   │
│  │ 🏫 SCHOOL C (Branch 2)                                 │   │
│  │   - Principal: Lisa (Full Access)                      │   │
│  │   - Teachers: [7 teachers]                             │   │
│  │   - Students: 280                                      │   │
│  │   - Cross-School Staff: Sarah (Teacher) 🔗            │   │
│  └─────────────────────────────────────────────────────────┘   │
│                                                                  │
│  📊 Consolidated Dashboard:                                     │
│     • Total Students: 1,130                                     │
│     • Total Staff: 25 (some cross-school)                      │
│     • Cross-School Reports Available                            │
│                                                                  │
└─────────────────────────────────────────────────────────────────┘

Sarah (Cross-School Teacher):
├── School B: Teacher (Primary)
└── School C: Teacher (Secondary)
   → Single account, can access both schools
   → Dashboard shows students from both schools
   → Can submit grades in both schools
```

---

## 🔄 How It Works

### User Login Flow

```
1️⃣  User logs in
    └─> INSERT into audit_logs

2️⃣  System checks user_school_access
    └─> SELECT * FROM user_school_access 
        WHERE user_id = ? 
        └─> RESULT: [School 1, School 2, School 3]

3️⃣  System sets primary school
    └─> SELECT * FROM user_school_access 
        WHERE user_id = ? AND is_primary = TRUE
        └─> RESULT: School 1

4️⃣  Response to client
    └─> {
          user: {...},
          primary_school: {School 1 info},
          accessible_schools: [{School 1}, {School 2}, {School 3}],
          token: "..."
        }

5️⃣  Frontend stores in localStorage
    └─> accessible_schools
    └─> currentSchool (School 1 by default)

6️⃣  User sees School Switcher
    └─> Dropdown showing: School 1, School 2, School 3
        Currently viewing: School 1
```

### Access Control Flow

```
User requests: GET /api/students?school_id=2

↓

API checks: Does user have access to school_id=2?

↓

Query: SELECT * FROM user_school_access 
       WHERE user_id = 5 AND school_id = 2 
       AND access_expires_at IS NULL

↓

✅ YES → Proceed with request
❌ NO  → Return 403 Forbidden

↓

Fetch students: SELECT * FROM students 
                WHERE school_id = 2
```

---

## 📱 Frontend Architecture

### School Switcher Component

```
┌─────────────────────────────┐
│ SCHOOL SWITCHER             │
├─────────────────────────────┤
│                             │
│ Current School:             │
│ ┌─────────────────────────┐ │
│ │ School A ▼              │ │  ← Dropdown
│ └─────────────────────────┘ │
│                             │
│ Available Schools:          │
│ • School A (Primary)        │
│ • School B                  │
│ • School C                  │
│                             │
└─────────────────────────────┘

When changed:
1. Update localStorage
2. Update currentSchool state
3. Refresh data from API
4. Display School B dashboard
```

### Dashboard View

```
┌───────────────────────────────────────────────────┐
│  📊 Academixy Dashboard                          │
├───────────────────────────────────────────────────┤
│                                                   │
│  [School Switcher ▼] School A                   │
│                                                   │
│  ┌─────────────────┬─────────────────┐          │
│  │ Students: 500   │ Teachers: 10     │          │
│  └─────────────────┴─────────────────┘          │
│                                                   │
│  ┌─────────────────┬─────────────────┐          │
│  │ Classes: 20     │ Attendance: 95%  │          │
│  └─────────────────┴─────────────────┘          │
│                                                   │
│  📋 Recent Activities                            │
│  • Class schedule updated                        │
│  • 5 new students enrolled                       │
│  • 3 assignments graded                          │
│                                                   │
└───────────────────────────────────────────────────┘

When user switches to School B:
→ All data refreshes to show School B metrics
→ Top nav updates to "School B"
→ Sidebar updates to show School B menu items
```

---

## 🔐 Access Control Matrix

```
┌──────────────────┬──────────────────────────────────────────┐
│ User Role        │ Permissions by School Access            │
├──────────────────┼──────────────────────────────────────────┤
│                  │                                          │
│ TEACHER          │ School A: View/Edit                     │
│ (Primary)        │ School B: View/Edit                     │
│                  │ School C: View Only                     │
│                  │                                          │
│ PRINCIPAL        │ School A: Full                          │
│ (HQ)             │ School B: Full                          │
│                  │ School C: Full                          │
│                  │                                          │
│ GROUP ADMIN      │ ALL Schools in Group: Full              │
│                  │ Group Management: Full                  │
│                  │ Financial Reports: Full                 │
│                  │                                          │
│ PARENT           │ Child's School: View Only               │
│                  │ (Cannot access other schools)           │
│                  │                                          │
│ STUDENT          │ Own School: View Only                   │
│                  │ (Cannot access other schools)           │
│                  │                                          │
└──────────────────┴──────────────────────────────────────────┘
```

---

## 📊 Data Query Examples

### Find User's Schools

```sql
SELECT s.id, s.name, usa.role_in_school, usa.is_primary
FROM user_school_access usa
JOIN schools s ON usa.school_id = s.id
WHERE usa.user_id = 5
ORDER BY usa.is_primary DESC;

RESULT:
┌────┬───────────┬────────────────┬────────────┐
│ id │ name      │ role_in_school │ is_primary │
├────┼───────────┼────────────────┼────────────┤
│ 1  │ School A  │ principal      │ 1          │
│ 2  │ School B  │ teacher        │ 0          │
│ 3  │ School C  │ support_staff  │ 0          │
└────┴───────────┴────────────────┴────────────┘
```

### Find School Users by Role

```sql
SELECT u.id, u.email, usa.role_in_school
FROM user_school_access usa
JOIN users u ON usa.user_id = u.id
WHERE usa.school_id = 1 
  AND usa.role_in_school = 'teacher';

RESULT:
┌────┬──────────────────┬────────────────┐
│ id │ email            │ role_in_school │
├────┼──────────────────┼────────────────┤
│ 2  │ john@school.edu  │ teacher        │
│ 3  │ jane@school.edu  │ teacher        │
│ 5  │ sarah@school.edu │ teacher        │
└────┴──────────────────┴────────────────┘
```

### Find Group Structure

```sql
SELECT s.id, s.name, COUNT(usa.id) as users
FROM school_group_members sgm
JOIN schools s ON sgm.school_id = s.id
LEFT JOIN user_school_access usa ON s.id = usa.school_id
WHERE sgm.school_group_id = 1
GROUP BY s.id;

RESULT:
┌────┬────────────┬───────┐
│ id │ name       │ users │
├────┼────────────┼───────┤
│ 1  │ School A   │ 25    │
│ 2  │ School B   │ 18    │
│ 3  │ School C   │ 15    │
└────┴────────────┴───────┘
```

---

## ⚙️ Key Methods

### Service Layer

```php
// Add user to school
$service->addUserToSchool(
    userId: 5,
    schoolId: 1,
    roleInSchool: 'principal',
    isPrimary: true,
    accessLevel: 'full'
);

// Get all schools for user
$schools = $service->getUserSchools(5);
// Returns: Array of schools with roles and access levels

// Check access
if ($service->userHasSchoolAccess(5, 1)) {
    // User 5 can access school 1
}

// Create school group
$group = $service->createSchoolGroup([
    'name' => 'Metro Education',
    'code' => 'MEG001'
]);

// Add schools to group
$service->addSchoolToGroup(
    groupId: 1,
    schoolId: 101,
    isHeadquarters: true
);

// Add group admin
$service->addUserToGroup(
    userId: 10,
    groupId: 1,
    groupRole: 'group_admin',
    canManageSchools: true,
    canManageUsers: true
);
```

---

## 📈 System Capacity

```
Scalability Estimates:

Concurrent Users:        10,000+
Schools per Group:       100+
Groups:                  50+
Users per School:        500+
Schools per User:        10+

Query Performance:       <100ms
Disk Space:             ~50MB (for 1M records)
Memory Usage:           Minimal (with caching)
```

---

## ✅ Complete Checklist

```
Database:
□ Tables created
□ Indexes added
□ Foreign keys set up
□ Sample data loaded

Backend:
□ Service file copied
□ Controller file copied
□ Routes added
□ Access control implemented

Frontend:
□ School switcher component
□ Dashboard updated
□ Data binding for school
□ UI tested

Testing:
□ Unit tests pass
□ Integration tests pass
□ API tests pass
□ UI tests pass

Deployment:
□ Backup taken
□ Migration run
□ Code deployed
□ Services restarted
□ Smoke tests pass
```

---

## 🎓 Quick Learning Path

**5-Minute Overview**: This file  
**15-Minute Summary**: MULTI_SCHOOL_SOLUTION_SUMMARY.md  
**30-Minute Deep Dive**: MULTI_SCHOOL_QUICK_REFERENCE.md  
**1-Hour Technical**: MULTI_SCHOOL_USER_ARCHITECTURE.md  
**2-Hour Implementation**: MULTI_SCHOOL_IMPLEMENTATION_GUIDE.md  

---

**Status**: ✅ Complete and Ready  
**Version**: 1.0  
**Date**: January 18, 2026
