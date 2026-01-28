# Enhanced diagnostic test with better data
$API_URL = "https://www.academixy.com/api"
$TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SCHOOL_ID = "1"

$headers = @{
    'Authorization' = "Bearer $TOKEN"
    'X-School-ID' = $SCHOOL_ID
    'Content-Type' = 'application/json'
}

Write-Host "=== COMPREHENSIVE API TEST ===" -ForegroundColor Cyan
Write-Host ""

# Test 1: GET /admissions
Write-Host "1. Testing GET /admissions..." -ForegroundColor Yellow
try {
    $response = Invoke-RestMethod -Uri "$API_URL/admissions" -Headers $headers -Method GET -TimeoutSec 5
    Write-Host "   ✅ Success - Admissions count: $($response.data.admissions.Count)" -ForegroundColor Green
} catch {
    Write-Host "   ❌ Error: $($_.Exception.Message)" -ForegroundColor Red
}

# Test 2: POST /admissions with full data
Write-Host ""
Write-Host "2. Testing POST /admissions with full data..." -ForegroundColor Yellow

$data = @{
    school_id = 1
    first_name = "John"
    last_name = "Doe"
    date_of_birth = "2010-05-15"
    gender = "male"
    grade_applying = "10"
    academic_year = "2024"
    parent_name = "Jane Doe"
    parent_email = "jane@example.com"
    parent_phone = "0123456789"
    address = "123 Main St"
    previous_school = "Primary School"
    documents = @()
} | ConvertTo-Json

Write-Host "   Sending request..." -ForegroundColor Gray
try {
    $response = Invoke-RestMethod -Uri "$API_URL/admissions" -Headers $headers -Method POST -Body $data -TimeoutSec 5
    Write-Host "   ✅ Success" -ForegroundColor Green
    Write-Host "   Generated Code: $($response.data.admission_code)" -ForegroundColor Green
    Write-Host "   ID: $($response.data.id)" -ForegroundColor Green
} catch {
    Write-Host "   ❌ Error: $($_.Exception.Message)" -ForegroundColor Red
    try {
        $errorResponse = $_ | ConvertFrom-Json
        Write-Host "   Details: $($errorResponse)" -ForegroundColor Red
    } catch {}
}

# Test 3: POST /invoices
Write-Host ""
Write-Host "3. Testing POST /invoices..." -ForegroundColor Yellow

$data = @{
    school_id = 1
    student_id = 1
    due_date = "2024-12-31"
    items = @(
        @{
            description = "Tuition Fee"
            quantity = 1
            unit_price = 5000
        }
    )
    discount = 0
    vat_rate = 15
} | ConvertTo-Json

Write-Host "   Sending request..." -ForegroundColor Gray
try {
    $response = Invoke-RestMethod -Uri "$API_URL/invoices" -Headers $headers -Method POST -Body $data -TimeoutSec 5
    Write-Host "   ✅ Success" -ForegroundColor Green
    Write-Host "   Generated Code: $($response.data.invoice_code)" -ForegroundColor Green
} catch {
    Write-Host "   ❌ Error: $($_.Exception.Message)" -ForegroundColor Red
}

# Test 4: POST /payments
Write-Host ""
Write-Host "4. Testing POST /payments..." -ForegroundColor Yellow

$data = @{
    school_id = 1
    student_id = 1
    amount = 5000
    payment_date = "2024-01-15"
    payment_method = "cash"
    reference = "PAY001"
} | ConvertTo-Json

Write-Host "   Sending request..." -ForegroundColor Gray
try {
    $response = Invoke-RestMethod -Uri "$API_URL/payments" -Headers $headers -Method POST -Body $data -TimeoutSec 5
    Write-Host "   ✅ Success" -ForegroundColor Green
    Write-Host "   Generated Code: $($response.data.payment_code)" -ForegroundColor Green
} catch {
    Write-Host "   ❌ Error: $($_.Exception.Message)" -ForegroundColor Red
}

# Test 5: DELETE endpoint
Write-Host ""
Write-Host "5. Testing DELETE /students/10..." -ForegroundColor Yellow
try {
    $response = Invoke-RestMethod -Uri "$API_URL/students/10" -Headers $headers -Method DELETE -TimeoutSec 5
    Write-Host "   ✅ Success - Message: $($response.message)" -ForegroundColor Green
} catch {
    Write-Host "   ❌ Error: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host ""
Write-Host "=== TEST COMPLETE ===" -ForegroundColor Cyan
