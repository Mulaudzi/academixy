param()

$apiUrl = "https://www.academixy.com/api"
$schoolId = 1

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "COMPREHENSIVE API TEST SUITE" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Authenticating as admin..." -ForegroundColor Yellow

$loginData = @{
    email = "admin@academixy.com"
    password = "Test@123"
} | ConvertTo-Json

try {
    $loginResp = Invoke-WebRequest -Uri "$apiUrl/auth/login" -Method POST -ContentType "application/json" -Body $loginData -ErrorAction Stop
    $token = ($loginResp.Content | ConvertFrom-Json).data.token
    Write-Host "OK - Authentication successful" -ForegroundColor Green
    Write-Host ""
} catch {
    Write-Host "FAILED - Authentication failed" -ForegroundColor Red
    Write-Host $_.Exception.Message
    exit 1
}

$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}

$pass = 0
$fail = 0

function Test-Endpoint {
    param([string]$Name, [string]$Method, [string]$Endpoint, [object]$Body = $null, [string]$CheckField = "id")
    
    # Add delay between requests to avoid rate limiting (500ms)
    Start-Sleep -Milliseconds 500
    
    Write-Host "Testing: $Name" -ForegroundColor Cyan
    try {
        if ($Body) {
            $resp = Invoke-WebRequest -Uri "$apiUrl/$Endpoint" -Method $Method -Headers $headers -Body ($Body | ConvertTo-Json) -ErrorAction Stop
        } else {
            $resp = Invoke-WebRequest -Uri "$apiUrl/$Endpoint" -Method $Method -Headers $headers -ErrorAction Stop
        }
        
        $result = $resp.Content | ConvertFrom-Json
        
        if ($result.success -or $result.data) {
            Write-Host "  PASS" -ForegroundColor Green
            if ($CheckField -and $result.data.$CheckField) {
                $value = $result.data.$CheckField
                Write-Host "    $CheckField=$value" -ForegroundColor Gray
            }
            $script:pass++
            return $true
        } else {
            Write-Host "  FAIL - No success response" -ForegroundColor Red
            $script:fail++
            return $false
        }
    } catch {
        Write-Host "  FAIL - $($_.Exception.Response.StatusCode)" -ForegroundColor Red
        $script:fail++
        return $false
    }
}

Write-Host "SECTION 1: Code Generation Endpoints" -ForegroundColor Yellow
Write-Host "=====================================" -ForegroundColor Yellow

Test-Endpoint -Name "POST /classes" -Method POST -Endpoint "classes" -Body @{
    school_id = $schoolId
    name = "CompTest Class $(Get-Date -Format 'yyyyMMdd_HHmmss')"
    grade = "9"
} -CheckField "class_code"

Test-Endpoint -Name "POST /events" -Method POST -Endpoint "events" -Body @{
    school_id = $schoolId
    title = "CompTest Event $(Get-Date -Format 'yyyyMMdd_HHmmss')"
    description = "Full system test"
    start_date = (Get-Date).AddDays(7).ToString("yyyy-MM-dd")
    start_time = "10:00:00"
} -CheckField "event_code"

Test-Endpoint -Name "POST /teachers" -Method POST -Endpoint "teachers" -Body @{
    school_id = $schoolId
    first_name = "CompTest"
    last_name = "Teacher $(Get-Date -Format 'yyyyMMdd_HHmmss')"
} -CheckField "teacher_code"

Test-Endpoint -Name "POST /rooms" -Method POST -Endpoint "rooms" -Body @{
    school_id = $schoolId
    name = "CompTest Room $(Get-Date -Format 'yyyyMMdd_HHmmss')"
    capacity = 50
} -CheckField "room_code"

Write-Host ""
Write-Host "SECTION 2: Authentication" -ForegroundColor Yellow
Write-Host "=========================" -ForegroundColor Yellow

Test-Endpoint -Name "GET /auth/me" -Method GET -Endpoint "auth/me" -CheckField "id"

Write-Host ""
Write-Host "SECTION 3: User Profiles" -ForegroundColor Yellow
Write-Host "======================" -ForegroundColor Yellow

Test-Endpoint -Name "GET /students" -Method GET -Endpoint "students?limit=5" -CheckField "id"

Test-Endpoint -Name "GET /teachers" -Method GET -Endpoint "teachers?limit=5" -CheckField "id"

Test-Endpoint -Name "GET /parents" -Method GET -Endpoint "parents?limit=5" -CheckField "id"

Test-Endpoint -Name "GET /staff" -Method GET -Endpoint "staff?limit=5" -CheckField "id"

Write-Host ""
Write-Host "SECTION 4: Academic Resources" -ForegroundColor Yellow
Write-Host "============================" -ForegroundColor Yellow

Test-Endpoint -Name "GET /subjects" -Method GET -Endpoint "subjects?limit=5" -CheckField "id"

Test-Endpoint -Name "GET /library/books" -Method GET -Endpoint "library/books?limit=5" -CheckField "id"

Write-Host ""
Write-Host "SECTION 5: Financial Management" -ForegroundColor Yellow
Write-Host "==============================" -ForegroundColor Yellow

Test-Endpoint -Name "GET /invoices" -Method GET -Endpoint "invoices?limit=5" -CheckField "id"

Test-Endpoint -Name "GET /payments" -Method GET -Endpoint "payments?limit=5" -CheckField "id"

Write-Host ""
Write-Host "SECTION 6: Academic Operations" -ForegroundColor Yellow
Write-Host "============================" -ForegroundColor Yellow

Test-Endpoint -Name "GET /grades" -Method GET -Endpoint "grades?limit=5" -CheckField "id"

Test-Endpoint -Name "GET /attendance" -Method GET -Endpoint "attendance?limit=5" -CheckField "id"

Test-Endpoint -Name "GET /assignments" -Method GET -Endpoint "assignments?limit=5" -CheckField "id"

Write-Host ""
Write-Host "SECTION 7: System Health" -ForegroundColor Yellow
Write-Host "=======================" -ForegroundColor Yellow

Test-Endpoint -Name "GET /health" -Method GET -Endpoint "health" -CheckField "status"

Test-Endpoint -Name "GET /health/detailed" -Method GET -Endpoint "health/detailed" -CheckField "database"

Write-Host ""
Write-Host "========================================" -ForegroundColor Yellow
Write-Host "FINAL RESULTS" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Yellow
Write-Host ""
Write-Host "Passed: $pass" -ForegroundColor Green
Write-Host "Failed: $fail" -ForegroundColor Red
Write-Host "Total:  $($pass + $fail)" -ForegroundColor Cyan
Write-Host ""

if ($fail -eq 0) {
    Write-Host "ALL TESTS PASSED" -ForegroundColor Green
} else {
    Write-Host "SOME TESTS FAILED - see above" -ForegroundColor Yellow
}

Write-Host ""
