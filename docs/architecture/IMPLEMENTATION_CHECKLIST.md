# Multi-School Implementation Checklist

## 🚀 Pre-Implementation

### Planning Phase
- [ ] Review all documentation files
- [ ] Understand current system architecture
- [ ] Identify pilot schools/users
- [ ] Plan rollout timeline
- [ ] Brief development team
- [ ] Brief management team
- [ ] Prepare backup strategy

### Review Documents
- [ ] MULTI_SCHOOL_INDEX.md
- [ ] MULTI_SCHOOL_SOLUTION_SUMMARY.md
- [ ] BEFORE_AFTER_COMPARISON.md
- [ ] MULTI_SCHOOL_USER_ARCHITECTURE.md

---

## 🗄️ Database Implementation

### Phase 1: Database Setup

#### Step 1.1: Prepare
- [ ] Stop production writes (if applicable)
- [ ] Create backup of current database
- [ ] Verify MySQL version compatibility
- [ ] Reserve maintenance window

#### Step 1.2: Run Migration
```bash
# Execute migration
mysql -u root -p sxndfomx_academixy < api/database/migration_multi_school_users.sql
```
- [ ] Migration completed without errors
- [ ] No error logs in MySQL error log

#### Step 1.3: Verify Tables
```sql
SHOW TABLES LIKE '%school%';
SHOW TABLES LIKE '%user%';
```
- [ ] user_school_access table exists
- [ ] school_groups table exists
- [ ] school_group_members table exists
- [ ] school_group_users table exists

#### Step 1.4: Verify Views
```sql
SELECT * FROM user_accessible_schools LIMIT 1;
SELECT * FROM school_user_roles LIMIT 1;
SELECT * FROM school_group_structure LIMIT 1;
```
- [ ] user_accessible_schools view works
- [ ] school_user_roles view works
- [ ] school_group_structure view works

#### Step 1.5: Verify Indexes
```sql
SHOW INDEX FROM user_school_access;
SHOW INDEX FROM school_group_members;
```
- [ ] Index on user_school_access.user_id exists
- [ ] Index on user_school_access.school_id exists
- [ ] Index on school_group_members.school_group_id exists

#### Step 1.6: Data Migration (if upgrading)
```sql
INSERT INTO user_school_access (user_id, school_id, role_in_school, is_primary, access_level)
SELECT id, school_id, 'admin', TRUE, 'full'
FROM users
WHERE school_id IS NOT NULL;
```
- [ ] Existing users migrated to new tables
- [ ] All users have a primary school set
- [ ] Data integrity verified

---

## ⚙️ Backend Implementation

### Phase 2: Copy Files

#### Step 2.1: Service File
```
Source: api/services/MultiSchoolUserService.php
Already created in repository
```
- [ ] Service file exists at correct path
- [ ] File permissions set correctly (644)
- [ ] File encoding is UTF-8

#### Step 2.2: Controller File
```
Source: api/controllers/MultiSchoolController.php
Already created in repository
```
- [ ] Controller file exists at correct path
- [ ] File permissions set correctly (644)
- [ ] File encoding is UTF-8

#### Step 2.3: Verify Syntax
```bash
php -l api/services/MultiSchoolUserService.php
php -l api/controllers/MultiSchoolController.php
```
- [ ] No syntax errors in service
- [ ] No syntax errors in controller

### Phase 3: Integration

#### Step 3.1: Update Routes
Edit `api/routes/api.php` and add:
```php
// Multi-School Management Routes
$router->post('/api/multi-school/users/:userId/schools', 'MultiSchoolController@addUserToSchool');
$router->get('/api/multi-school/users/:userId/schools', 'MultiSchoolController@getUserSchools');
// ... (see IMPLEMENTATION_GUIDE.md for full list)
```
- [ ] All routes added to api.php
- [ ] No syntax errors in routes file
- [ ] Routes tested with curl or Postman

#### Step 3.2: Update AuthMiddleware
Edit `api/middleware/AuthMiddleware.php`:
- [ ] Login response includes `accessible_schools`
- [ ] Login response includes `primary_school`
- [ ] Response structure tested
- [ ] Backward compatible with old client code

#### Step 3.3: Update Controllers
For each existing controller (StudentController, TeacherController, etc.):
- [ ] Added school access verification
- [ ] All queries include `WHERE school_id = ?`
- [ ] Test queries manually
- [ ] Verify no data leakage between schools

#### Step 3.4: Test API Endpoints

```bash
# Test user-school endpoints
curl -X POST http://localhost:5000/api/multi-school/users/5/schools \
  -H "Authorization: Bearer $TOKEN" \
  -d '{...}'

curl http://localhost:5000/api/multi-school/users/5/schools \
  -H "Authorization: Bearer $TOKEN"
```
- [ ] POST add user to school: 201 response
- [ ] GET user schools: 200 response
- [ ] DELETE remove user from school: 200 response
- [ ] All endpoints return expected data format

---

## 🎨 Frontend Implementation

### Phase 4: UI Components

#### Step 4.1: School Switcher Component
Create `src/components/SchoolSwitcher.tsx`:
```typescript
export const SchoolSwitcher = () => {
  // Component code
}
```
- [ ] Component file created
- [ ] Component displays accessible schools
- [ ] Component handles school selection
- [ ] Component updates localStorage
- [ ] Component refetches data on change

#### Step 4.2: Dashboard Integration
Update `src/pages/Dashboard.tsx`:
- [ ] Imports SchoolSwitcher component
- [ ] Displays school selector
- [ ] Fetches data for current school
- [ ] Updates title with school name
- [ ] Tests with multiple schools

#### Step 4.3: Auth Service Update
Update `src/lib/api.ts` or auth service:
- [ ] Stores accessible_schools from login
- [ ] Stores primary_school from login
- [ ] Provides getter for accessible schools
- [ ] Provides getter for current school

#### Step 4.4: localStorage Management
```typescript
const schools = JSON.parse(localStorage.getItem('accessibleSchools'));
const current = JSON.parse(localStorage.getItem('currentSchool'));
```
- [ ] Accessible schools stored correctly
- [ ] Current school stored correctly
- [ ] Data persists across page reload
- [ ] Clear on logout

#### Step 4.5: UI Testing
- [ ] School switcher displays (if multi-school user)
- [ ] School switcher hidden (if single-school user)
- [ ] Changing school updates dashboard
- [ ] Changing school persists
- [ ] Navigation works on all schools

---

## 🔐 Security Implementation

### Phase 5: Security Hardening

#### Step 5.1: Access Control
All controllers:
```php
// Verify user has access to school
$service = new MultiSchoolUserService();
if (!$service->userHasSchoolAccess($userId, $schoolId)) {
    return ['success' => false, 'message' => 'Access denied'];
}
```
- [ ] Access verification added to all school-specific endpoints
- [ ] Returns 403 for unauthorized access
- [ ] Logs access denials
- [ ] No sensitive data leaked on error

#### Step 5.2: Query Filtering
All database queries:
```sql
-- BEFORE: SELECT * FROM students;
-- AFTER:  SELECT * FROM students WHERE school_id = ?;
```
- [ ] All student queries filtered by school
- [ ] All teacher queries filtered by school
- [ ] All class queries filtered by school
- [ ] All finance queries filtered by school
- [ ] All attendance queries filtered by school

#### Step 5.3: Audit Logging
```php
$this->logAccessChange($userId, $schoolId, 'user_added');
```
- [ ] Log when user added to school
- [ ] Log when user removed from school
- [ ] Log when school access verified
- [ ] Logs include timestamp and user ID

#### Step 5.4: Input Validation
```php
if (!$userId || !$schoolId) {
    return $this->error('Required fields missing', 400);
}
```
- [ ] Validate all input parameters
- [ ] Sanitize all inputs
- [ ] Validate school existence
- [ ] Validate user existence

#### Step 5.5: Role-Based Access
```php
RBACMiddleware::requirePermission('schools.update');
```
- [ ] School management requires ROLE_MASTER or ROLE_DEVELOPER
- [ ] Group management requires proper role
- [ ] All endpoints have permission checks
- [ ] Permission matrix updated

---

## 🧪 Testing

### Phase 6: Testing Strategy

#### Unit Tests

```
Test Service Methods:
- [ ] addUserToSchool()
- [ ] getUserSchools()
- [ ] getSchoolUsers()
- [ ] removeUserFromSchool()
- [ ] userHasSchoolAccess()
- [ ] getUserPrimarySchool()
- [ ] createSchoolGroup()
- [ ] addSchoolToGroup()
- [ ] getGroupStructure()
```

#### Integration Tests

```
Test API Endpoints:
- [ ] POST /api/multi-school/users/{userId}/schools
- [ ] GET /api/multi-school/users/{userId}/schools
- [ ] DELETE /api/multi-school/users/{userId}/schools/{schoolId}
- [ ] POST /api/multi-school/groups
- [ ] GET /api/multi-school/groups/{groupId}
- [ ] All 12+ endpoints
```

#### User Access Tests

```
Test Scenarios:
- [ ] User A can access School 1 (verify)
- [ ] User A cannot access School 3 (verify 403)
- [ ] User B with multiple schools can access all
- [ ] Group admin can access all group schools
- [ ] Primary school is set correctly
- [ ] Access expiry works (create expired access, verify 403)
```

#### Data Integrity Tests

```
Test Data:
- [ ] No data leakage between schools
- [ ] Students only appear in their school
- [ ] Teachers only appear in assigned schools
- [ ] Grades visible only to authorized users
- [ ] Financial data isolated by school
```

#### Performance Tests

```
Test Performance:
- [ ] getUserSchools() < 100ms (for 10 schools)
- [ ] getSchoolUsers() < 100ms (for 500 users)
- [ ] Access verification < 50ms
- [ ] Group structure < 200ms
```

#### Frontend Tests

```
Test UI:
- [ ] School switcher displays
- [ ] School switcher works
- [ ] Dashboard updates on switch
- [ ] Data persists on page reload
- [ ] Multi-school user can switch
- [ ] Single-school user sees no switcher
```

---

## 📊 Test Data Setup

### Create Test Data

```bash
# Create school group
curl -X POST http://localhost:5000/api/multi-school/groups \
  -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Test Group",
    "code": "TG001"
  }'

# Add schools to group (returns group_id from above)
curl -X POST http://localhost:5000/api/multi-school/groups/1/schools \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"school_id": 1, "is_headquarters": true}'

curl -X POST http://localhost:5000/api/multi-school/groups/1/schools \
  -H "Authorization: Bearer $TOKEN" \
  -d '{"school_id": 2, "is_headquarters": false}'

# Add user to multiple schools
curl -X POST http://localhost:5000/api/multi-school/users/5/schools \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "user_id": 5,
    "school_id": 1,
    "role_in_school": "principal",
    "is_primary": true,
    "access_level": "full"
  }'

curl -X POST http://localhost:5000/api/multi-school/users/5/schools \
  -H "Authorization: Bearer $TOKEN" \
  -d '{
    "user_id": 5,
    "school_id": 2,
    "role_in_school": "teacher",
    "is_primary": false,
    "access_level": "edit"
  }'
```

- [ ] Test group created
- [ ] Schools added to group
- [ ] User added to multiple schools
- [ ] User can access both schools
- [ ] Data queries return correct results

---

## 🚢 Deployment

### Phase 7: Staging Deployment

#### Step 7.1: Staging Environment
- [ ] Backup staging database
- [ ] Run migration on staging
- [ ] Deploy code to staging
- [ ] Update routes on staging
- [ ] Run full test suite on staging
- [ ] Verify all API endpoints
- [ ] Performance testing on staging
- [ ] Security testing on staging

#### Step 7.2: Staging Sign-off
- [ ] QA team approves
- [ ] Product team approves
- [ ] Security team approves
- [ ] Performance meets requirements
- [ ] No critical issues found

### Phase 8: Production Deployment

#### Step 8.1: Deployment Preparation
- [ ] Full database backup
- [ ] Prepare rollback scripts
- [ ] Notify users of maintenance
- [ ] Set maintenance window
- [ ] Have rollback plan ready

#### Step 8.2: Deploy to Production
```bash
# 1. Run migration
mysql -u root -p production_db < migration_multi_school_users.sql

# 2. Deploy code
git pull origin main
php artisan migrate (if using Laravel)

# 3. Clear caches
php artisan cache:clear
php artisan config:clear

# 4. Restart services
systemctl restart api-service
```

- [ ] Migration run successfully
- [ ] Code deployed
- [ ] Services restarted
- [ ] No errors in logs

#### Step 8.3: Post-Deployment Verification
```bash
# Test key endpoints
curl http://production/api/multi-school/users/5/schools

# Check database
SELECT COUNT(*) FROM user_school_access;

# Monitor logs
tail -f /var/log/api.log
```

- [ ] Database queries working
- [ ] API responding correctly
- [ ] No errors in application logs
- [ ] System performance normal

#### Step 8.4: Rollback Plan (If Needed)
- [ ] Restore from backup
- [ ] Revert code to previous version
- [ ] Clear caches
- [ ] Restart services
- [ ] Verify rollback success

---

## 📈 Post-Implementation

### Phase 9: Monitoring

#### First 24 Hours
- [ ] Monitor error logs every hour
- [ ] Check API response times
- [ ] Verify database performance
- [ ] Check user reports
- [ ] Monitor CPU/memory usage

#### First Week
- [ ] Daily error log review
- [ ] Track database growth
- [ ] Gather user feedback
- [ ] Document any issues
- [ ] Monitor for edge cases

#### First Month
- [ ] Weekly performance review
- [ ] User adoption metrics
- [ ] Feature utilization
- [ ] Performance baseline
- [ ] Issue tracking

#### Metrics to Track
- [ ] Multi-school user count
- [ ] Average schools per user
- [ ] School group usage
- [ ] API response times
- [ ] Database query times
- [ ] Error rates
- [ ] User feedback

### Phase 10: Documentation

#### Update Documentation
- [ ] Update system architecture docs
- [ ] Document all new endpoints
- [ ] Create user guides
- [ ] Create admin guides
- [ ] Document troubleshooting
- [ ] Update API documentation
- [ ] Create quick start guides

#### Training
- [ ] Train support team
- [ ] Train admin team
- [ ] Create video tutorials
- [ ] Hold team meetings
- [ ] Gather questions
- [ ] Create FAQ

---

## ✅ Final Checklist

### Go/No-Go Decision

```
CRITICAL PATH:
□ Database migration successful
□ No data loss
□ Backward compatibility maintained
□ All API endpoints working
□ Security verified
□ Performance acceptable
□ Access control working
□ No critical bugs
□ Rollback plan ready

READY FOR PRODUCTION?
□ All critical items above are YES
□ Staging approval obtained
□ Team sign-off obtained
□ Backup taken
□ Maintenance window scheduled
□ User communication sent
```

---

## 📞 Support Contacts

**Technical Issues**: [Development Team]  
**Database Questions**: [DBA Team]  
**User Questions**: [Support Team]  
**Security Issues**: [Security Team]  

---

## 📋 Implementation Log

```
Project: Multi-School User Architecture
Implementation Date: _______________
Developer: _______________
Status: _______________

Database Migration: _____ DONE / PENDING
Backend Setup: _____ DONE / PENDING  
Frontend Setup: _____ DONE / PENDING
Security Hardening: _____ DONE / PENDING
Testing Complete: _____ DONE / PENDING
Staging Approval: _____ DONE / PENDING
Production Deploy: _____ DONE / PENDING
Post-Deploy Monitoring: _____ DONE / PENDING

Issues Found:
_________________________________
_________________________________

Resolution:
_________________________________
_________________________________

Sign-Off:
Developer: _________________ Date: _____
Manager: _________________ Date: _____
```

---

**Last Updated**: January 18, 2026  
**Version**: 1.0.0  
**Status**: Ready for Implementation
