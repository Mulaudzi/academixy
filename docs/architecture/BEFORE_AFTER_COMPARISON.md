# Before & After: Multi-School User Architecture

## Current System vs. New System

---

## BEFORE: Single-School Only

### Database Structure
```sql
-- Users tied to ONE school
users TABLE:
┌────┬────────────┬──────────────┬───────────────────┐
│ id │ email      │ first_name   │ school_id (FK)    │
├────┼────────────┼──────────────┼───────────────────┤
│ 1  │ john@...   │ John         │ 1 (School A only) │
│ 2  │ jane@...   │ Jane         │ 2 (School B only) │
│ 3  │ sarah@...  │ Sarah        │ 1 (School A only) │
└────┴────────────┴──────────────┴───────────────────┘

LIMITATION: school_id column accepts only ONE value per user
```

### User Scenarios (Not Possible)
❌ Teacher at 2 schools  
❌ Principal managing 3 branches  
❌ Staff across multiple campuses  
❌ Itinerant special education staff  

### Typical Query
```sql
-- Get all students in a school
SELECT * FROM students WHERE school_id = 1;

-- Get user's school
SELECT school_id FROM users WHERE id = 1;
```

### Access Control (Simple)
```php
// User belongs to ONE school
$userSchool = $user['school_id'];  // = 1
if ($requestedSchool != $userSchool) {
    deny_access(); // Can only access their one school
}
```

---

## AFTER: Multi-School System

### Database Structure

#### Layer 1: User-School Relationship (Many-to-Many)
```sql
user_school_access TABLE:
┌────┬─────────┬───────────┬───────────────────┬─────────────┐
│ id │ user_id │ school_id │ role_in_school    │ is_primary  │
├────┼─────────┼───────────┼───────────────────┼─────────────┤
│ 1  │ 1       │ 1         │ principal         │ 1 (TRUE)    │
│ 2  │ 1       │ 2         │ teacher           │ 0 (FALSE)   │
│ 3  │ 1       │ 3         │ support_staff     │ 0 (FALSE)   │
│ 4  │ 2       │ 2         │ admin             │ 1 (TRUE)    │
│ 5  │ 3       │ 1         │ teacher           │ 1 (TRUE)    │
└────┴─────────┴───────────┴───────────────────┴─────────────┘

✅ SOLUTION: Many-to-many relationship allows ONE user → MULTIPLE schools
```

#### Layer 2: School Groups
```sql
school_groups TABLE:
┌────┬─────────────────────┬────────┬────────────────────┐
│ id │ name                │ code   │ subscription_tier  │
├────┼─────────────────────┼────────┼────────────────────┤
│ 1  │ Metro Education     │ MEG001 │ legacy             │
│ 2  │ Regional Schools    │ RS001  │ prestige           │
└────┴─────────────────────┴────────┴────────────────────┘
```

#### Layer 3: Linking Schools to Groups
```sql
school_group_members TABLE:
┌────┬──────────────────┬───────────┬──────────────────┐
│ id │ school_group_id  │ school_id │ is_headquarters  │
├────┼──────────────────┼───────────┼──────────────────┤
│ 1  │ 1 (MEG)          │ 1         │ 1 (HQ)           │
│ 2  │ 1 (MEG)          │ 2         │ 0                │
│ 3  │ 1 (MEG)          │ 3         │ 0                │
└────┴──────────────────┴───────────┴──────────────────┘
```

#### Layer 4: Group Administrators
```sql
school_group_users TABLE:
┌────┬─────────┬──────────────────┬──────────────┐
│ id │ user_id │ school_group_id  │ group_role   │
├────┼─────────┼──────────────────┼──────────────┤
│ 1  │ 10      │ 1                │ group_admin  │
│ 2  │ 11      │ 1                │ manager      │
└────┴─────────┴──────────────────┴──────────────┘
```

### User Scenarios (NOW POSSIBLE)

✅ **Teacher at 2 Schools**
```
Teacher John:
├── School A (Primary, Mathematics, Edit Access)
└── School B (Secondary, Mathematics, View Access)
```

✅ **Principal Managing Multiple Branches**
```
Principal Maria:
├── School A (Branch 1, Primary, Full Access)
├── School B (Branch 2, Secondary, Full Access)
└── School C (Branch 3, Secondary, Full Access)
└── All under "Northern District Schools" group
```

✅ **Staff Across Multiple Campuses**
```
Special Ed Teacher Sarah:
├── Elementary School (Pull-out, Edit)
├── Middle School (Inclusion, View)
└── High School (Transition, View)
└── All in same "Regional Special Services" group
```

✅ **Group Administrator**
```
Group Director David:
└── Manages entire "Metro Education Group"
    ├── Can see all 3 schools
    ├── Can manage all staff
    ├── Can view consolidated financials
    └── Can run cross-school reports
```

---

## Comparison Table

| Feature | BEFORE | AFTER |
|---------|--------|-------|
| **Users per School** | Multiple ✓ | Multiple ✓ |
| **Schools per User** | 1 ✗ | Many ✓ |
| **Different Roles per School** | N/A | Yes ✓ |
| **Primary School** | N/A | Yes ✓ |
| **School Groups** | No | Yes ✓ |
| **Group Admins** | No | Yes ✓ |
| **Access Expiry** | No | Yes ✓ |
| **Permission Levels** | Basic | Fine-grained ✓ |
| **Cross-School Reporting** | Limited | Full ✓ |
| **Backward Compatible** | N/A | Yes ✓ |

---

## Query Comparison

### Get All Schools for a User

**BEFORE:**
```sql
SELECT school_id FROM users WHERE id = 1;
-- Result: 1 (Only ONE school)
```

**AFTER:**
```sql
SELECT s.id, s.name, usa.role_in_school
FROM user_school_access usa
JOIN schools s ON usa.school_id = s.id
WHERE usa.user_id = 1;
-- Result:
-- | id | name      | role_in_school |
-- | 1  | School A  | principal      |
-- | 2  | School B  | teacher        |
-- | 3  | School C  | support_staff  |
```

### Get All Users in a School

**BEFORE:**
```sql
SELECT * FROM users WHERE school_id = 1;
-- Gets all users assigned to School 1
```

**AFTER:**
```sql
SELECT u.*, usa.role_in_school
FROM user_school_access usa
JOIN users u ON usa.user_id = u.id
WHERE usa.school_id = 1;
-- Same result, but now user can be in multiple schools
```

### Get All Schools in a Group

**BEFORE:**
```sql
-- NOT POSSIBLE (no groups exist)
```

**AFTER:**
```sql
SELECT s.* FROM school_group_members sgm
JOIN schools s ON sgm.school_id = s.id
WHERE sgm.school_group_id = 1;
-- Result: All schools in "Metro Education Group"
```

### Get Group Administrators

**BEFORE:**
```sql
-- NOT POSSIBLE (no groups exist)
```

**AFTER:**
```sql
SELECT u.* FROM school_group_users sgu
JOIN users u ON sgu.user_id = u.id
WHERE sgu.school_group_id = 1;
-- Result: All admins managing the group
```

---

## Code Changes Required

### Authentication Response

**BEFORE:**
```php
return [
    'user' => $user,
    'school_id' => $user['school_id'],  // Just ONE school
    'token' => $token
];
```

**AFTER:**
```php
$service = new MultiSchoolUserService();
return [
    'user' => $user,
    'accessible_schools' => $service->getUserSchools($user['id']),
    'primary_school' => $service->getUserPrimarySchool($user['id']),
    'token' => $token
];
```

### Access Control

**BEFORE:**
```php
$userSchool = $user['school_id'];
if ($requestedSchool != $userSchool) {
    deny_access();
}
```

**AFTER:**
```php
$service = new MultiSchoolUserService();
if (!$service->userHasSchoolAccess($user['id'], $requestedSchool)) {
    deny_access();
}
```

### Fetching User's Data

**BEFORE:**
```php
$schoolId = $user['school_id'];
$students = Student::where('school_id', $schoolId)->get();
```

**AFTER:**
```php
$accessibleSchools = $service->getUserSchools($user['id']);
foreach ($accessibleSchools as $school) {
    $students = Student::where('school_id', $school['id'])->get();
    // Process students from each school
}
```

---

## Frontend Impact

### Navigation/UI

**BEFORE:**
```
Dashboard
├── Students
├── Teachers
└── Reports
```

**AFTER:**
```
Dashboard
├── [School Switcher Dropdown]
│   └── School A (Primary)
│   └── School B
│   └── School C
├── Students (from selected school)
├── Teachers (from selected school)
└── Reports (selected school or all)
```

### Component Tree

**BEFORE:**
```
App
└── Dashboard (school_id hardcoded)
    ├── StudentList
    ├── TeacherList
    └── Reports
```

**AFTER:**
```
App
└── Dashboard
    ├── SchoolSwitcher (NEW)
    ├── StudentList (uses current school)
    ├── TeacherList (uses current school)
    └── Reports (cross-school capable)
```

---

## Data Migration

### One-Time Migration

```sql
-- Migrate existing users to new system
INSERT INTO user_school_access 
(user_id, school_id, role_in_school, is_primary, access_level)
SELECT 
    id, 
    school_id, 
    'admin',           -- Assume admin role
    TRUE,              -- Make it primary
    'full'             -- Full access
FROM users
WHERE school_id IS NOT NULL;
```

---

## Deployment Strategy

### Option 1: Gradual (Recommended for Production)
```
Week 1: Database changes (migration runs)
Week 2: Backend deployment (service + controller)
Week 3: Frontend deployment (UI updates)
Week 4: Testing with pilot schools
Week 5: Full rollout
```

### Option 2: Big Bang (For New Systems)
```
Deploy everything at once:
- Database migration
- Service + Controller
- Frontend components
- Documentation
```

---

## Performance Impact

### Query Performance
| Query | BEFORE | AFTER |
|-------|--------|-------|
| Get user's schools | O(1) | O(n schools) |
| Get school users | O(n users) | O(n users) |
| Get group schools | N/A | O(n schools) |
| Get user access | Simple | Indexed |

### Database Size
- **New Tables**: ~50KB for typical setup
- **New Indexes**: ~30KB
- **Total Overhead**: Minimal (~0.1%)

### Caching Recommendations
```php
// Cache user's accessible schools (5 min TTL)
$schools = cache()->remember(
    "user_schools_{$userId}",
    now()->addMinutes(5),
    fn() => $service->getUserSchools($userId)
);
```

---

## Rollback Plan

If issues arise, the old system still works:
```sql
-- Old single-school queries still functional
SELECT * FROM users WHERE school_id = 1;

-- Can run both old and new systems in parallel
-- During transition period
```

---

## Summary of Changes

### Database
- ✅ 4 new tables
- ✅ Many-to-many relationship
- ✅ Group management
- ✅ Backward compatible

### Backend  
- ✅ New service class
- ✅ New controller
- ✅ Updated middleware
- ✅ New API endpoints

### Frontend
- ✅ School switcher component
- ✅ Updated dashboard
- ✅ Multi-school awareness
- ✅ Dynamic UI

### Documentation
- ✅ Architecture guide
- ✅ Quick reference
- ✅ Implementation guide
- ✅ This comparison

---

**Total Implementation Time**: 2-4 weeks  
**Complexity Level**: Medium  
**Risk Level**: Low (backward compatible)  
**Business Impact**: High (enables multi-site operations)
