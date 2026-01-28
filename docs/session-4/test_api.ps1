# Comprehensive API Test Suite - PowerShell
$API_URL = "https://www.academixy.com/api"
$TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SCHOOL_ID = "1"

$testsPassed = 0
$testsFailed = 0
$totalTests = 0

Write-Host "Starting API Tests..." -ForegroundColor Green
Write-Host ""

# Test GET endpoints
Write-Host "=== TESTING GET ENDPOINTS ===" -ForegroundColor Yellow

$endpoints = @("/students", "/teachers", "/classes", "/subjects", "/events")
foreach ($endpoint in $endpoints) {
    $totalTests++
    try {
        $response = Invoke-RestMethod -Uri "$API_URL$endpoint" -Headers @{
            'Authorization' = "Bearer $TOKEN"
            'X-School-ID' = $SCHOOL_ID
        } -Method GET -TimeoutSec 5 -ErrorAction Stop
        Write-Host "✅ GET $endpoint" -ForegroundColor Green
        $testsPassed++
    } catch {
        Write-Host "❌ GET $endpoint - $($_.Exception.Message)" -ForegroundColor Red
        $testsFailed++
    }
}

# Test POST endpoints
Write-Host "`n=== TESTING POST ENDPOINTS (Code Generation) ===" -ForegroundColor Yellow

# Create Student
$totalTests++
try {
    $data = @{
        first_name = "Test"
        last_name = "Student"
        email = "test$(Get-Random)@test.com"
        date_of_birth = "2010-05-15"
        gender = "male"
        grade = "10"
        class_id = 1
    } | ConvertTo-Json
    
    $response = Invoke-RestMethod -Uri "$API_URL/students" -Headers @{
        'Authorization' = "Bearer $TOKEN"
        'X-School-ID' = $SCHOOL_ID
        'Content-Type' = 'application/json'
    } -Method POST -Body $data -TimeoutSec 5 -ErrorAction Stop
    
    Write-Host "✅ POST /students - Code: $($response.data.student_code)" -ForegroundColor Green
    $testsPassed++
} catch {
    Write-Host "❌ POST /students - $($_.Exception.Message)" -ForegroundColor Red
    $testsFailed++
}

# Create Teacher
$totalTests++
try {
    $data = @{
        first_name = "Test"
        last_name = "Teacher"
        email = "teacher$(Get-Random)@test.com"
        phone = "0123456789"
        qualification = "Bachelor"
        hire_date = (Get-Date -Format 'yyyy-MM-dd')
        salary = 50000
    } | ConvertTo-Json
    
    $response = Invoke-RestMethod -Uri "$API_URL/teachers" -Headers @{
        'Authorization' = "Bearer $TOKEN"
        'X-School-ID' = $SCHOOL_ID
        'Content-Type' = 'application/json'
    } -Method POST -Body $data -TimeoutSec 5 -ErrorAction Stop
    
    Write-Host "✅ POST /teachers - Code: $($response.data.teacher_code)" -ForegroundColor Green
    $testsPassed++
} catch {
    Write-Host "❌ POST /teachers - $($_.Exception.Message)" -ForegroundColor Red
    $testsFailed++
}

# Create Admission
$totalTests++
try {
    $data = @{
        school_id = 1
        first_name = "Applicant"
        last_name = "Test"
        grade_applying = "1"
        parent_name = "Parent"
        parent_phone = "0123456789"
    } | ConvertTo-Json
    
    $response = Invoke-RestMethod -Uri "$API_URL/admissions" -Headers @{
        'Authorization' = "Bearer $TOKEN"
        'X-School-ID' = $SCHOOL_ID
        'Content-Type' = 'application/json'
    } -Method POST -Body $data -TimeoutSec 5 -ErrorAction Stop
    
    Write-Host "✅ POST /admissions - Code: $($response.data.admission_code)" -ForegroundColor Green
    $testsPassed++
} catch {
    Write-Host "❌ POST /admissions - $($_.Exception.Message)" -ForegroundColor Red
    $testsFailed++
}

# Create Invoice
$totalTests++
try {
    $data = @{
        student_id = 1
        due_date = (Get-Date -AddDays 30 -Format 'yyyy-MM-dd')
        items = @(@{description = "Tuition"; quantity = 1; unit_price = 5000})
        discount = 0
        vat_rate = 15
    } | ConvertTo-Json
    
    $response = Invoke-RestMethod -Uri "$API_URL/invoices" -Headers @{
        'Authorization' = "Bearer $TOKEN"
        'X-School-ID' = $SCHOOL_ID
        'Content-Type' = 'application/json'
    } -Method POST -Body $data -TimeoutSec 5 -ErrorAction Stop
    
    Write-Host "✅ POST /invoices - Code: $($response.data.invoice_code)" -ForegroundColor Green
    $testsPassed++
} catch {
    Write-Host "❌ POST /invoices - $($_.Exception.Message)" -ForegroundColor Red
    $testsFailed++
}

# Create Payment
$totalTests++
try {
    $data = @{
        school_id = 1
        student_id = 1
        amount = 5000
        payment_date = (Get-Date -Format 'yyyy-MM-dd')
        payment_method = "cash"
        reference = "TEST"
    } | ConvertTo-Json
    
    $response = Invoke-RestMethod -Uri "$API_URL/payments" -Headers @{
        'Authorization' = "Bearer $TOKEN"
        'X-School-ID' = $SCHOOL_ID
        'Content-Type' = 'application/json'
    } -Method POST -Body $data -TimeoutSec 5 -ErrorAction Stop
    
    Write-Host "✅ POST /payments - Code: $($response.data.payment_code)" -ForegroundColor Green
    $testsPassed++
} catch {
    Write-Host "❌ POST /payments - $($_.Exception.Message)" -ForegroundColor Red
    $testsFailed++
}

# Test DELETE endpoints
Write-Host "`n=== TESTING DELETE ENDPOINTS (Soft Delete) ===" -ForegroundColor Yellow

$deleteTests = @("/students/10", "/teachers/10", "/classes/5")
foreach ($endpoint in $deleteTests) {
    $totalTests++
    try {
        $response = Invoke-RestMethod -Uri "$API_URL$endpoint" -Headers @{
            'Authorization' = "Bearer $TOKEN"
            'X-School-ID' = $SCHOOL_ID
        } -Method DELETE -TimeoutSec 5 -ErrorAction Stop
        Write-Host "✅ DELETE $endpoint (Soft Delete)" -ForegroundColor Green
        $testsPassed++
    } catch {
        Write-Host "❌ DELETE $endpoint - $($_.Exception.Message)" -ForegroundColor Red
        $testsFailed++
    }
}

# Summary
Write-Host "`n=== TEST SUMMARY ===" -ForegroundColor Cyan
Write-Host "Total Tests: $totalTests"
Write-Host "Passed: $testsPassed" -ForegroundColor Green
Write-Host "Failed: $testsFailed" -ForegroundColor Red

if ($testsFailed -eq 0) {
    Write-Host "`n🎉 ALL TESTS PASSED ✅" -ForegroundColor Green
} else {
    Write-Host "`n⚠️  Some tests failed" -ForegroundColor Red
}
