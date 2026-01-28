$ApiUrl = "https://www.academixy.com/api"
$Token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SchoolId = 1

Write-Host "=== ALL POST ENDPOINTS TEST ===" -ForegroundColor Cyan
Write-Host ""

$Headers = @{
    "Authorization" = "Bearer $Token"
    "X-School-ID" = $SchoolId
    "Content-Type" = "application/json"
}

# Test 1: POST /admissions
Write-Host "1. POST /admissions" -ForegroundColor Yellow
$AdmissionData = @{
    school_id = $SchoolId
    first_name = "John"
    last_name = "Doe"
    grade_applying = "10"
    parent_name = "Parent Name"
    parent_phone = "555-1234"
} | ConvertTo-Json

try {
    $Response = Invoke-WebRequest -Uri "$ApiUrl/admissions" -Method POST -Headers $Headers -Body $AdmissionData -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "✅ Success - Code: $($Body.admission_code)" -ForegroundColor Green
}
catch {
    Write-Host "❌ Error: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
}

# Test 2: POST /invoices
Write-Host ""
Write-Host "2. POST /invoices" -ForegroundColor Yellow
$InvoiceData = @{
    school_id = $SchoolId
    student_id = 1
    due_date = "2026-02-19"
    items = @(
        @{
            description = "Tuition"
            quantity = 1
            unit_price = 50000
        }
    )
} | ConvertTo-Json -Depth 3

try {
    $Response = Invoke-WebRequest -Uri "$ApiUrl/invoices" -Method POST -Headers $Headers -Body $InvoiceData -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "✅ Success - Code: $($Body.invoice_code)" -ForegroundColor Green
}
catch {
    Write-Host "❌ Error: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    try {
        $ErrorBody = $_.Exception.Response.GetResponseStream() | ForEach-Object { (New-Object System.IO.StreamReader($_)).ReadToEnd() } | ConvertFrom-Json
        Write-Host "   Message: $($ErrorBody.message)" -ForegroundColor Red
    }
    catch {}
}

# Test 3: POST /payments
Write-Host ""
Write-Host "3. POST /payments" -ForegroundColor Yellow
$PaymentData = @{
    school_id = $SchoolId
    invoice_id = 1
    amount = 50000
    payment_method = "bank_transfer"
    reference_number = "TXN12345"
} | ConvertTo-Json

try {
    $Response = Invoke-WebRequest -Uri "$ApiUrl/payments" -Method POST -Headers $Headers -Body $PaymentData -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "✅ Success - Code: $($Body.payment_code)" -ForegroundColor Green
}
catch {
    Write-Host "❌ Error: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    try {
        $ErrorBody = $_.Exception.Response.GetResponseStream() | ForEach-Object { (New-Object System.IO.StreamReader($_)).ReadToEnd() } | ConvertFrom-Json
        Write-Host "   Message: $($ErrorBody.message)" -ForegroundColor Red
    }
    catch {}
}

# Test 4: POST /students
Write-Host ""
Write-Host "4. POST /students" -ForegroundColor Yellow
$StudentData = @{
    school_id = $SchoolId
    first_name = "Jane"
    last_name = "Smith"
    date_of_birth = "2010-01-15"
    gender = "Female"
    parent_id = 1
} | ConvertTo-Json

try {
    $Response = Invoke-WebRequest -Uri "$ApiUrl/students" -Method POST -Headers $Headers -Body $StudentData -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "✅ Success - Code: $($Body.student_code)" -ForegroundColor Green
}
catch {
    Write-Host "❌ Error: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    try {
        $ErrorBody = $_.Exception.Response.GetResponseStream() | ForEach-Object { (New-Object System.IO.StreamReader($_)).ReadToEnd() } | ConvertFrom-Json
        Write-Host "   Message: $($ErrorBody.message)" -ForegroundColor Red
    }
    catch {}
}

# Test 5: DELETE /students/10
Write-Host ""
Write-Host "5. DELETE /students/10" -ForegroundColor Yellow
try {
    $Response = Invoke-WebRequest -Uri "$ApiUrl/students/10" -Method DELETE -Headers $Headers -UseBasicParsing
    Write-Host "✅ Success" -ForegroundColor Green
}
catch {
    Write-Host "❌ Error: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
}

Write-Host ""
Write-Host "=== TEST COMPLETE ===" -ForegroundColor Cyan
