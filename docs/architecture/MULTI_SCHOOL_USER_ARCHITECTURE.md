# Multi-School User Access Architecture

## Overview

This document explains how users can be connected to multiple schools and how school groups (umbrellas) organize multiple schools with shared administrators.

## Database Schema

### Three Layers of Organization:

```
┌─────────────────────────────────────────────────────────────┐
│           SCHOOL GROUPS (Umbrella Organization)             │
│  e.g., "Metro Education Group", "International Schools Inc" │
└─────────────────────────────────────────────────────────────┘
                    │
        ┌───────────┼───────────┐
        │           │           │
    ┌───▼──┐    ┌───▼──┐   ┌───▼──┐
    │ HQ   │    │School│   │School│
    │School│    │  B   │   │  C   │
    └───┬──┘    └───┬──┘   └───┬──┘
        │           │           │
    ┌───▼───────────▼───────────▼──┐
    │      GROUP ADMINISTRATORS     │
    │  (Group Admins, Managers)     │
    │  Can manage all schools       │
    └──────────────────────────────┘
        │
    ┌───▼───────────────────────────┐
    │   SCHOOL-LEVEL USERS          │
    │  (Teachers, Admins, Staff)    │
    │  Can manage specific schools  │
    └───────────────────────────────┘
```

## Core Tables

### 1. `user_school_access` (Many-to-Many)
Links users to schools with specific roles and permissions.

```sql
CREATE TABLE user_school_access (
    id INT PRIMARY KEY,
    user_id INT,              -- Foreign key to users
    school_id INT,            -- Foreign key to schools
    role_in_school ENUM(...), -- teacher, admin, principal, etc.
    is_primary BOOLEAN,       -- User's default school
    access_level ENUM(...),   -- view, edit, full
    access_expires_at TIMESTAMP NULL,  -- Optional expiry
    UNIQUE (user_id, school_id)
);
```

### 2. `school_groups` (Umbrella Organization)
Represents a parent organization that manages multiple schools.

```sql
CREATE TABLE school_groups (
    id INT PRIMARY KEY,
    name VARCHAR(255),        -- "Metro Education Group"
    code VARCHAR(50) UNIQUE,  -- "MEG001"
    parent_organization_id INT, -- For nested groups
    headquarters_school_id INT, -- Main school
    subscription_tier ENUM(...),-- essential, prestige, legacy
    status ENUM(...),         -- active, inactive
    settings JSON
);
```

### 3. `school_group_members` (School ↔ Group)
Links schools to groups.

```sql
CREATE TABLE school_group_members (
    id INT PRIMARY KEY,
    school_group_id INT,
    school_id INT,
    is_headquarters BOOLEAN,
    UNIQUE (school_group_id, school_id)
);
```

### 4. `school_group_users` (Group-Level Admins)
Links users to school groups for management purposes.

```sql
CREATE TABLE school_group_users (
    id INT PRIMARY KEY,
    user_id INT,
    school_group_id INT,
    group_role ENUM('group_admin', 'group_manager', ...),
    can_manage_schools BOOLEAN,
    can_manage_users BOOLEAN,
    can_view_financials BOOLEAN,
    UNIQUE (user_id, school_group_id)
);
```

## Implementation Scenarios

### Scenario 1: Single User with Multiple School Access

**Requirement**: A teacher/principal works across multiple schools in the same organization

```php
// Teacher works at School A (primary) and School B
$service = new MultiSchoolUserService();

// Add user to School A as principal (primary)
$service->addUserToSchool(
    userId: 5,
    schoolId: 1,
    roleInSchool: 'principal',
    isPrimary: true,
    accessLevel: 'full'
);

// Add user to School B as teacher
$service->addUserToSchool(
    userId: 5,
    schoolId: 2,
    roleInSchool: 'teacher',
    isPrimary: false,
    accessLevel: 'edit'
);

// Get all schools this user can access
$schools = $service->getUserSchools(5);
// Returns:
// [
//   { id: 1, name: "School A", role_in_school: "principal", is_primary: true, access_level: "full" },
//   { id: 2, name: "School B", role_in_school: "teacher", is_primary: false, access_level: "edit" }
// ]
```

### Scenario 2: School Group with Multiple Member Schools

**Requirement**: "Metro Education Group" has 3 schools (HQ + 2 branches)

```php
// Step 1: Create school group
$groupResult = $service->createSchoolGroup([
    'name' => 'Metro Education Group',
    'code' => 'MEG001',
    'description' => 'Multi-campus education network',
    'contact_email' => 'admin@metroedu.com',
    'subscription_tier' => 'legacy'
]);
$groupId = $groupResult['group_id']; // = 1

// Step 2: Add schools to group
$service->addSchoolToGroup($groupId, 1, isHeadquarters: true);   // HQ
$service->addSchoolToGroup($groupId, 2, isHeadquarters: false);  // Branch 1
$service->addSchoolToGroup($groupId, 3, isHeadquarters: false);  // Branch 2

// Step 3: View group structure
$structure = $service->getGroupStructure($groupId);
// Returns all schools + all administrators in the group
```

### Scenario 3: Group Administrator with Cross-School Authority

**Requirement**: Group Admin manages all schools within a group

```php
// User 10 is Group Admin for "Metro Education Group"
$service->addUserToGroup(
    userId: 10,
    groupId: 1,
    groupRole: 'group_admin',
    canManageSchools: true,  // Can manage all schools in group
    canManageUsers: true,    // Can manage users across group
    canViewFinancials: true  // Can view consolidated financials
);

// Get all groups managed by user
$groups = $service->getUserGroups(10);

// Get all administrators in a group
$admins = $service->getGroupAdministrators(1);
```

### Scenario 4: Multiple Teachers Under Same School Umbrella

**Requirement**: Staff across all 3 schools should see each other

```php
// Teacher 1 works in School A (under Metro Group)
$service->addUserToSchool(8, 1, 'teacher', true, 'view');

// Teacher 2 works in School B (same Metro Group)
$service->addUserToSchool(9, 2, 'teacher', true, 'view');

// Teacher 3 works in School C (same Metro Group)
$service->addUserToSchool(11, 3, 'teacher', true, 'view');

// All can access the unified dashboard showing all Metro Group schools
$groupSchools = $service->getGroupSchools(1);
// Returns: [School A, School B, School C]

// School Admin can view users from all schools
foreach ($groupSchools as $school) {
    $users = $service->getSchoolUsers($school['id']);
    // Get all users in this school
}
```

## API Endpoints

### User-School Management

```
POST   /api/multi-school/users/{userId}/schools
       Add user to a school
       
GET    /api/multi-school/users/{userId}/schools
       Get all schools for a user
       
GET    /api/multi-school/schools/{schoolId}/users
       Get all users in a school
       
DELETE /api/multi-school/users/{userId}/schools/{schoolId}
       Remove user from school
       
GET    /api/multi-school/users/{userId}/primary-school
       Get user's primary school
       
GET    /api/multi-school/verify-access/{userId}/{schoolId}
       Check if user can access school
```

### School Group Management

```
POST   /api/multi-school/groups
       Create a school group
       
GET    /api/multi-school/groups/{groupId}
       Get complete group structure
       
POST   /api/multi-school/groups/{groupId}/schools
       Add school to group
       
GET    /api/multi-school/groups/{groupId}/schools
       List all schools in group
       
POST   /api/multi-school/groups/{groupId}/users
       Add group administrator
       
GET    /api/multi-school/groups/{groupId}/users
       List group administrators
```

## Usage Examples

### Example 1: Setting Up a Multi-Campus Organization

```php
$service = new MultiSchoolUserService();

// 1. Create the group
$group = $service->createSchoolGroup([
    'name' => 'Global Education Network',
    'code' => 'GEN001',
    'subscription_tier' => 'legacy'
]);

// 2. Add schools to group
$service->addSchoolToGroup($group['group_id'], 1, true);   // HQ
$service->addSchoolToGroup($group['group_id'], 2);
$service->addSchoolToGroup($group['group_id'], 3);

// 3. Assign group administrators
$service->addUserToGroup(
    userId: 100,  // Group director
    groupId: $group['group_id'],
    groupRole: 'group_admin',
    canManageSchools: true,
    canManageUsers: true,
    canViewFinancials: true
);

// 4. Assign school admins to specific schools
$service->addUserToSchool(101, 1, 'admin', true, 'full');    // Admin School 1
$service->addUserToSchool(102, 2, 'admin', true, 'full');    // Admin School 2
$service->addUserToSchool(103, 3, 'admin', true, 'full');    // Admin School 3

// 5. Add cross-school staff
$service->addUserToSchool(104, 1, 'teacher', true, 'view');  // Teach at School 1
$service->addUserToSchool(104, 2, 'teacher', false, 'view'); // Also teach at School 2
```

### Example 2: Verifying User Access Control

```php
// Check if user can access school
if ($service->userHasSchoolAccess(5, 1)) {
    // User 5 has access to School 1
    $primarySchool = $service->getUserPrimarySchool(5);
    $allSchools = $service->getUserSchools(5);
}
```

### Example 3: Consolidated Reporting

```php
// Get all schools in a group for reporting
$groupStructure = $service->getGroupStructure($groupId);

foreach ($groupStructure['schools'] as $school) {
    echo "School: " . $school['name'];
    echo "Students: " . $school['student_count'];
    echo "Teachers: " . $school['teacher_count'];
    echo "---";
}

// Show cross-school statistics
echo "Total Schools: " . count($groupStructure['schools']);
echo "Group Administrators: " . count($groupStructure['group_administrators']);
```

## Security Considerations

1. **Access Expiry**: Use `access_expires_at` for temporary access
2. **Role-Based Filtering**: Always filter queries by user's accessible schools
3. **Audit Logging**: Track all user-school access changes
4. **Primary School Context**: Use `is_primary` to determine default school context
5. **Permission Levels**: 
   - `view`: Read-only access
   - `edit`: Can modify data
   - `full`: Complete control

## Migration from Single-School Setup

```sql
-- For existing users assigned to one school via users.school_id
INSERT INTO user_school_access (user_id, school_id, role_in_school, is_primary, access_level)
SELECT id, school_id, 'admin', TRUE, 'full'
FROM users
WHERE school_id IS NOT NULL;
```

## Views for Easy Querying

Three helpful views are created by the migration:

1. **`user_accessible_schools`**: All schools a user can access
2. **`school_user_roles`**: All users in a school with roles
3. **`school_group_structure`**: Complete group organization

```sql
SELECT * FROM user_accessible_schools WHERE user_id = 5;
SELECT * FROM school_user_roles WHERE school_id = 1;
SELECT * FROM school_group_structure;
```
