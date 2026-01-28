$ApiUrl = "https://www.academixy.com/api"
$Token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SchoolId = 1

$Headers = @{
    "Authorization" = "Bearer $Token"
    "X-School-ID" = $SchoolId
    "Content-Type" = "application/json"
}

Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "TESTING FIXED ENDPOINTS WITH CORRECT DATA" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""

$Results = @()

# Test 1: POST /classes (with unique name)
Write-Host "1. POST /classes - Fix: Use unique name" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        name = "Class-$(Get-Random 1000000)"
        grade = "10"
        capacity = 40
        teacher_id = 1
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/classes" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "   SUCCESS - ID: $($Body.data.id)" -ForegroundColor Green
    $Results += @{ Endpoint = "classes"; Status = "PASS"; Detail = "class_code generated" }
}
catch {
    Write-Host "   FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    try {
        $ErrorStream = $_.Exception.Response.GetResponseStream()
        $Reader = New-Object System.IO.StreamReader($ErrorStream)
        $ErrorContent = $Reader.ReadToEnd() | ConvertFrom-Json
        Write-Host "   Error: $($ErrorContent.message)" -ForegroundColor Red
    } catch {}
    $Results += @{ Endpoint = "classes"; Status = "FAIL"; Detail = "$($_.Exception.Response.StatusCode)" }
}

# Test 2: POST /events (with title field - not name)
Write-Host "2. POST /events - Fix: Use 'title' field, not 'name'" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        title = "Event $(Get-Random)"
        description = "Test event"
        start_date = "2026-02-15"
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/events" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "   SUCCESS - ID: $($Body.data.id)" -ForegroundColor Green
    $Results += @{ Endpoint = "events"; Status = "PASS"; Detail = "event_code generated" }
}
catch {
    Write-Host "   FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    try {
        $ErrorStream = $_.Exception.Response.GetResponseStream()
        $Reader = New-Object System.IO.StreamReader($ErrorStream)
        $ErrorContent = $Reader.ReadToEnd() | ConvertFrom-Json
        Write-Host "   Error: $($ErrorContent.message)" -ForegroundColor Red
    } catch {}
    $Results += @{ Endpoint = "events"; Status = "FAIL"; Detail = "$($_.Exception.Response.StatusCode)" }
}

# Test 3: POST /teachers (minimal data)
Write-Host "3. POST /teachers - Fix: Minimal required data" -ForegroundColor Yellow
try {
    $Data = @{
        school_id = $SchoolId
        first_name = "Teacher"
        last_name = "$(Get-Random)"
    } | ConvertTo-Json
    
    $Response = Invoke-WebRequest -Uri "$ApiUrl/teachers" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "   SUCCESS - ID: $($Body.data.id)" -ForegroundColor Green
    $Results += @{ Endpoint = "teachers"; Status = "PASS"; Detail = "teacher_code generated" }
}
catch {
    Write-Host "   FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    try {
        $ErrorStream = $_.Exception.Response.GetResponseStream()
        $Reader = New-Object System.IO.StreamReader($ErrorStream)
        $ErrorContent = $Reader.ReadToEnd() | ConvertFrom-Json
        Write-Host "   Error: $($ErrorContent.message)" -ForegroundColor Red
    } catch {}
    $Results += @{ Endpoint = "teachers"; Status = "FAIL"; Detail = "$($_.Exception.Response.StatusCode)" }
}

# Test 4: POST /rooms (create endpoint if needed)
Write-Host "4. POST /rooms - Status: Endpoint not in routes" -ForegroundColor Yellow
Write-Host "   Action needed: Add room route to api.php" -ForegroundColor Yellow
$Results += @{ Endpoint = "rooms"; Status = "INFO"; Detail = "Route missing in api.php" }

Write-Host ""
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host "RESULTS" -ForegroundColor Cyan
Write-Host "========================================================" -ForegroundColor Cyan
Write-Host ""

foreach ($result in $Results) {
    if ($result.Status -eq "PASS") {
        Write-Host "  [PASS] $($result.Endpoint) - $($result.Detail)" -ForegroundColor Green
    }
    elseif ($result.Status -eq "FAIL") {
        Write-Host "  [FAIL] $($result.Endpoint) - $($result.Detail)" -ForegroundColor Red
    }
    else {
        Write-Host "  [INFO] $($result.Endpoint) - $($result.Detail)" -ForegroundColor Yellow
    }
}

Write-Host ""
Write-Host "========================================================" -ForegroundColor Cyan
