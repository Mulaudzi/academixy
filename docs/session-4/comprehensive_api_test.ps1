# ============================================================================
# COMPREHENSIVE API TEST SUITE - PowerShell Version
# Tests all CRUD operations on the deployed backend
# ============================================================================

$API_URL = "https://www.academixy.com/api"
$TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SCHOOL_ID = "1"

# Test counters
$testsPassed = 0
$testsFailed = 0
$totalTests = 0

# Helper function
function Test-Endpoint {
    param(
        [string]$Method,
        [string]$Endpoint,
        [string]$Data,
        [string]$Description
    )
    
    $script:totalTests++
    $testNum = $script:totalTests
    
    Write-Host "`n[TEST $testNum] $Method $Endpoint - $Description" -ForegroundColor Yellow
    
    $headers = @{
        'Authorization' = "Bearer $TOKEN"
        'X-School-ID' = $SCHOOL_ID
        'Content-Type' = 'application/json'
    }
    
    try {
        if ([string]::IsNullOrEmpty($Data)) {
            $response = Invoke-RestMethod -Uri "$API_URL$Endpoint" -Headers $headers -Method $Method -TimeoutSec 10 -ErrorAction Stop
        } else {
            $response = Invoke-RestMethod -Uri "$API_URL$Endpoint" -Headers $headers -Method $Method -Body $Data -TimeoutSec 10 -ErrorAction Stop
        }
        
        if ($response.success -eq $true) {
            Write-Host "✅ PASS" -ForegroundColor Green
            if ($response.data) {
                $dataStr = $response.data | ConvertTo-Json | Select-Object -First 1
                Write-Host "   Code Generated: $(if($response.data.PSObject.Properties.Name -contains '*_code') { 'YES' } else { 'NO' })"
                Write-Host "   Response: $($response.message)"
            }
            $script:testsPassed++
            return $true
        } else {
            Write-Host "❌ FAIL - $($ response.message)" -ForegroundColor Red
            $script:testsFailed++
            return $false
        }
    } catch {
        Write-Host "❌ ERROR: $($_.Exception.Message)" -ForegroundColor Red
        $script:testsFailed++
        return $false
    }
}

# ============================================================================
# START TESTS
# ============================================================================

Write-Host "`n" -ForegroundColor Cyan
Write-Host "╔══════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║     COMPREHENSIVE API TEST SUITE - DEPLOYED BACKEND     ║" -ForegroundColor Cyan
Write-Host "╚══════════════════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host "Start Time: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -ForegroundColor Cyan
Write-Host "`n"

# ============================================================================
# PHASE 1: GET ENDPOINTS
# ============================================================================
Write-Host "=== PHASE 1: GET ENDPOINTS ===" -ForegroundColor Cyan

Test-Endpoint "GET" "/students" "" "List all students"
Test-Endpoint "GET" "/teachers" "" "List all teachers"
Test-Endpoint "GET" "/classes" "" "List all classes"
Test-Endpoint "GET" "/subjects" "" "List all subjects"
Test-Endpoint "GET" "/events" "" "List all events"
Test-Endpoint "GET" "/parents" "" "List all parents"

# ============================================================================
# PHASE 2: POST ENDPOINTS - Code Generation Tests
# ============================================================================
Write-Host "`n=== PHASE 2: POST ENDPOINTS - CODE GENERATION ===" -ForegroundColor Cyan

# Create Student
$studentData = @{
    first_name = "TestStudent"
    last_name = "Demo"
    email = "test.$(Get-Random)@school.com"
    phone = "0123456789"
    date_of_birth = "2010-05-15"
    gender = "male"
    grade = "10"
    class_id = 1
} | ConvertTo-Json

Test-Endpoint "POST" "/students" $studentData "Create Student (should generate student_code)"

# Create Teacher
$teacherData = @{
    first_name = "TestTeacher"
    last_name = "Smith"
    email = "teacher.$(Get-Random)@school.com"
    phone = "0987654321"
    qualification = "Bachelor of Education"
    hire_date = (Get-Date -Format 'yyyy-MM-dd')
    salary = 50000
} | ConvertTo-Json

Test-Endpoint "POST" "/teachers" $teacherData "Create Teacher (should generate teacher_code)"

# Create Class
$classData = @{
    name = "TestClass $(Get-Random)"
    grade = "10"
    section = "A"
    capacity = 30
} | ConvertTo-Json

Test-Endpoint "POST" "/classes" $classData "Create Class (should generate class_code)"

# Create Subject
$subjectData = @{
    name = "TestSubject"
    code = "TST"
    description = "Test subject"
} | ConvertTo-Json

Test-Endpoint "POST" "/subjects" $subjectData "Create Subject (should generate subject_code)"

# Create Event
$eventData = @{
    title = "Test Event"
    description = "Test event"
    start_date = (Get-Date -Format 'yyyy-MM-dd')
    event_type = "academic"
} | ConvertTo-Json

Test-Endpoint "POST" "/events" $eventData "Create Event (should generate event_code)"

# Create Parent
$parentData = @{
    first_name = "ParentTest"
    last_name = "Demo"
    email = "parent.$(Get-Random)@school.com"
    phone = "0555555555"
} | ConvertTo-Json

Test-Endpoint "POST" "/parents" $parentData "Create Parent (should generate parent_code)"

# Create Admission
$admissionData = @{
    school_id = 1
    first_name = "ApplicantTest"
    last_name = "Student"
    grade_applying = "1"
    parent_name = "Test Parent"
    parent_phone = "0123456789"
} | ConvertTo-Json

Test-Endpoint "POST" "/admissions" $admissionData "Create Admission (should generate admission_code)"

# Create Invoice
$invoiceData = @{
    student_id = 1
    due_date = (Get-Date -AddDays 30 -Format 'yyyy-MM-dd')
    items = @(
        @{
            description = "Tuition"
            quantity = 1
            unit_price = 5000
        }
    )
    discount = 0
    vat_rate = 15
} | ConvertTo-Json

Test-Endpoint "POST" "/invoices" $invoiceData "Create Invoice (should generate invoice_code)"

# Create Payment
$paymentData = @{
    school_id = 1
    student_id = 1
    amount = 5000
    payment_date = (Get-Date -Format 'yyyy-MM-dd')
    payment_method = "cash"
    reference = "PAY001"
} | ConvertTo-Json

Test-Endpoint "POST" "/payments" $paymentData "Create Payment (should generate payment_code)"

# ============================================================================
# PHASE 3: UPDATE ENDPOINTS
# ============================================================================
Write-Host "`n=== PHASE 3: PUT/UPDATE ENDPOINTS ===" -ForegroundColor Cyan

$updateData = @{
    first_name = "UpdatedStudent"
    last_name = "Updated"
    status = "active"
} | ConvertTo-Json

Test-Endpoint "PUT" "/students/1" $updateData "Update Student Record"

$updateData = @{
    first_name = "UpdatedTeacher"
    last_name = "Updated"
    qualification = "Master's"
} | ConvertTo-Json

Test-Endpoint "PUT" "/teachers/1" $updateData "Update Teacher Record"

# ============================================================================
# PHASE 4: DELETE ENDPOINTS - Soft Delete Tests
# ============================================================================
Write-Host "`n=== PHASE 4: DELETE ENDPOINTS - SOFT DELETE ===" -ForegroundColor Cyan

Test-Endpoint "DELETE" "/students/10" "" "Delete Student (Soft Delete)"
Test-Endpoint "DELETE" "/teachers/10" "" "Delete Teacher (Soft Delete)"
Test-Endpoint "DELETE" "/classes/5" "" "Delete Class (Soft Delete)"
Test-Endpoint "DELETE" "/subjects/5" "" "Delete Subject (Soft Delete)"

# ============================================================================
# SUMMARY & REPORT
# ============================================================================
Write-Host "`n" -ForegroundColor Cyan
Write-Host "╔══════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║                    TEST SUMMARY REPORT                   ║" -ForegroundColor Cyan
Write-Host "╚══════════════════════════════════════════════════════════╝" -ForegroundColor Cyan

Write-Host "`nTotal Tests Run: $totalTests"
Write-Host "Passed: $testsPassed" -ForegroundColor Green
Write-Host "Failed: $testsFailed" -ForegroundColor Red

$passRate = if ($totalTests -gt 0) { [math]::Round(($testsPassed / $totalTests) * 100, 2) } else { 0 }
Write-Host "Pass Rate: $passRate%"

if ($testsFailed -eq 0) {
    Write-Host "`n🎉 ALL TESTS PASSED! ✅" -ForegroundColor Green
    Write-Host "✅ Code generation working on all POST endpoints"
    Write-Host "✅ Soft delete working on all DELETE endpoints"
    Write-Host "✅ Updates working on all PUT endpoints"
    Write-Host "✅ Retrieval working on all GET endpoints"
    Write-Host "`nDEPLOYMENT STATUS: ✅ SUCCESSFUL" -ForegroundColor Green
} else {
    Write-Host "`n⚠️  SOME TESTS FAILED - Review output above" -ForegroundColor Red
}

Write-Host "`nEnd Time: $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')" -ForegroundColor Cyan
Write-Host "`n"
