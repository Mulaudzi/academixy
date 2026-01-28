# Frontend Identifier Integration Guide

## Overview

The API now uses unique 13-character codes for all frontend-facing operations instead of auto-increment IDs. This provides better security and makes it impossible to guess entity IDs.

## Key Changes

### Backend Architecture
- **Internal IDs**: Auto-increment integers remain for performance and referential integrity
- **Frontend Codes**: New 13-character unique identifiers for all public API requests
- **Conversion Layer**: Automatic conversion between codes and IDs at API boundaries

### Response Format Changes

#### Before (Auto-increment IDs)
```json
{
  "id": 42,
  "name": "John Doe",
  "email": "john@example.com",
  "school_id": 5
}
```

#### After (With Codes)
```json
{
  "id": 42,
  "user_code": "aBc123XyZ456q",
  "name": "John Doe",
  "email": "john@example.com",
  "school_code": "DeF789AbC123r",
  "school_id": 5
}
```

### API Endpoint Changes

All GET/DELETE endpoints now use codes instead of IDs:

#### Students
```
GET  /api/students/{student_code}           # Get single student
PUT  /api/students/{student_code}           # Update student
DELETE /api/students/{student_code}         # Delete student

# Examples
GET  /api/students/aBc123XyZ456q
PUT  /api/students/aBc123XyZ456q -d {name: "Jane"}
DELETE /api/students/aBc123XyZ456q
```

#### Teachers
```
GET  /api/teachers/{teacher_code}
PUT  /api/teachers/{teacher_code}
DELETE /api/teachers/{teacher_code}
```

#### Schools
```
GET  /api/schools                           # List all schools
GET  /api/schools/{school_code}            # Get school details
PUT  /api/schools/{school_code}            # Update school
DELETE /api/schools/{school_code}          # Delete school
GET  /api/schools/{school_code}/stats      # Get school statistics
```

#### Users
```
GET  /api/users                                              # List all users
GET  /api/users/{user_code}                                # Get user
PUT  /api/users/{user_code}                                # Update user
DELETE /api/users/{user_code}                              # Delete user
GET  /api/users/{user_code}/schools                        # Get user's schools
POST /api/users/{user_code}/schools                        # Add user to school
DELETE /api/users/{user_code}/schools/{school_code}       # Remove user from school
POST /api/users/{user_code}/roles                          # Assign role
DELETE /api/users/{user_code}/roles/{role_id}            # Remove role
```

## Frontend Implementation

### 1. Update API Client

```typescript
// api.ts
import axios from 'axios';

const API_BASE = 'http://localhost:3000/api';

export const api = axios.create({
  baseURL: API_BASE,
  headers: {
    'Authorization': `Bearer ${localStorage.getItem('token')}`
  }
});

// Example: Fetch student by code
export const getStudent = (studentCode: string) => {
  return api.get(`/students/${studentCode}`);
};

// Example: Update student
export const updateStudent = (studentCode: string, data: any) => {
  return api.put(`/students/${studentCode}`, data);
};

// Example: Delete student
export const deleteStudent = (studentCode: string) => {
  return api.delete(`/students/${studentCode}`);
};
```

### 2. Update Component Data Flow

```typescript
// StudentList.tsx
import { useState, useEffect } from 'react';
import { getStudents } from '@/api/students';

export const StudentList = () => {
  const [students, setStudents] = useState([]);
  
  useEffect(() => {
    getStudents().then(res => {
      setStudents(res.data.data); // Contains student_code
    });
  }, []);
  
  const handleDelete = async (studentCode: string) => {
    await deleteStudent(studentCode);
    // Refresh list
    getStudents().then(res => setStudents(res.data.data));
  };
  
  return (
    <div>
      {students.map(student => (
        <div key={student.student_code}> {/* Use code as key! */}
          <h3>{student.name}</h3>
          <button 
            onClick={() => handleDelete(student.student_code)}
          >
            Delete
          </button>
          <a href={`/students/${student.student_code}`}>View</a>
        </div>
      ))}
    </div>
  );
};
```

### 3. Update Navigation Links

```typescript
// Before
<Link to={`/students/${student.id}`}>View Student</Link>

// After
<Link to={`/students/${student.student_code}`}>View Student</Link>
```

### 4. Update URL Parameters

```typescript
// StudentDetail.tsx
import { useParams } from 'react-router-dom';
import { getStudent, updateStudent, deleteStudent } from '@/api/students';

export const StudentDetail = () => {
  const { studentCode } = useParams<{ studentCode: string }>(); // Changed from studentId
  const [student, setStudent] = useState(null);
  
  useEffect(() => {
    getStudent(studentCode!).then(res => {
      setStudent(res.data.data);
    });
  }, [studentCode]);
  
  const handleUpdate = async (data: any) => {
    await updateStudent(studentCode!, data);
    getStudent(studentCode!).then(res => setStudent(res.data.data));
  };
  
  const handleDelete = async () => {
    await deleteStudent(studentCode!);
    // Navigate away
  };
  
  return (
    <div>
      <h1>{student?.name}</h1>
      <StudentForm 
        student={student} 
        onSubmit={handleUpdate}
        onDelete={handleDelete}
      />
    </div>
  );
};
```

### 5. Update Routes

```typescript
// App.tsx - Router Configuration
import { BrowserRouter, Routes, Route } from 'react-router-dom';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/students" element={<StudentList />} />
        <Route path="/students/:studentCode" element={<StudentDetail />} />
        
        <Route path="/teachers" element={<TeacherList />} />
        <Route path="/teachers/:teacherCode" element={<TeacherDetail />} />
        
        <Route path="/schools" element={<SchoolList />} />
        <Route path="/schools/:schoolCode" element={<SchoolDetail />} />
        
        <Route path="/users" element={<UserList />} />
        <Route path="/users/:userCode" element={<UserDetail />} />
      </Routes>
    </BrowserRouter>
  );
}
```

## Database Migration

Run the migration to add identifier columns:

```bash
# Via MySQL CLI
mysql -u root -p database_name < api/database/migration_add_identifier_columns.sql

# Or via PHP
php api/index.php?action=migrate&file=migration_add_identifier_columns
```

## Identifier Service Usage

The `IdentifierService` handles all ID ↔ Code conversions:

```php
<?php
require_once 'api/services/IdentifierService.php';

$service = new IdentifierService();

// Get ID from code
$studentId = $service->getStudentIdByCode('aBc123XyZ456q');

// Get code from ID
$studentCode = $service->getStudentCodeById(42);

// Generic methods
$id = $service->getIdByCode('students', 'aBc123XyZ456q');
$code = $service->getCodeById('students', 42);
```

## API Response Wrapper

The `ApiResponse` class automatically converts responses:

```php
<?php
require_once 'api/services/ApiResponse.php';

$apiResponse = new ApiResponse();

// Single record
$student = ['id' => 42, 'name' => 'John'];
$response = $apiResponse->wrap($student, 'students');
// Returns: ['id' => 42, 'student_code' => 'aBc123XyZ456q', 'name' => 'John']

// Multiple records with pagination
$students = [
  ['id' => 42, 'name' => 'John'],
  ['id' => 43, 'name' => 'Jane']
];
$response = $apiResponse->paginated($students, 100, 1, 20, 'students');
```

## Migration Checklist

### Phase 1: Database Setup
- [ ] Run identifier migration
- [ ] Verify all code columns created
- [ ] Verify unique indexes created
- [ ] Check for NULL values in code columns

### Phase 2: Backend API
- [ ] Import IdentifierService in controllers
- [ ] Import ApiResponse in controllers
- [ ] Update all GET/DELETE endpoints to use codes
- [ ] Update all POST/PUT to return wrapped responses
- [ ] Test all endpoints

### Phase 3: Frontend Update
- [ ] Update API client configuration
- [ ] Update all components to use codes
- [ ] Update navigation links
- [ ] Update route definitions
- [ ] Update tables (use code as key)
- [ ] Update modals and forms
- [ ] Update URL parameters

### Phase 4: Testing
- [ ] Integration testing (frontend ↔ backend)
- [ ] List page operations
- [ ] Detail page operations
- [ ] CRUD operations (create, read, update, delete)
- [ ] Export functionality
- [ ] Permissions verification
- [ ] Multi-school access

## Code Column Reference

| Entity | Code Column | Example |
|--------|------------|---------|
| Users | user_code | aBc123XyZ456q |
| Schools | school_code | DeF789AbC123r |
| Students | student_code | GhI456JkL789s |
| Teachers | teacher_code | MnO012PqR345t |
| Staff | staff_code | StU678VwX901u |
| Classes | class_code | YzA234BcD567v |
| Subjects | subject_code | EfG890HiJ123w |
| Invoices | invoice_code | KlM456NoP789x |
| Payments | payment_code | QrS012TuV345y |
| Events | event_code | WxY678ZaB901z |

## Security Considerations

1. **ID Exposure**: Frontend never exposes internal IDs
2. **Code Length**: 13-character codes provide sufficient entropy
3. **URL Safety**: Codes use alphanumeric characters only
4. **Uniqueness**: Guaranteed unique across entire table
5. **Unpredictability**: Random generation prevents enumeration
6. **Backward Compatibility**: Old IDs remain for internal use

## Backward Compatibility

During migration, the API can accept both IDs and codes:

```php
// This works with either ID or code
public function getStudent($identifier) {
  $studentId = is_numeric($identifier) 
    ? intval($identifier)
    : $this->identifierService->getStudentIdByCode($identifier);
    
  // ... fetch and return
}
```

## Common Errors and Solutions

### Error: "Code not found"
- Verify code is correct 13-character string
- Check code exists in database
- Verify correct table name

### Error: "Cannot find student with code xyz"
- Codes are case-sensitive
- Double-check exact code value
- Verify migration ran successfully

### Error: "ID vs Code mismatch"
- Don't mix IDs and codes in same request
- Update all API calls to use codes
- Check middleware for code conversion

## Support & Troubleshooting

### Verify Migration
```sql
SELECT COUNT(*) as codes_without_value 
FROM students 
WHERE student_code IS NULL;
-- Should return 0
```

### List All Codes
```sql
SELECT id, student_code, name FROM students LIMIT 10;
```

### Regenerate Codes (if needed)
```sql
UPDATE students SET student_code = generate_identifier() 
WHERE student_code IS NULL;
```

## Additional Resources

- [Schema Inspection Tool](api/schema.php)
- [Identifier Service](api/services/IdentifierService.php)
- [API Response Wrapper](api/services/ApiResponse.php)
- [School Controller](api/controllers/SchoolController.php)
- [User Management Controller](api/controllers/UserManagementController.php)
