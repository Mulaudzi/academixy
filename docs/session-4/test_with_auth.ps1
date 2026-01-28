param()

$apiUrl = "https://www.academixy.com/api"
$schoolId = 1

Write-Host "Getting auth token..." -ForegroundColor Cyan

# Login to get token
$loginData = @{
    email = "admin@admin.com"
    password = "admin123"
} | ConvertTo-Json

try {
    $loginResp = Invoke-WebRequest -Uri "$apiUrl/auth/login" -Method POST -ContentType "application/json" -Body $loginData -ErrorAction Stop
    $loginResult = $loginResp.Content | ConvertFrom-Json
    $token = $loginResult.data.token
    Write-Host "Got token" -ForegroundColor Green
} catch {
    Write-Host "Login failed" -ForegroundColor Red
    exit 1
}

$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}

Write-Host "`nTesting 4 Endpoints`n" -ForegroundColor Cyan

$tests = @(
    @{Name = "POST /classes"; Endpoint = "classes"; Code = "class_code"; 
      Data = @{school_id = $schoolId; name = "Test Class $(Get-Date -Format 'yyyyMMdd_HHmmss')"; class_level = "10"} },
    @{Name = "POST /events"; Endpoint = "events"; Code = "event_code"; 
      Data = @{school_id = $schoolId; title = "Test Event $(Get-Date -Format 'yyyyMMdd_HHmmss')"; description = "Test"; date = (Get-Date).AddDays(7).ToString("yyyy-MM-dd"); time = "10:00:00"} },
    @{Name = "POST /teachers"; Endpoint = "teachers"; Code = "teacher_code"; 
      Data = @{school_id = $schoolId; first_name = "Test"; last_name = "Teacher $(Get-Date -Format 'yyyyMMdd_HHmmss')"} },
    @{Name = "POST /rooms"; Endpoint = "rooms"; Code = "room_code"; 
      Data = @{school_id = $schoolId; name = "Test Room $(Get-Date -Format 'yyyyMMdd_HHmmss')"; capacity = 50} }
)

$pass = 0; $fail = 0

foreach ($test in $tests) {
    Write-Host $test.Name -ForegroundColor Yellow
    $body = $test.Data | ConvertTo-Json
    
    try {
        $resp = Invoke-WebRequest -Uri "$apiUrl/$($test.Endpoint)" -Method POST -Headers $headers -Body $body -ErrorAction Stop
        $result = $resp.Content | ConvertFrom-Json
        
        if ($result.data.($test.Code)) {
            Write-Host "  SUCCESS - Code: $($result.data.($test.Code))" -ForegroundColor Green
            $pass++
        } else {
            Write-Host "  WARNING - No code field" -ForegroundColor Yellow
            $fail++
        }
    } catch {
        Write-Host "  FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
        $fail++
    }
    Write-Host ""
}

Write-Host "Results: $pass passed, $fail failed" -ForegroundColor Cyan
