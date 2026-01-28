# Multi-School User Implementation Guide

## Overview

This guide walks you through implementing multi-school user access in your Academixy system. The system allows:

1. **Individual users** to have access to **multiple schools** with different roles
2. **Multiple users** to belong to the **same school group** (umbrella organization)
3. **Group administrators** to manage all schools within their group

---

## Phase 1: Database Setup

### Step 1.1: Run the Migration

Execute the SQL migration file to create new tables:

```bash
mysql -u root -p sxndfomx_academixy < api/database/migration_multi_school_users.sql
```

**Tables created:**
- `user_school_access` - Many-to-many user ↔ school relationship
- `school_groups` - Umbrella organizations
- `school_group_members` - School ↔ group mapping
- `school_group_users` - Group administrator assignments

### Step 1.2: Verify New Tables

```sql
-- Check if tables exist
SHOW TABLES LIKE '%school%';

-- Should show:
-- user_school_access
-- school_groups
-- school_group_members
-- school_group_users
```

### Step 1.3: Migrate Existing Data (Optional)

If you have existing users with `school_id`, migrate them:

```sql
INSERT INTO user_school_access (user_id, school_id, role_in_school, is_primary, access_level)
SELECT id, school_id, 'admin', TRUE, 'full'
FROM users
WHERE school_id IS NOT NULL;
```

---

## Phase 2: Backend Integration

### Step 2.1: Copy Service File

The file `api/services/MultiSchoolUserService.php` is already created. This provides all business logic for:
- Adding/removing users from schools
- Managing school groups
- Checking access permissions

### Step 2.2: Copy Controller File

The file `api/controllers/MultiSchoolController.php` is already created. This provides API endpoints for:
- User-school management
- School group operations
- Access verification

### Step 2.3: Add Routes

Update `api/routes/api.php` to include the new endpoints:

```php
// Multi-School Management Routes
$router->post('/api/multi-school/users/:userId/schools', 'MultiSchoolController@addUserToSchool');
$router->get('/api/multi-school/users/:userId/schools', 'MultiSchoolController@getUserSchools');
$router->get('/api/multi-school/schools/:schoolId/users', 'MultiSchoolController@getSchoolUsers');
$router->delete('/api/multi-school/users/:userId/schools/:schoolId', 'MultiSchoolController@removeUserFromSchool');

// School Groups
$router->post('/api/multi-school/groups', 'MultiSchoolController@createSchoolGroup');
$router->get('/api/multi-school/groups/:groupId', 'MultiSchoolController@getGroupStructure');
$router->post('/api/multi-school/groups/:groupId/schools', 'MultiSchoolController@addSchoolToGroup');
$router->get('/api/multi-school/groups/:groupId/schools', 'MultiSchoolController@getGroupSchools');
$router->post('/api/multi-school/groups/:groupId/users', 'MultiSchoolController@addUserToGroup');
$router->get('/api/multi-school/groups/:groupId/users', 'MultiSchoolController@getGroupAdministrators');

// Verification
$router->get('/api/multi-school/users/:userId/primary-school', 'MultiSchoolController@getUserPrimarySchool');
$router->get('/api/multi-school/verify-access/:userId/:schoolId', 'MultiSchoolController@verifySchoolAccess');
```

### Step 2.4: Update AuthMiddleware (Important!)

Modify `api/middleware/AuthMiddleware.php` to support multi-school access:

```php
// In the login response, include all accessible schools:
public static function login($user) {
    $service = new MultiSchoolUserService();
    $accessibleSchools = $service->getUserSchools($user['id']);
    $primarySchool = $service->getUserPrimarySchool($user['id']);
    
    return [
        'user' => $user,
        'accessible_schools' => $accessibleSchools,
        'primary_school' => $primarySchool,
        'token' => $token
    ];
}
```

### Step 2.5: Update Controllers to Check Access

Example: Update `StudentController.php` to verify school access:

```php
public function getStudents($schoolId) {
    $payload = RBACMiddleware::requireRole([ROLE_ADMIN, ROLE_TEACHER]);
    
    // NEW: Verify user has access to this school
    $service = new MultiSchoolUserService();
    if (!$service->userHasSchoolAccess($payload['user_id'], $schoolId)) {
        return ['success' => false, 'message' => 'No access to this school'];
    }
    
    // Existing code...
}
```

---

## Phase 3: Frontend Integration

### Step 3.1: Update Login Component

After login, display all accessible schools:

```typescript
// src/pages/Login.tsx
interface LoginResponse {
  user: User;
  accessible_schools: School[];
  primary_school: School;
  token: string;
}

const handleLogin = async (email: string, password: string) => {
  const response = await fetch('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password })
  });
  
  const data: LoginResponse = await response.json();
  
  // Store all accessible schools
  localStorage.setItem('accessibleSchools', JSON.stringify(data.accessible_schools));
  localStorage.setItem('primarySchool', JSON.stringify(data.primary_school));
  localStorage.setItem('token', data.token);
};
```

### Step 3.2: Add School Switcher Component

Create a component to switch between schools:

```typescript
// src/components/SchoolSwitcher.tsx
import React, { useState, useEffect } from 'react';

interface School {
  id: number;
  name: string;
  code: string;
  role_in_school: string;
  is_primary: boolean;
}

export const SchoolSwitcher = () => {
  const [schools, setSchools] = useState<School[]>([]);
  const [currentSchool, setCurrentSchool] = useState<School | null>(null);

  useEffect(() => {
    const accessibleSchools = JSON.parse(localStorage.getItem('accessibleSchools') || '[]');
    const primary = JSON.parse(localStorage.getItem('primarySchool') || 'null');
    
    setSchools(accessibleSchools);
    setCurrentSchool(primary);
  }, []);

  const handleSchoolChange = (schoolId: number) => {
    const selected = schools.find(s => s.id === schoolId);
    if (selected) {
      setCurrentSchool(selected);
      localStorage.setItem('currentSchool', JSON.stringify(selected));
      window.location.reload(); // Reload to fetch school-specific data
    }
  };

  if (schools.length <= 1) return null;

  return (
    <div className="school-switcher">
      <label>Current School:</label>
      <select 
        value={currentSchool?.id || ''} 
        onChange={(e) => handleSchoolChange(Number(e.target.value))}
      >
        {schools.map(school => (
          <option key={school.id} value={school.id}>
            {school.name} ({school.role_in_school})
          </option>
        ))}
      </select>
    </div>
  );
};
```

### Step 3.3: Update Dashboard

Show school-specific data:

```typescript
// src/pages/Dashboard.tsx
const Dashboard = () => {
  const currentSchool = JSON.parse(localStorage.getItem('currentSchool') || 'null');
  
  useEffect(() => {
    if (!currentSchool) return;
    
    // Fetch data for current school only
    fetchDashboard(currentSchool.id);
  }, [currentSchool]);
  
  return (
    <div>
      <SchoolSwitcher />
      <h1>{currentSchool?.name}</h1>
      <DashboardContent schoolId={currentSchool?.id} />
    </div>
  );
};
```

---

## Phase 4: Testing

### Test 4.1: Create Test Data

```bash
# Using the provided SQL commands or API:

# Create a school group
curl -X POST http://localhost:5000/api/multi-school/groups \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Education Group",
    "code": "TEG001",
    "contact_email": "admin@test.edu"
  }'

# Add schools to group
curl -X POST http://localhost:5000/api/multi-school/groups/1/schools \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "school_id": 1,
    "is_headquarters": true
  }'
```

### Test 4.2: Add User to Multiple Schools

```bash
# Add user 5 to school 1 as principal
curl -X POST http://localhost:5000/api/multi-school/users/5/schools \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": 5,
    "school_id": 1,
    "role_in_school": "principal",
    "is_primary": true,
    "access_level": "full"
  }'

# Add same user to school 2 as teacher
curl -X POST http://localhost:5000/api/multi-school/users/5/schools \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "user_id": 5,
    "school_id": 2,
    "role_in_school": "teacher",
    "is_primary": false,
    "access_level": "edit"
  }'
```

### Test 4.3: Verify Access

```bash
# Get all schools for user 5
curl http://localhost:5000/api/multi-school/users/5/schools \
  -H "Authorization: Bearer $TOKEN"

# Response:
# {
#   "success": true,
#   "data": {
#     "user_id": 5,
#     "schools": [
#       { "id": 1, "name": "School A", "role_in_school": "principal", "is_primary": true },
#       { "id": 2, "name": "School B", "role_in_school": "teacher", "is_primary": false }
#     ],
#     "total": 2
#   }
# }
```

### Test 4.4: Test Group Structure

```bash
# Get complete group structure
curl http://localhost:5000/api/multi-school/groups/1 \
  -H "Authorization: Bearer $TOKEN"

# Response includes all schools and administrators in the group
```

---

## Phase 5: Security Updates

### 5.1: Update Access Control

Every API endpoint that operates on school data should verify access:

```php
private function verifySchoolAccess($userId, $schoolId) {
    $service = new MultiSchoolUserService();
    if (!$service->userHasSchoolAccess($userId, $schoolId)) {
        throw new Exception('Access denied to this school');
    }
}
```

### 5.2: Update Database Queries

Add school_id filtering:

**Before:**
```php
$stmt = $this->db->prepare("SELECT * FROM students");
```

**After:**
```php
$stmt = $this->db->prepare("SELECT * FROM students WHERE school_id = ?");
$stmt->execute([$schoolId]);
```

### 5.3: Add Audit Logging

Log all access changes:

```php
private function logAccessChange($userId, $schoolId, $action) {
    $stmt = $this->db->prepare("
        INSERT INTO audit_logs (user_id, school_id, action, created_at)
        VALUES (?, ?, ?, NOW())
    ");
    $stmt->execute([$userId, $schoolId, $action]);
}
```

---

## Phase 6: Rollout Strategy

### Option A: Gradual Rollout
1. Deploy to staging environment
2. Test with internal team
3. Enable for pilot schools only
4. Monitor for issues
5. Roll out to all schools

### Option B: Big Bang (Recommended for new deployments)
- Fresh database with multi-school support
- Migrate data using SQL scripts
- Deploy all components at once

---

## Common Issues & Solutions

### Issue 1: User Can't Access Multiple Schools After Login
**Solution**: Ensure `AuthMiddleware` is returning `accessible_schools`

### Issue 2: Data Leakage Between Schools
**Solution**: Verify ALL queries include `WHERE school_id = ?` filtering

### Issue 3: Performance Issues
**Solution**: 
- Add indexes on `user_school_access(user_id)` and `user_school_access(school_id)`
- Create views for frequently-used queries

### Issue 4: Migration Failed
**Solution**: Check if tables already exist; use `CREATE TABLE IF NOT EXISTS`

---

## Verification Checklist

- [ ] Database migration completed successfully
- [ ] New tables exist: `user_school_access`, `school_groups`, `school_group_members`, `school_group_users`
- [ ] Service file added: `api/services/MultiSchoolUserService.php`
- [ ] Controller file added: `api/controllers/MultiSchoolController.php`
- [ ] Routes updated in `api/routes/api.php`
- [ ] AuthMiddleware returns accessible schools
- [ ] All controllers verify school access
- [ ] Frontend handles school switching
- [ ] Audit logging implemented
- [ ] Testing completed
- [ ] Performance optimized
- [ ] Team trained on new features

---

## Support & Documentation

- **Architecture**: See `MULTI_SCHOOL_USER_ARCHITECTURE.md`
- **Quick Reference**: See `MULTI_SCHOOL_QUICK_REFERENCE.md`
- **API Endpoints**: See `MultiSchoolController.php`
- **Service Methods**: See `MultiSchoolUserService.php`

---

**Status**: Ready for Implementation  
**Last Updated**: January 18, 2026  
**Version**: 1.0
