param()

$apiUrl = "https://www.academixy.com/api"
$schoolId = 1

Write-Host "Authenticating as admin..." -ForegroundColor Cyan

# Login with admin credentials
$loginData = @{
    email = "admin@academixy.com"
    password = "Test@123"
} | ConvertTo-Json

try {
    $loginResp = Invoke-WebRequest -Uri "$apiUrl/auth/login" -Method POST -ContentType "application/json" -Body $loginData -ErrorAction Stop
    $loginResult = $loginResp.Content | ConvertFrom-Json
    $token = $loginResult.data.token
    Write-Host "Authentication successful" -ForegroundColor Green
} catch {
    Write-Host "Authentication failed" -ForegroundColor Red
    Write-Host $_.Exception.Message
    exit 1
}

$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}

Write-Host "`nTesting 4 Endpoints with Code Generation`n" -ForegroundColor Cyan

$tests = @(
    @{
        Name = "POST /classes"
        Endpoint = "classes"
        CodeField = "class_code"
        Data = @{
            school_id = $schoolId
            name = "Test Class $(Get-Date -Format 'yyyyMMdd_HHmmss')"
            grade = "10"
        }
    },
    @{
        Name = "POST /events"
        Endpoint = "events"
        CodeField = "event_code"
        Data = @{
            school_id = $schoolId
            title = "Test Event $(Get-Date -Format 'yyyyMMdd_HHmmss')"
            description = "Testing event code"
            start_date = (Get-Date).AddDays(7).ToString("yyyy-MM-dd")
            start_time = "10:00:00"
        }
    },
    @{
        Name = "POST /teachers"
        Endpoint = "teachers"
        CodeField = "teacher_code"
        Data = @{
            school_id = $schoolId
            first_name = "Test"
            last_name = "Teacher $(Get-Date -Format 'yyyyMMdd_HHmmss')"
        }
    },
    @{
        Name = "POST /rooms"
        Endpoint = "rooms"
        CodeField = "room_code"
        Data = @{
            school_id = $schoolId
            name = "Test Room $(Get-Date -Format 'yyyyMMdd_HHmmss')"
            capacity = 50
        }
    }
)

$pass = 0
$fail = 0

foreach ($test in $tests) {
    Write-Host $test.Name -ForegroundColor Yellow
    $body = $test.Data | ConvertTo-Json
    
    try {
        $resp = Invoke-WebRequest -Uri "$apiUrl/$($test.Endpoint)" -Method POST -Headers $headers -Body $body -ErrorAction Stop
        $result = $resp.Content | ConvertFrom-Json
        
        if ($result.data.($test.CodeField)) {
            Write-Host "  SUCCESS" -ForegroundColor Green
            Write-Host "  Code: $($result.data.($test.CodeField))" -ForegroundColor Green
            Write-Host "  ID: $($result.data.id)" -ForegroundColor Green
            $pass++
        } else {
            Write-Host "  WARNING - Created but no code" -ForegroundColor Yellow
            $fail++
        }
    } catch {
        Write-Host "  FAILED" -ForegroundColor Red
        try {
            $errorResponse = $_.Exception.Response.GetResponseStream()
            $reader = New-Object System.IO.StreamReader($errorResponse)
            $errorBody = $reader.ReadToEnd()
            $reader.Close()
            Write-Host "  Error: $errorBody" -ForegroundColor Red
        } catch {}
        $fail++
    }
    Write-Host ""
}

Write-Host "========================================" -ForegroundColor Yellow
Write-Host "RESULTS: $pass PASSED, $fail FAILED" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Yellow
