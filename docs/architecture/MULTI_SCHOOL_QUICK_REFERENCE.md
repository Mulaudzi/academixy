# Multi-School User Connection - Quick Reference

## Current System (Single School)

```
User Table:
┌────────────────────────────────────────┐
│ id │ email │ first_name │ school_id   │
├────┼───────┼────────────┼─────────────┤
│ 1  │ john  │ John       │ 1 (School A)│  ← Can only access ONE school
│ 2  │ jane  │ Jane       │ 2 (School B)│
└────────────────────────────────────────┘

Limitation: school_id column only holds ONE school reference
```

## New System (Multi-School)

```
User Table (unchanged):
┌────────────────────────┐
│ id │ email │ first_name │
├────┼───────┼────────────┤
│ 1  │ john  │ John       │
│ 2  │ jane  │ Jane       │
└────────────────────────┘
         ↓ (FK)
         
user_school_access (NEW):
┌──────────────────────────────────────────────────────────┐
│ id │ user_id │ school_id │ role_in_school │ is_primary  │
├────┼─────────┼───────────┼────────────────┼─────────────┤
│ 1  │ 1       │ 1         │ principal      │ TRUE        │
│ 2  │ 1       │ 2         │ teacher        │ FALSE       │  ← Same user, multiple schools!
│ 3  │ 2       │ 2         │ admin          │ TRUE        │
│ 4  │ 2       │ 3         │ support_staff  │ FALSE       │
└──────────────────────────────────────────────────────────┘

Result: Users can have multiple school assignments with different roles
```

## Three-Layer Architecture

### Layer 1: Individual School Access
**What**: One user → Multiple schools

```
User John
├── School A (Primary, Principal, Full Access)
├── School B (Secondary, Teacher, Edit Access)
└── School C (Optional, Support Staff, View Access)

Query: SELECT * FROM user_school_access WHERE user_id = 1;
Returns: All schools John can access
```

### Layer 2: School Groups
**What**: Multiple schools under one umbrella organization

```
Metro Education Group (school_group_id: 1)
├── School A (HQ)
│   ├── Principal John
│   ├── Teacher Sarah
│   └── Staff Mike
├── School B (Branch 1)
│   ├── Principal James
│   ├── Teacher Emma
│   └── Staff Tom
└── School C (Branch 2)
    ├── Principal Lisa
    ├── Teacher David
    └── Staff Kate

Query: SELECT * FROM school_group_members WHERE school_group_id = 1;
Returns: [School A, School B, School C]
```

### Layer 3: Group Administration
**What**: Group admins manage ALL schools in the group

```
Metro Education Group
│
├─ Group Admin (user_id: 100)
│  └── Permissions:
│      ├── can_manage_schools: TRUE
│      ├── can_manage_users: TRUE
│      └── can_view_financials: TRUE
│
├─ School A Admin (user_id: 101)
│  └── Only manages School A
│
└─ Finance Manager (user_id: 105)
   └── Can view financial data across all group schools
```

## Real-World Examples

### Example 1: International School Chain

```
🌍 Global Schools International (Group)
   │
   ├─ 🏫 Dubai Campus
   │  ├─ Principal: Ahmed
   │  ├─ Vice Principal: Sarah (also teaches at Abu Dhabi)
   │  └─ Teachers: [10 teachers]
   │
   ├─ 🏫 Abu Dhabi Campus
   │  ├─ Principal: Fatima
   │  ├─ Vice Principal: Sarah (also teaches at Dubai)
   │  └─ Teachers: [10 teachers]
   │
   └─ 🏫 Riyadh Campus
      ├─ Principal: Mohammed
      ├─ Vice Principal: Omar
      └─ Teachers: [10 teachers]

Group Administrator: David
└── Can manage all 3 schools, users, and view consolidated reports

Sarah's Access:
├── Dubai: Vice Principal, Full Access
└── Abu Dhabi: Teacher, Edit Access
```

### Example 2: Regional Education District

```
📍 Southern Region Education District (Group)
   │
   ├─ High School 1 (2000 students)
   │  └── Admin: Tom
   │
   ├─ High School 2 (1800 students)
   │  └── Admin: Lisa
   │
   ├─ Elementary School 1 (600 students)
   │  └── Admin: James
   │
   └─ Elementary School 2 (700 students)
      └── Admin: Maria

District Superintendent: Dr. Wilson
└── Views all 4 schools, manages admins, sees consolidated metrics

Itinerant Teachers:
├── Teacher A: Elementary 1 + Elementary 2 (Music)
└── Teacher B: High School 1 + High School 2 (Special Ed)
```

## Database Query Examples

### Find all users in a school

```sql
SELECT u.id, u.email, u.first_name, usa.role_in_school
FROM users u
JOIN user_school_access usa ON u.id = usa.user_id
WHERE usa.school_id = 1
ORDER BY usa.is_primary DESC;
```

### Find all schools a user can access

```sql
SELECT s.id, s.name, usa.role_in_school, usa.is_primary
FROM users u
JOIN user_school_access usa ON u.id = usa.user_id
JOIN schools s ON usa.school_id = s.id
WHERE u.id = 1
ORDER BY usa.is_primary DESC;
```

### Find all schools in a group

```sql
SELECT s.id, s.name, COUNT(usa.id) as user_count
FROM school_group_members sgm
JOIN schools s ON sgm.school_id = s.id
LEFT JOIN user_school_access usa ON s.id = usa.school_id
WHERE sgm.school_group_id = 1
GROUP BY s.id;
```

### Find users with access to multiple schools

```sql
SELECT u.id, u.email, COUNT(usa.school_id) as school_count
FROM users u
JOIN user_school_access usa ON u.id = usa.user_id
GROUP BY u.id
HAVING school_count > 1;
```

## Setting Up Multi-School Access

### Step 1: Create School Group

```php
$service = new MultiSchoolUserService();

$group = $service->createSchoolGroup([
    'name' => 'Northern Region Schools',
    'code' => 'NRS001',
    'contact_email' => 'admin@northregion.edu'
]);

// Returns: { success: true, group_id: 1 }
```

### Step 2: Add Schools to Group

```php
$service->addSchoolToGroup(1, 1, isHeadquarters: true);  // School A
$service->addSchoolToGroup(1, 2, isHeadquarters: false); // School B
$service->addSchoolToGroup(1, 3, isHeadquarters: false); // School C
```

### Step 3: Add Users to Schools

```php
// Principal of School A
$service->addUserToSchool(5, 1, 'principal', isPrimary: true, 'full');

// Same person: Teacher at School B
$service->addUserToSchool(5, 2, 'teacher', isPrimary: false, 'edit');

// Same person: Support Staff at School C
$service->addUserToSchool(5, 3, 'support_staff', isPrimary: false, 'view');
```

### Step 4: Add Group Administrator

```php
$service->addUserToGroup(
    userId: 10,
    groupId: 1,
    groupRole: 'group_admin',
    canManageSchools: true,
    canManageUsers: true,
    canViewFinancials: true
);
```

### Step 5: Verify Access

```php
// Check if John can access School B
$hasAccess = $service->userHasSchoolAccess(5, 2); // true

// Get all schools John can access
$schools = $service->getUserSchools(5);
// [
//   { id: 1, name: 'School A', role_in_school: 'principal', is_primary: true },
//   { id: 2, name: 'School B', role_in_school: 'teacher', is_primary: false },
//   { id: 3, name: 'School C', role_in_school: 'support_staff', is_primary: false }
// ]
```

## Key Advantages

✅ **One user, multiple schools** - No need to create duplicate accounts
✅ **Role-based access** - Different roles in different schools
✅ **Umbrella organization** - Group schools logically
✅ **Consolidated reporting** - View metrics across schools
✅ **Access expiry** - Automatic access termination
✅ **Permission levels** - Fine-grained access control (view, edit, full)
✅ **Audit trail** - Track all access changes

## Migration Path

### From Old System:

```sql
-- Existing users with single school
-- users.school_id = 1

-- To new system:
INSERT INTO user_school_access (user_id, school_id, role_in_school, is_primary, access_level)
SELECT id, school_id, 'admin', TRUE, 'full'
FROM users
WHERE school_id IS NOT NULL;

-- Result: All existing users now in user_school_access with primary school set
```

## Key Tables Reference

| Table | Purpose | Key Fields |
|-------|---------|-----------|
| `users` | User accounts | id, email, password |
| `schools` | Individual schools | id, name, school_group_id |
| `user_school_access` | User-School mapping | user_id, school_id, role_in_school, is_primary |
| `school_groups` | Umbrella organizations | id, name, code, subscription_tier |
| `school_group_members` | School-Group mapping | school_group_id, school_id, is_headquarters |
| `school_group_users` | Group admin assignments | user_id, school_group_id, group_role |

---

**Status**: ✅ Ready for Implementation  
**Compatibility**: Backward compatible with existing single-school system  
**Performance**: Indexed on all foreign keys and primary columns
