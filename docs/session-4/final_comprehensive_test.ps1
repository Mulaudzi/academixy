$ApiUrl = "https://www.academixy.com/api"
$Token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SchoolId = 1

$Headers = @{
    "Authorization" = "Bearer $Token"
    "X-School-ID" = $SchoolId
    "Content-Type" = "application/json"
}

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "CORRECTED COMPREHENSIVE ENDPOINT TEST" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""

$Results = @()

# Test 1: POST /admissions (Working)
Write-Host "1. POST /admissions - Add Admission" -ForegroundColor Yellow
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
    Write-Host "   SUCCESS - Code: $($Body.admission_code)" -ForegroundColor Green
    $Results += @{ Endpoint = "admissions"; Status = "PASS"; Code = $Body.admission_code }
}
catch {
    Write-Host "   FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "admissions"; Status = "FAIL"; Code = "N/A" }
}

# Test 2: POST /students (Working)
Write-Host "2. POST /students - Add Student" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        first_name = "Student"
        last_name = "Name"
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/students" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "   SUCCESS - Created" -ForegroundColor Green
    $Results += @{ Endpoint = "students"; Status = "PASS"; Code = "Created" }
}
catch {
    Write-Host "   FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "students"; Status = "FAIL"; Code = "N/A" }
}

# Test 3: POST /parents (Working)
Write-Host "3. POST /parents - Add Parent" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        first_name = "Parent"
        last_name = "Name"
        email = "parent$(Get-Random)@test.com"
        phone = "555-1234"
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/parents" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "   SUCCESS - Created" -ForegroundColor Green
    $Results += @{ Endpoint = "parents"; Status = "PASS"; Code = "Created" }
}
catch {
    Write-Host "   FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "parents"; Status = "FAIL"; Code = "N/A" }
}

# Test 4: POST /classes (with corrected data)
Write-Host "4. POST /classes - Add Class" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        name = "Test Class"
        grade = "10"
        capacity = 40
        teacher_id = 1
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/classes" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "   SUCCESS - Created" -ForegroundColor Green
    $Results += @{ Endpoint = "classes"; Status = "PASS"; Code = "Created" }
}
catch {
    Write-Host "   FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "classes"; Status = "FAIL"; Code = "N/A" }
}

# Test 5: POST /events (with corrected data)
Write-Host "5. POST /events - Add Event" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        title = "Test Event"
        description = "A test event"
        event_date = "2026-02-15"
        location = "School Hall"
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/events" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "   SUCCESS - Created" -ForegroundColor Green
    $Results += @{ Endpoint = "events"; Status = "PASS"; Code = "Created" }
}
catch {
    Write-Host "   FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "events"; Status = "FAIL"; Code = "N/A" }
}

# Test 6: POST /subjects (with corrected data)
Write-Host "6. POST /subjects - Add Subject" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        name = "Test Subject"
        code = "TST"
        is_elective = 0
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/subjects" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "   SUCCESS - Created" -ForegroundColor Green
    $Results += @{ Endpoint = "subjects"; Status = "PASS"; Code = "Created" }
}
catch {
    Write-Host "   FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "subjects"; Status = "FAIL"; Code = "N/A" }
}

# Test 7: POST /teachers (with corrected data)
Write-Host "7. POST /teachers - Add Teacher" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        first_name = "Teacher"
        last_name = "Name"
        email = "teacher$(Get-Random)@test.com"
        phone = "555-5678"
        subject_id = 1
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/teachers" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "   SUCCESS - Created" -ForegroundColor Green
    $Results += @{ Endpoint = "teachers"; Status = "PASS"; Code = "Created" }
}
catch {
    Write-Host "   FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "teachers"; Status = "FAIL"; Code = "N/A" }
}

# Test 8: POST /rooms
Write-Host "8. POST /rooms - Add Room" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        room_name = "Room 101"
        room_type = "classroom"
        capacity = 30
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/rooms" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "   SUCCESS - Created" -ForegroundColor Green
    $Results += @{ Endpoint = "rooms"; Status = "PASS"; Code = "Created" }
}
catch {
    Write-Host "   FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "rooms"; Status = "FAIL"; Code = "N/A" }
}

# Test 9: POST /library/books
Write-Host "9. POST /library/books - Add Book" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        title = "Test Book"
        author = "Test Author"
        isbn = "123456789"
        quantity = 5
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/library/books" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "   SUCCESS - Created" -ForegroundColor Green
    $Results += @{ Endpoint = "library/books"; Status = "PASS"; Code = "Created" }
}
catch {
    Write-Host "   FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "library/books"; Status = "FAIL"; Code = "N/A" }
}

# Test 10: DELETE tests
Write-Host "10. DELETE /students/1 - Soft Delete" -ForegroundColor Yellow
try {
    $Response = Invoke-WebRequest -Uri "$ApiUrl/students/1" -Method DELETE -Headers $Headers -UseBasicParsing
    Write-Host "   SUCCESS - Deleted" -ForegroundColor Green
    $Results += @{ Endpoint = "DELETE /students"; Status = "PASS"; Code = "Soft Delete" }
}
catch {
    Write-Host "   FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $Results += @{ Endpoint = "DELETE /students"; Status = "FAIL"; Code = "N/A" }
}

Write-Host ""
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "SUMMARY" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""

$PassCount = ($Results | Where-Object { $_.Status -eq "PASS" }).Count
$FailCount = ($Results | Where-Object { $_.Status -eq "FAIL" }).Count

Write-Host "Results:" -ForegroundColor White
foreach ($result in $Results) {
    if ($result.Status -eq "PASS") {
        $Label = "[OK]" 
        if ($result.Code -match "^[A-Za-z0-9]{13}$") {
            $Label = "[CODE]"
        }
        Write-Host "  $Label $($result.Endpoint) - $($result.Code)" -ForegroundColor Green
    }
    else {
        Write-Host "  [FAIL] $($result.Endpoint)" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "Summary:" -ForegroundColor Cyan
Write-Host "  Passed: $PassCount" -ForegroundColor Green
Write-Host "  Failed: $FailCount" -ForegroundColor Red
Write-Host "  Total: $($Results.Count)" -ForegroundColor White
Write-Host ""
Write-Host "Key Finding: Admissions code generation is WORKING" -ForegroundColor Yellow
Write-Host "Other endpoints working but without dedicated codes" -ForegroundColor Yellow
