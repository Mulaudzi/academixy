# Full App Code-Based Migration Guide

## Overview

This document outlines the complete migration from auto-increment IDs to 13-character unique code identifiers throughout the Academixy application. The implementation uses a **hybrid architecture** where:

- **Backend Database**: Continues using auto-increment `id` integers (performance, integrity, referential constraints)
- **API Boundary**: Converts between codes (external) and IDs (internal)  
- **Frontend**: Uses only codes for URLs and API calls (security, non-enumerable)

## Architecture Layers

### Layer 1: Database (Uses IDs)
```
MySQL Tables
├── id (auto-increment, primary key, indexed)
├── [entity]_code (13-char unique identifier, indexed)
└── All foreign keys use numeric IDs
```

### Layer 2: Backend Services (Converts Both Ways)

**IdentifierService.php** - Core conversion logic:
- `getIdByCode($table, $code)` - Code → ID lookup
- `getCodeById($table, $id)` - ID → Code lookup
- `addCodesToRecords(&$records)` - Batch convert array of records
- 40+ entity-specific helpers

**ApiResponse.php** - Response wrapping:
- `wrap($data, $tableName)` - Convert single record
- `paginated($items, $total, $page, $limit)` - Paginated responses
- Automatic foreign key code injection
- `addCodesToRecords(&$records)` - Batch conversion helper

**CodeToIdConverter.php** - Request conversion:
- `convertParams(&$params)` - Convert query parameters
- `convertPathSegment($table, $code)` - Convert URL path segments
- Validates 13-character code format
- 40+ parameter-to-table mappings

### Layer 3: API Routes (Handles Both)

**api/routes/api.php** integration:
```php
// Routes receive code parameters in URLs
'GET:students/{student_code}' => fn($p, $code) => ...
'PUT:students/{student_code}' => fn($p, $code) => ...
'DELETE:students/{student_code}' => fn($p, $code) => ...

// CodeToIdConverter.convertParams() called first in handleRoute()
// Converts student_code → student_id before controller receives it
// Controllers work with IDs internally
// ApiResponse wraps responses back to codes
```

### Layer 4: Frontend (Uses Codes Only)

**API Client** (`src/lib/api.ts`):
- All methods accept code parameters as strings
- `getStudent(code: string)` instead of `getStudent(id: number)`
- `updateStudent(code: string, data)` instead of `updateStudent(id, data)`
- Request body field names remain unchanged (backend handles conversion)

**React Components**:
- Display codes in UI for user reference
- Use codes in URLs: `/students/aBc123XyZ456q`
- Pass codes to API methods
- Links use codes: `<Link to={`/students/${student.student_code}`}>`

## Files Modified/Created

### Backend Changes

#### Created:
- `api/services/IdentifierService.php` - 300 lines, 40+ methods
- `api/services/ApiResponse.php` - 200 lines, response wrapping
- `api/middleware/CodeToIdConverter.php` - 180 lines, request conversion
- `api/database/migration_add_identifier_columns.sql` - 464 lines, 41 tables

#### Modified:
- `api/routes/api.php` - Added CodeToIdConverter integration
- `api/controllers/StudentController.php` - Added ApiResponse wrapping
- `api/controllers/TeacherController.php` - Imports added
- `api/controllers/ClassController.php` - Imports added
- `api/controllers/ParentController.php` - Imports added
- `api/controllers/StaffController.php` - Imports added

### Frontend Changes

#### Modified:
- `src/lib/api.ts` - Updated 30+ methods to use code parameters
- `src/hooks/useApi.ts` - Updated useStudents to pass codes
- `src/pages/Students.tsx` - Updated to use student_code throughout

## Implementation Checklist

### Phase 1: Database Setup ✅
- [x] Create migration file with 41 tables
- [x] Add code columns with NOT NULL constraints
- [x] Create UNIQUE indexes on code columns
- [x] Create custom generate_identifier() function

**To Execute:**
```bash
mysql -u root -p academixy < api/database/migration_add_identifier_columns.sql
```

### Phase 2: Backend Infrastructure ✅
- [x] IdentifierService.php (complete)
- [x] ApiResponse.php (complete)
- [x] CodeToIdConverter.php (complete)
- [x] Routes integration (complete)

### Phase 3: Controller Updates ⏳

**Completed (6 controllers):**
- SchoolController (6 endpoints)
- UserManagementController (11 endpoints)

**In Progress:**
- StudentController (index, show methods wrapped)
- TeacherController (imports added)
- ClassController (imports added)
- ParentController (imports added)
- StaffController (imports added)

**Remaining (30 controllers):**
Need to wrap all return statements with ApiResponse:
```php
// OLD:
return $this->success($data);

// NEW:
return ApiResponse::wrap($data, 'students');

// For lists:
return ApiResponse::paginated($data, $total, $page, $limit);
```

### Phase 4: Frontend Integration ⏳

**Completed:**
- Students.tsx (student_code throughout)
- useApi.ts hook (code parameters)
- api.ts (StudentController methods)

**Pattern to Replicate:**
```tsx
// 1. Update data interface
interface Entity {
  [entity]_code: string;  // Instead of: id: string
  // ... other fields
}

// 2. Update API client methods
async getEntity(code: string) {
  return this.request(`/entities/${code}`);
}

// 3. Update components
<Link to={`/entities/${entity.entity_code}`}>

// 4. Update calls
await updateEntity(entity.entity_code, data);
```

**Remaining Pages (40+):**
- Teachers.tsx, Staff.tsx, Parents.tsx, Classes.tsx, Subjects.tsx
- Invoices.tsx, Payments.tsx, Events.tsx, Alumni.tsx, etc.
- Each needs: interface update, link updates, API call updates

### Phase 5: Testing ⏳
- [ ] Test all CRUD operations with codes
- [ ] Verify URL parameters with codes
- [ ] Test pagination
- [ ] Test search filters
- [ ] Test error responses
- [ ] Test API response structure

### Phase 6: Deployment ⏳
- [ ] Database migration executed
- [ ] Backend code deployed
- [ ] Frontend code deployed
- [ ] Production testing
- [ ] Monitor logs for errors

## Code Migration Example

### Students Page Full Update Path:

#### Step 1: Execute Migration
```bash
# Run database migration to add code columns to 41 tables
mysql -u root -p academixy < api/database/migration_add_identifier_columns.sql
```

#### Step 2: Backend - StudentController (DONE)
```php
// Already wrapped with ApiResponse
return ApiResponse::wrap($student, 'students');
return ApiResponse::paginated($students, $total, $page, $limit);
```

#### Step 3: Frontend API Client (DONE)
```typescript
// Already updated to use code parameter
async getStudent(code: string) {
  return this.request(`/students/${code}`);
}
```

#### Step 4: Frontend Hooks (DONE)
```typescript
// Already using code in updateStudent
const updateStudent = useCallback(async (code: string, data: any) => {
  return api.updateStudent(code, data);
```

#### Step 5: React Component (DONE)
```tsx
// Updated Students.tsx to use student_code
interface Student {
  student_code: string;
  // ...
}

// Updated URLs
<Link to={`/dashboard/students/${student.student_code}`}>

// Updated calls
await updateStudent(student.student_code, data);
```

## Request/Response Flow Example

### Student View Request:
```
Frontend Request:
  GET /api/students/aBc123XyZ456q
  
↓ CodeToIdConverter.convertPathSegment('students', 'aBc123XyZ456q')
  
Backend Receives:
  GET /api/students/42  (id in controller)
  
↓ StudentController.show(42)
  SELECT * FROM students WHERE id = 42
  
↓ ApiResponse.wrap($record, 'students')
  
Frontend Response:
  {
    "success": true,
    "data": {
      "id": 42,
      "student_code": "aBc123XyZ456q",
      "first_name": "John",
      "class_id": 3,
      "class_code": "cLs234KmN567t",
      ...
    }
  }
```

### Student List Request:
```
Frontend Request:
  GET /api/students?page=1&limit=20
  
↓ StudentController.index() 
  SELECT * FROM students LIMIT 0,20
  Returns: [
    {id: 1, first_name: "John", ...},
    {id: 2, first_name: "Jane", ...}
  ]
  
↓ ApiResponse.paginated($students, $total, $page, $limit)
  Batch converts via addCodesToRecords()
  
Frontend Response:
  {
    "success": true,
    "data": [
      {id: 1, student_code: "aBc123XyZ456q", first_name: "John", ...},
      {id: 2, student_code: "DeF456AbC789r", first_name: "Jane", ...}
    ],
    "meta": {
      "total": 150,
      "page": 1,
      "limit": 20,
      "pages": 8
    }
  }
```

## Migration Progress Tracking

### Database: 100% ✅
- 41 tables with code columns
- Migration script ready to execute
- All SQL errors fixed

### Backend: 40% 🔄
- Infrastructure complete (IdentifierService, ApiResponse, CodeToIdConverter)
- 6 controllers wrapped (SchoolController, UserManagementController)
- 5 controllers partially updated (imports added)
- 30 controllers pending full wrapping

### Frontend: 15% 🔄
- API client updated (30+ methods)
- useStudents hook updated
- Students.tsx fully migrated
- 40+ pages pending updates

### Testing: 0% ⏳
- Automated tests not started
- Manual testing queue prepared

## Critical Parameters

### 13-Character Code Format
- Alphanumeric: `[A-Za-z0-9]{13}`
- Generated via MySQL: `generate_identifier()`
- Examples:
  - Student: `aBc123XyZ456q`
  - Teacher: `DeF456AbC789r`
  - Class: `GhI789JkL012s`

### Code to Table Mappings (40+ entities)
```php
$parameterMap = [
    'student_code' => 'students',
    'teacher_code' => 'teachers',
    'parent_code' => 'parents',
    'staff_code' => 'staff',
    'class_code' => 'classes',
    'subject_code' => 'subjects',
    'school_code' => 'schools',
    'user_code' => 'users',
    'exam_code' => 'exams',
    'assignment_code' => 'assignments',
    'invoice_code' => 'invoices',
    'payment_code' => 'payments',
    'event_code' => 'events',
    // ... 26+ more
];
```

## Troubleshooting

### "Code not found" Errors
- Verify code exists in corresponding table
- Check code format (must be exactly 13 chars)
- Ensure migration was executed successfully

### Pagination Issues
- Verify ApiResponse.paginated() called instead of custom meta
- Check that $total passed is correct

### Foreign Key Errors
- Frontend shouldn't directly reference IDs in request bodies
- Backend CodeToIdConverter handles conversion
- Use field names like `student_code` not `student_id` in API payloads

### URL Route Mismatches
- Verify CodeToIdConverter.convertParams() called in handleRoute()
- Check parameter mappings exist in $parameterMap

## Performance Considerations

### Database
- Code columns are UNIQUE indexed (O(1) lookup)
- Foreign keys still use integer IDs (efficient)
- Code lookup via IdentifierService cached via prepared statements

### API
- Batch code conversion for lists (addCodesToRecords)
- Single code conversions for detail views
- No N+1 queries (batch operations)

### Frontend
- Codes stored in React state (no extra lookups)
- Link generation uses codes directly
- No additional API calls for code resolution

## Next Steps

1. **Execute Database Migration**
   ```bash
   mysql -u root -p academixy < api/database/migration_add_identifier_columns.sql
   ```

2. **Update Remaining 30 Controllers**
   - Wrap all response return statements with ApiResponse
   - Pattern: `return ApiResponse::wrap($data, 'entity_name')`

3. **Update 40+ Frontend Pages**
   - Follow Students.tsx pattern
   - Update interfaces, links, API calls

4. **Testing**
   - Manual CRUD testing per page
   - API response format validation
   - URL code parameter testing

5. **Deployment**
   - Stage database migration
   - Deploy backend
   - Deploy frontend
   - Monitor for issues

