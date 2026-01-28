$ApiUrl = "https://www.academixy.com/api"
$Token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SchoolId = 1

$Headers = @{
    "Authorization" = "Bearer $Token"
    "X-School-ID" = $SchoolId
    "Content-Type" = "application/json"
}

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "COMPREHENSIVE ENDPOINT TESTING - ALL RESOURCES" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""

$Results = @()

# Test 1: POST /users (Add User)
Write-Host "1. POST /users - Add User" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        first_name = "Test"
        last_name = "User"
        email = "testuser$(Get-Random)@test.com"
        password = "Password123"
        role = "teacher"
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/users" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    
    if ($Body.user_code) {
        Write-Host "   SUCCESS - Code: $($Body.user_code)" -ForegroundColor Green
        $Results += @{ Endpoint = "POST /users"; Status = "PASS"; Code = $Body.user_code }
    } else {
        Write-Host "   SUCCESS - No code returned" -ForegroundColor Yellow
        $Results += @{ Endpoint = "POST /users"; Status = "OK"; Code = "N/A" }
    }
}
catch {
    Write-Host "   FAILED - $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "POST /users"; Status = "FAIL"; Code = $_.Exception.Response.StatusCode }
}

# Test 2: POST /parents
Write-Host "2. POST /parents - Add Parent" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        first_name = "Parent"
        last_name = "Test"
        email = "parent$(Get-Random)@test.com"
        phone = "555-1234"
        occupation = "Doctor"
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/parents" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    
    if ($Body.parent_code) {
        Write-Host "   SUCCESS - Code: $($Body.parent_code)" -ForegroundColor Green
        $Results += @{ Endpoint = "POST /parents"; Status = "PASS"; Code = $Body.parent_code }
    } else {
        Write-Host "   SUCCESS - Created" -ForegroundColor Yellow
        $Results += @{ Endpoint = "POST /parents"; Status = "OK"; Code = "N/A" }
    }
}
catch {
    Write-Host "   FAILED - $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "POST /parents"; Status = "FAIL"; Code = $_.Exception.Response.StatusCode }
}

# Test 3: POST /teachers
Write-Host "3. POST /teachers - Add Teacher" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        first_name = "Teacher"
        last_name = "Name"
        email = "teacher$(Get-Random)@test.com"
        phone = "555-5678"
        subject_id = 1
        qualification = "B.Ed"
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/teachers" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    
    if ($Body.teacher_code) {
        Write-Host "   SUCCESS - Code: $($Body.teacher_code)" -ForegroundColor Green
        $Results += @{ Endpoint = "POST /teachers"; Status = "PASS"; Code = $Body.teacher_code }
    } else {
        Write-Host "   SUCCESS - Created" -ForegroundColor Yellow
        $Results += @{ Endpoint = "POST /teachers"; Status = "OK"; Code = "N/A" }
    }
}
catch {
    Write-Host "   FAILED - $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "POST /teachers"; Status = "FAIL"; Code = $_.Exception.Response.StatusCode }
}

# Test 4: POST /classes
Write-Host "4. POST /classes - Add Class" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        name = "Class-$(Get-Random)"
        level = "10"
        capacity = 40
        teacher_id = 1
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/classes" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    
    if ($Body.class_code) {
        Write-Host "   SUCCESS - Code: $($Body.class_code)" -ForegroundColor Green
        $Results += @{ Endpoint = "POST /classes"; Status = "PASS"; Code = $Body.class_code }
    } else {
        Write-Host "   SUCCESS - Created" -ForegroundColor Yellow
        $Results += @{ Endpoint = "POST /classes"; Status = "OK"; Code = "N/A" }
    }
}
catch {
    Write-Host "   FAILED - $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "POST /classes"; Status = "FAIL"; Code = $_.Exception.Response.StatusCode }
}

# Test 5: POST /staff
Write-Host "5. POST /staff - Add Staff Member" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        first_name = "Staff"
        last_name = "Member"
        email = "staff$(Get-Random)@test.com"
        position = "Admin"
        phone = "555-9999"
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/staff" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    
    if ($Body.staff_code) {
        Write-Host "   SUCCESS - Code: $($Body.staff_code)" -ForegroundColor Green
        $Results += @{ Endpoint = "POST /staff"; Status = "PASS"; Code = $Body.staff_code }
    } else {
        Write-Host "   SUCCESS - Created" -ForegroundColor Yellow
        $Results += @{ Endpoint = "POST /staff"; Status = "OK"; Code = "N/A" }
    }
}
catch {
    Write-Host "   FAILED - $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "POST /staff"; Status = "FAIL"; Code = $_.Exception.Response.StatusCode }
}

# Test 6: POST /events
Write-Host "6. POST /events - Add Event" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        name = "Test Event"
        description = "A test event"
        event_date = "2026-02-15"
        location = "School Hall"
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/events" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    
    if ($Body.event_code) {
        Write-Host "   SUCCESS - Code: $($Body.event_code)" -ForegroundColor Green
        $Results += @{ Endpoint = "POST /events"; Status = "PASS"; Code = $Body.event_code }
    } else {
        Write-Host "   SUCCESS - Created" -ForegroundColor Yellow
        $Results += @{ Endpoint = "POST /events"; Status = "OK"; Code = "N/A" }
    }
}
catch {
    Write-Host "   FAILED - $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "POST /events"; Status = "FAIL"; Code = $_.Exception.Response.StatusCode }
}

# Test 7: POST /admissions (Already tested, but for completeness)
Write-Host "7. POST /admissions - Add Admission" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        first_name = "Admission"
        last_name = "Test"
        grade_applying = "9"
        parent_name = "Parent"
        parent_phone = "555-0000"
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/admissions" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    
    if ($Body.admission_code) {
        Write-Host "   SUCCESS - Code: $($Body.admission_code)" -ForegroundColor Green
        $Results += @{ Endpoint = "POST /admissions"; Status = "PASS"; Code = $Body.admission_code }
    } else {
        Write-Host "   SUCCESS - Created" -ForegroundColor Yellow
        $Results += @{ Endpoint = "POST /admissions"; Status = "OK"; Code = "N/A" }
    }
}
catch {
    Write-Host "   FAILED - $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "POST /admissions"; Status = "FAIL"; Code = $_.Exception.Response.StatusCode }
}

# Test 8: POST /subjects
Write-Host "8. POST /subjects - Add Subject" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        name = "Test Subject"
        code = "TST"
        description = "Test subject"
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/subjects" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    
    if ($Body.subject_code) {
        Write-Host "   SUCCESS - Code: $($Body.subject_code)" -ForegroundColor Green
        $Results += @{ Endpoint = "POST /subjects"; Status = "PASS"; Code = $Body.subject_code }
    } else {
        Write-Host "   SUCCESS - Created" -ForegroundColor Yellow
        $Results += @{ Endpoint = "POST /subjects"; Status = "OK"; Code = "N/A" }
    }
}
catch {
    Write-Host "   FAILED - $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "POST /subjects"; Status = "FAIL"; Code = $_.Exception.Response.StatusCode }
}

Write-Host ""
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "TEST SUMMARY" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""

$PassCount = ($Results | Where-Object { $_.Status -eq "PASS" }).Count
$OkCount = ($Results | Where-Object { $_.Status -eq "OK" }).Count
$FailCount = ($Results | Where-Object { $_.Status -eq "FAIL" }).Count

Write-Host "Results:" -ForegroundColor White
foreach ($result in $Results) {
    if ($result.Status -eq "PASS") {
        Write-Host "  [PASS] $($result.Endpoint) - Code: $($result.Code)" -ForegroundColor Green
    }
    elseif ($result.Status -eq "OK") {
        Write-Host "  [OK]   $($result.Endpoint)" -ForegroundColor Yellow
    }
    else {
        Write-Host "  [FAIL] $($result.Endpoint) - Error: $($result.Code)" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "Summary:" -ForegroundColor Cyan
Write-Host "  Passed (with codes): $PassCount" -ForegroundColor Green
Write-Host "  Passed (no codes): $OkCount" -ForegroundColor Yellow
Write-Host "  Failed: $FailCount" -ForegroundColor Red
Write-Host "  Total: $($Results.Count)" -ForegroundColor White
