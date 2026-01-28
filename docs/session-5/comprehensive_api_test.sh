#!/bin/bash
# ============================================================================
# COMPREHENSIVE API TEST SUITE
# Tests all CRUD operations on the deployed backend
# ============================================================================

API_URL="https://www.academixy.com/api"
TOKEN="eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
SCHOOL_ID="1"

# Colors
GREEN='\033[0;32m'
RED='\033[0;31m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Test counters
TESTS_PASSED=0
TESTS_FAILED=0
TOTAL_TESTS=0

# Helper function
test_endpoint() {
    local method=$1
    local endpoint=$2
    local data=$3
    local description=$4
    
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    echo -e "\n${YELLOW}[TEST $TOTAL_TESTS]${NC} $method $endpoint - $description"
    
    if [ -z "$data" ]; then
        response=$(curl -s -X $method "$API_URL$endpoint" \
            -H "Authorization: Bearer $TOKEN" \
            -H "X-School-ID: $SCHOOL_ID" \
            -H "Content-Type: application/json")
    else
        response=$(curl -s -X $method "$API_URL$endpoint" \
            -H "Authorization: Bearer $TOKEN" \
            -H "X-School-ID: $SCHOOL_ID" \
            -H "Content-Type: application/json" \
            -d "$data")
    fi
    
    # Check if success
    if echo "$response" | grep -q '"success":true'; then
        echo -e "${GREEN}✅ PASS${NC}"
        echo "$response" | head -c 200
        TESTS_PASSED=$((TESTS_PASSED + 1))
        return 0
    else
        echo -e "${RED}❌ FAIL${NC}"
        echo "$response" | head -c 200
        TESTS_FAILED=$((TESTS_FAILED + 1))
        return 1
    fi
}

# ============================================================================
# PHASE 1: TEST GET ENDPOINTS
# ============================================================================
echo -e "\n${CYAN}=== PHASE 1: GET ENDPOINTS ===${NC}"

test_endpoint "GET" "/students" "" "List all students"
test_endpoint "GET" "/teachers" "" "List all teachers"
test_endpoint "GET" "/classes" "" "List all classes"
test_endpoint "GET" "/subjects" "" "List all subjects"
test_endpoint "GET" "/events" "" "List all events"

# ============================================================================
# PHASE 2: TEST POST ENDPOINTS (Code Generation)
# ============================================================================
echo -e "\n${CYAN}=== PHASE 2: POST ENDPOINTS (Code Generation) ===${NC}"

# Create Student
STUDENT_DATA='{
    "first_name": "John",
    "last_name": "Doe",
    "email": "john.doe.'$(date +%s)'@school.com",
    "phone": "0123456789",
    "date_of_birth": "2010-05-15",
    "gender": "male",
    "grade": "Grade 10",
    "class_id": 1
}'
test_endpoint "POST" "/students" "$STUDENT_DATA" "Create student with code generation"

# Create Teacher
TEACHER_DATA='{
    "first_name": "Jane",
    "last_name": "Smith",
    "email": "jane.smith.'$(date +%s)'@school.com",
    "phone": "0987654321",
    "qualification": "Bachelor of Education",
    "hire_date": "'$(date +%Y-%m-%d)'",
    "salary": 50000
}'
test_endpoint "POST" "/teachers" "$TEACHER_DATA" "Create teacher with code generation"

# Create Class
CLASS_DATA='{
    "name": "Class 11A",
    "grade": "11",
    "section": "A",
    "capacity": 30
}'
test_endpoint "POST" "/classes" "$CLASS_DATA" "Create class with code generation"

# Create Subject
SUBJECT_DATA='{
    "name": "Physics",
    "code": "PHYS",
    "description": "Physics curriculum"
}'
test_endpoint "POST" "/subjects" "$SUBJECT_DATA" "Create subject with code generation"

# Create Event
EVENT_DATA='{
    "title": "Test Event",
    "description": "Test event description",
    "start_date": "'$(date -d '+1 day' +%Y-%m-%d)'",
    "event_type": "academic"
}'
test_endpoint "POST" "/events" "$EVENT_DATA" "Create event with code generation"

# Create Admission
ADMISSION_DATA='{
    "school_id": 1,
    "first_name": "TestApplicant",
    "last_name": "Student",
    "grade_applying": "Grade 1",
    "parent_name": "Test Parent",
    "parent_phone": "0123456789"
}'
test_endpoint "POST" "/admissions" "$ADMISSION_DATA" "Create admission with code generation"

# Create Invoice
INVOICE_DATA='{
    "student_id": 1,
    "due_date": "'$(date -d '+30 days' +%Y-%m-%d)'",
    "items": [
        {
            "description": "Tuition Fee",
            "quantity": 1,
            "unit_price": 10000
        }
    ],
    "discount": 0,
    "vat_rate": 15
}'
test_endpoint "POST" "/invoices" "$INVOICE_DATA" "Create invoice with code generation"

# Create Payment
PAYMENT_DATA='{
    "school_id": 1,
    "student_id": 1,
    "amount": 10000,
    "payment_date": "'$(date +%Y-%m-%d)'",
    "payment_method": "cash",
    "reference": "TEST001"
}'
test_endpoint "POST" "/payments" "$PAYMENT_DATA" "Create payment with code generation"

# ============================================================================
# PHASE 3: TEST PUT ENDPOINTS (Updates)
# ============================================================================
echo -e "\n${CYAN}=== PHASE 3: PUT ENDPOINTS (Updates) ===${NC}"

UPDATE_DATA='{
    "first_name": "John",
    "last_name": "UpdatedDoe",
    "email": "john.updated@school.com",
    "status": "active"
}'
test_endpoint "PUT" "/students/1" "$UPDATE_DATA" "Update student"

UPDATE_DATA='{
    "first_name": "Jane",
    "last_name": "UpdatedSmith",
    "qualification": "Master of Education",
    "salary": 60000
}'
test_endpoint "PUT" "/teachers/1" "$UPDATE_DATA" "Update teacher"

# ============================================================================
# PHASE 4: TEST DELETE ENDPOINTS (Soft Delete)
# ============================================================================
echo -e "\n${CYAN}=== PHASE 4: DELETE ENDPOINTS (Soft Delete) ===${NC}"

test_endpoint "DELETE" "/students/2" "" "Delete student (soft delete)"
test_endpoint "DELETE" "/teachers/2" "" "Delete teacher (soft delete)"
test_endpoint "DELETE" "/classes/2" "" "Delete class (soft delete)"

# ============================================================================
# SUMMARY
# ============================================================================
echo -e "\n${CYAN}=== TEST SUMMARY ===${NC}"
echo -e "Total Tests: $TOTAL_TESTS"
echo -e "${GREEN}Passed: $TESTS_PASSED${NC}"
echo -e "${RED}Failed: $TESTS_FAILED${NC}"

if [ $TESTS_FAILED -eq 0 ]; then
    echo -e "\n${GREEN}🎉 ALL TESTS PASSED! ✅${NC}"
    exit 0
else
    echo -e "\n${RED}⚠️  SOME TESTS FAILED${NC}"
    exit 1
fi
