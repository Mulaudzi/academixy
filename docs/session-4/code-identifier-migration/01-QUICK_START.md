# Quick Start Guide - Code Identifier Migration

## What Is This?

Academixy is being migrated from using auto-increment database IDs to using **13-character unique code identifiers** in all APIs and URLs. This provides:
- **Security**: URLs like `/students/aBc123XyZ456q` instead of `/students/1`
- **Privacy**: Users can't enumerate entities by ID
- **Stability**: Database changes won't break APIs

## Current State

✅ **Ready Now:**
- Backend conversion services
- Database migration script
- API client updates
- Sample working page (Students.tsx)

🔄 **In Progress:**
- Wrapping remaining 30 controllers
- Updating 39 frontend pages

## Quick Start (1 Hour)

### Step 1: Execute Database Migration
```bash
cd c:\Users\venda\OneDrive\Documents\GitHub\academixy
mysql -u root -p academixy < api/database/migration_add_identifier_columns.sql
```

**What this does**: Adds 13-character code columns to 41 tables with unique indexes.

### Step 2: Test a Working Endpoint
```bash
# Get a student by code (after migration)
curl http://localhost/api/students/aBc123XyZ456q

# Should return: {success: true, data: {id: 1, student_code: "aBc123XyZ456q", ...}}
```

### Step 3: Review Working Example
- **File**: `src/pages/Students.tsx`
- **What to notice**: 
  - Interface uses `student_code` not `id`
  - URLs: `<Link to={`/dashboard/students/${student.student_code}`}>`
  - API calls: `await updateStudent(student.student_code, data)`

### Step 4: Follow the Pattern
Each remaining controller and page follows the same pattern:
```php
// Backend: Wrap responses
return ApiResponse::wrap($data, 'entity_name');

// Frontend: Use codes in URLs and API calls
<Link to={`/entity/${entity.entity_code}`}>
await updateEntity(entity.entity_code, data);
```

## Next Priority Items

### This Week (Critical)
1. Execute database migration (1 hour)
2. Complete StudentController remaining methods (1-2 hours)
3. Update TeacherController and Teachers.tsx (2-3 hours)
4. Test end-to-end student/teacher flows (1 hour)

### This Week (High Value)
5. Update ClassController and Classes.tsx (1-2 hours)
6. Update ParentController and Parents.tsx (1-2 hours)
7. Update high-priority pages (5-6 hours)

**Total**: ~15-20 hours this week enables core functionality

## Files You'll Work With

### Backend Controllers
```
api/controllers/
├── StudentController.php          ← Partially done
├── TeacherController.php          ← Next priority
├── ParentController.php           ← Next priority
├── ClassController.php            ← Next priority
└── [32 more to do]
```

### Frontend Pages
```
src/pages/
├── Students.tsx                   ← Done ✅
├── Teachers.tsx                   ← Next priority
├── Staff.tsx                      ← Next priority
├── Parents.tsx                    ← Next priority
└── [36 more to do]
```

## Understanding the Architecture

```
User clicks: /students/aBc123XyZ456q
                    ↓
Frontend: Sends GET /api/students/aBc123XyZ456q
                    ↓
CodeToIdConverter: aBc123XyZ456q → 42 (database ID)
                    ↓
StudentController.show(42): Queries database
                    ↓
ApiResponse.wrap(): Converts back to code
                    ↓
Frontend receives: {id: 42, student_code: "aBc123XyZ456q", ...}
```

**Key insight**: Database uses fast integer IDs, frontend sees only codes.

## Common Tasks

### Update a Controller
1. Add imports:
```php
require_once __DIR__ . '/../services/ApiResponse.php';
```

2. Find all `return $this->success($data);` and replace with:
```php
return ApiResponse::wrap($data, 'entity_name');
```

3. Test: `curl http://localhost/api/entity/XyZ123AbC456d`

**Time**: 2-3 minutes per controller

### Update a Frontend Page
1. Change interface:
```typescript
// OLD: id: string
// NEW: entity_code: string
```

2. Update links:
```typescript
// OLD: to={`/entity/${entity.id}`}
// NEW: to={`/entity/${entity.entity_code}`}
```

3. Update API calls:
```typescript
// OLD: await updateEntity(Number(entity.id), data)
// NEW: await updateEntity(entity.entity_code, data)
```

**Time**: 20-30 minutes per page

## Troubleshooting

### "Code not found" Error
```
Error: Code not found in students table

Fix: 
1. Ensure migration executed: mysql> SELECT COUNT(*) FROM students WHERE student_code IS NOT NULL;
2. Verify code format (13 chars): mysql> SELECT LENGTH(student_code) FROM students LIMIT 1;
```

### Still Seeing Numeric IDs in URLs
```
Problem: Frontend shows /student/1 not /student/aBc123XyZ456q

Fix:
1. Check page updated (look for student_code in Links)
2. Verify controller wrapped with ApiResponse
3. Test: curl http://localhost/api/students/1 
   Should show code in response
```

### Controller Not Wrapping Codes
```
Problem: API returns {id: 42, first_name: "John"} without code

Fix:
1. Verify controller imports ApiResponse
2. Check return statement: return ApiResponse::wrap($data, 'students');
3. Ensure entity name is correct
```

## Progress Tracking

Track your progress in [03-CONTROLLER_STATUS.md](03-CONTROLLER_STATUS.md):
- Shows all 36 controllers with status
- Prioritized by frequency of use
- Update as you complete each

## Need Help?

- **Architecture details**: See [02-ARCHITECTURE_GUIDE.md](02-ARCHITECTURE_GUIDE.md)
- **Full status**: See [03-CONTROLLER_STATUS.md](03-CONTROLLER_STATUS.md)
- **Next steps**: See [04-NEXT_STEPS.md](04-NEXT_STEPS.md)
- **Session summary**: See [05-SESSION_SUMMARY.md](05-SESSION_SUMMARY.md)

## Key Statistics

- **Scope**: 36 controllers + 40+ pages
- **Infrastructure**: 100% complete
- **Implementation**: 40% complete
- **Estimated effort**: 50-70 hours total
- **Time to core functionality**: 15-20 hours

---

**Ready to start?**
1. Execute database migration
2. Follow patterns from Students.tsx
3. Update one controller at a time
4. Test each endpoint as you go

Good luck! 🚀

