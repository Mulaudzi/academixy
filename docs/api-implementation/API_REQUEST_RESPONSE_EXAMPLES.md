# API Request/Response Examples

## Overview
This document shows real examples of how to use the new code-based API.

---

## Schools API

### GET - List All Schools
**Request:**
```bash
curl -X GET "http://localhost/api/schools?page=1&limit=20&search=primary" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Retrieved successfully",
  "data": [
    {
      "id": 1,
      "school_code": "aBc123XyZ456q",
      "name": "Primary School A",
      "email": "school@example.com",
      "phone": "+1234567890",
      "address": "123 Main St",
      "city": "New York",
      "state": "NY",
      "country": "USA",
      "postal_code": "10001",
      "school_group_id": null,
      "status": "active",
      "total_students": 450,
      "total_teachers": 35,
      "total_staff": 20,
      "created_at": "2024-01-15T10:30:00Z",
      "updated_at": "2024-01-20T14:45:00Z"
    },
    {
      "id": 2,
      "school_code": "DeF789AbC123r",
      "name": "Primary School B",
      "email": "schoolb@example.com",
      "phone": "+1234567891",
      "address": "456 Oak Ave",
      "city": "Boston",
      "state": "MA",
      "country": "USA",
      "postal_code": "02101",
      "school_group_id": null,
      "status": "active",
      "total_students": 380,
      "total_teachers": 30,
      "total_staff": 18,
      "created_at": "2024-01-16T09:00:00Z",
      "updated_at": "2024-01-19T11:20:00Z"
    }
  ],
  "meta": {
    "total": 2,
    "page": 1,
    "limit": 20,
    "pages": 1
  }
}
```

### GET - Get Single School
**Request:**
```bash
curl -X GET "http://localhost/api/schools/aBc123XyZ456q" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Success",
  "data": {
    "id": 1,
    "school_code": "aBc123XyZ456q",
    "name": "Primary School A",
    "email": "school@example.com",
    "phone": "+1234567890",
    "address": "123 Main St",
    "city": "New York",
    "state": "NY",
    "country": "USA",
    "postal_code": "10001",
    "school_group_id": null,
    "status": "active",
    "total_students": 450,
    "total_teachers": 35,
    "total_staff": 20,
    "total_classes": 15,
    "created_at": "2024-01-15T10:30:00Z",
    "updated_at": "2024-01-20T14:45:00Z"
  }
}
```

### GET - School Statistics
**Request:**
```bash
curl -X GET "http://localhost/api/schools/aBc123XyZ456q/stats" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Success",
  "data": {
    "total_students": 450,
    "total_teachers": 35,
    "total_staff": 20,
    "total_classes": 15,
    "pending_payments": 125000.00
  }
}
```

### POST - Create School
**Request:**
```bash
curl -X POST "http://localhost/api/schools" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "High School C",
    "email": "highschoolc@example.com",
    "phone": "+1234567892",
    "address": "789 Pine Rd",
    "city": "Chicago",
    "state": "IL",
    "country": "USA",
    "postal_code": "60601"
  }'
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "School created successfully",
  "data": {
    "id": 3,
    "school_code": "GhI456JkL789s",
    "name": "High School C",
    "email": "highschoolc@example.com",
    "phone": "+1234567892",
    "address": "789 Pine Rd",
    "city": "Chicago",
    "state": "IL",
    "country": "USA",
    "postal_code": "60601",
    "school_group_id": null,
    "status": "active",
    "created_at": "2024-01-21T09:00:00Z",
    "updated_at": "2024-01-21T09:00:00Z"
  }
}
```

### PUT - Update School
**Request:**
```bash
curl -X PUT "http://localhost/api/schools/aBc123XyZ456q" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Primary School A - Updated",
    "phone": "+1234567893"
  }'
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "School updated successfully",
  "data": {
    "id": 1,
    "school_code": "aBc123XyZ456q",
    "name": "Primary School A - Updated",
    "email": "school@example.com",
    "phone": "+1234567893",
    "address": "123 Main St",
    "city": "New York",
    "state": "NY",
    "country": "USA",
    "postal_code": "10001",
    "updated_at": "2024-01-21T10:30:00Z"
  }
}
```

### DELETE - Delete School
**Request:**
```bash
curl -X DELETE "http://localhost/api/schools/aBc123XyZ456q" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "School deleted successfully",
  "data": null
}
```

---

## Users API

### GET - List All Users
**Request:**
```bash
curl -X GET "http://localhost/api/users?page=1&limit=20&role=teacher&status=active" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Retrieved successfully",
  "data": [
    {
      "id": 5,
      "user_code": "MnO012PqR345t",
      "first_name": "John",
      "last_name": "Smith",
      "email": "john.smith@example.com",
      "phone": "+1111111111",
      "status": "active",
      "roles": "teacher,staff",
      "accessible_schools": 2,
      "created_at": "2024-01-15T08:00:00Z",
      "updated_at": "2024-01-20T15:30:00Z"
    },
    {
      "id": 6,
      "user_code": "StU678VwX901u",
      "first_name": "Jane",
      "last_name": "Doe",
      "email": "jane.doe@example.com",
      "phone": "+1111111112",
      "status": "active",
      "roles": "admin",
      "accessible_schools": 3,
      "created_at": "2024-01-14T07:00:00Z",
      "updated_at": "2024-01-19T14:20:00Z"
    }
  ],
  "meta": {
    "total": 2,
    "page": 1,
    "limit": 20,
    "pages": 1
  }
}
```

### GET - Get Single User
**Request:**
```bash
curl -X GET "http://localhost/api/users/MnO012PqR345t" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Success",
  "data": {
    "id": 5,
    "user_code": "MnO012PqR345t",
    "first_name": "John",
    "last_name": "Smith",
    "email": "john.smith@example.com",
    "phone": "+1111111111",
    "status": "active",
    "avatar": "https://api.example.com/avatars/john_smith.jpg",
    "roles": "teacher,staff",
    "school_codes": "aBc123XyZ456q,DeF789AbC123r",
    "school_names": "Primary School A,Secondary School B",
    "created_at": "2024-01-15T08:00:00Z",
    "updated_at": "2024-01-20T15:30:00Z"
  }
}
```

### GET - User's Schools
**Request:**
```bash
curl -X GET "http://localhost/api/users/MnO012PqR345t/schools" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Success",
  "data": [
    {
      "id": 1,
      "school_code": "aBc123XyZ456q",
      "name": "Primary School A",
      "role_in_school": "teacher",
      "is_primary": true,
      "access_level": "edit",
      "department": "Mathematics",
      "access_expires_at": null
    },
    {
      "id": 2,
      "school_code": "DeF789AbC123r",
      "name": "Secondary School B",
      "role_in_school": "teacher",
      "is_primary": false,
      "access_level": "view",
      "department": "Science",
      "access_expires_at": "2024-06-30T23:59:59Z"
    }
  ]
}
```

### POST - Create User
**Request:**
```bash
curl -X POST "http://localhost/api/users" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "first_name": "Alice",
    "last_name": "Johnson",
    "email": "alice.johnson@example.com",
    "password": "SecurePassword123!",
    "phone": "+1111111113",
    "school_id": "aBc123XyZ456q",
    "role_in_school": "teacher",
    "is_primary": true,
    "roles": [2, 3]
  }'
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "User created successfully",
  "data": {
    "id": 7,
    "user_code": "YzA234BcD567v",
    "first_name": "Alice",
    "last_name": "Johnson",
    "email": "alice.johnson@example.com",
    "phone": "+1111111113",
    "status": "active",
    "roles": "teacher,staff",
    "created_at": "2024-01-21T09:00:00Z"
  }
}
```

### POST - Add User to School
**Request:**
```bash
curl -X POST "http://localhost/api/users/MnO012PqR345t/schools" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "school_id": "GhI456JkL789s",
    "role_in_school": "admin",
    "is_primary": false,
    "access_level": "full"
  }'
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "User added to school",
  "data": [
    {
      "id": 1,
      "school_code": "aBc123XyZ456q",
      "name": "Primary School A",
      "role_in_school": "teacher"
    },
    {
      "id": 2,
      "school_code": "DeF789AbC123r",
      "name": "Secondary School B",
      "role_in_school": "teacher"
    },
    {
      "id": 3,
      "school_code": "GhI456JkL789s",
      "name": "High School C",
      "role_in_school": "admin"
    }
  ]
}
```

### DELETE - Remove User from School
**Request:**
```bash
curl -X DELETE "http://localhost/api/users/MnO012PqR345t/schools/GhI456JkL789s" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "User removed from school",
  "data": [
    {
      "id": 1,
      "school_code": "aBc123XyZ456q",
      "name": "Primary School A",
      "role_in_school": "teacher"
    },
    {
      "id": 2,
      "school_code": "DeF789AbC123r",
      "name": "Secondary School B",
      "role_in_school": "teacher"
    }
  ]
}
```

---

## Students API (Updated)

### GET - List Students
**Request:**
```bash
curl -X GET "http://localhost/api/students?page=1&limit=50&class_code=aBc123XyZ456q" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Retrieved successfully",
  "data": [
    {
      "id": 10,
      "student_code": "EfG890HiJ123w",
      "first_name": "Michael",
      "last_name": "Brown",
      "email": "michael.brown@example.com",
      "user_id": 8,
      "user_code": "EfG890HiJ123x",
      "school_id": 1,
      "school_code": "aBc123XyZ456q",
      "class_id": 5,
      "class_code": "KlM456NoP789y",
      "class_name": "Class 10A",
      "admission_number": "STU0001",
      "status": "active",
      "created_at": "2024-01-10T10:00:00Z"
    },
    {
      "id": 11,
      "student_code": "QrS012TuV345z",
      "first_name": "Sarah",
      "last_name": "Wilson",
      "email": "sarah.wilson@example.com",
      "user_id": 9,
      "user_code": "WxY678ZaB901aa",
      "school_id": 1,
      "school_code": "aBc123XyZ456q",
      "class_id": 5,
      "class_code": "KlM456NoP789y",
      "class_name": "Class 10A",
      "admission_number": "STU0002",
      "status": "active",
      "created_at": "2024-01-11T09:30:00Z"
    }
  ],
  "meta": {
    "total": 450,
    "page": 1,
    "limit": 50,
    "pages": 9
  }
}
```

### GET - Get Single Student
**Request:**
```bash
curl -X GET "http://localhost/api/students/EfG890HiJ123w" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Success",
  "data": {
    "id": 10,
    "student_code": "EfG890HiJ123w",
    "first_name": "Michael",
    "last_name": "Brown",
    "email": "michael.brown@example.com",
    "user_id": 8,
    "user_code": "EfG890HiJ123x",
    "school_id": 1,
    "school_code": "aBc123XyZ456q",
    "class_id": 5,
    "class_code": "KlM456NoP789y",
    "admission_number": "STU0001",
    "date_of_birth": "2008-05-15",
    "gender": "Male",
    "status": "active",
    "created_at": "2024-01-10T10:00:00Z",
    "updated_at": "2024-01-20T14:00:00Z"
  }
}
```

### PUT - Update Student
**Request:**
```bash
curl -X PUT "http://localhost/api/students/EfG890HiJ123w" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "first_name": "Michael",
    "last_name": "Brown",
    "status": "active"
  }'
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Student updated successfully",
  "data": {
    "id": 10,
    "student_code": "EfG890HiJ123w",
    "first_name": "Michael",
    "last_name": "Brown",
    "status": "active",
    "updated_at": "2024-01-21T10:15:00Z"
  }
}
```

### DELETE - Delete Student
**Request:**
```bash
curl -X DELETE "http://localhost/api/students/EfG890HiJ123w" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response (200 OK):**
```json
{
  "success": true,
  "message": "Student deleted successfully",
  "data": null
}
```

---

## Error Response Examples

### 404 - Not Found
**Request:**
```bash
curl -X GET "http://localhost/api/students/InvalidCode123" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

**Response (404 Not Found):**
```json
{
  "success": false,
  "message": "Student not found",
  "code": "NOT_FOUND"
}
```

### 403 - Forbidden
**Request:**
```bash
curl -X DELETE "http://localhost/api/students/EfG890HiJ123w" \
  -H "Authorization: Bearer WEAK_TOKEN"
```

**Response (403 Forbidden):**
```json
{
  "success": false,
  "message": "Access denied",
  "code": "FORBIDDEN"
}
```

### 400 - Bad Request
**Request:**
```bash
curl -X POST "http://localhost/api/schools" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "School"
  }'
```

**Response (400 Bad Request):**
```json
{
  "success": false,
  "message": "Field email is required",
  "code": "VALIDATION_ERROR"
}
```

### 409 - Duplicate
**Request:**
```bash
curl -X POST "http://localhost/api/users" \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{
    "first_name": "John",
    "last_name": "Doe",
    "email": "existing@example.com",
    "password": "Password123!"
  }'
```

**Response (409 Conflict):**
```json
{
  "success": false,
  "message": "Email already exists",
  "code": "DUPLICATE"
}
```

---

## Key Points

### URL Pattern Change
```
Before: /api/students/42
After:  /api/students/aBc123XyZ456q
```

### Response Content Change
```
Before: { "id": 42, "name": "John" }
After:  { "id": 42, "student_code": "aBc123XyZ456q", "name": "John" }
```

### Important Notes
- All codes are **case-sensitive**
- All codes are **13 characters long**
- Codes can be copied directly from responses
- Internal `id` is still returned but should not be used in URLs
- IDs are useful only for internal references in response data
