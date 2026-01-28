$apiUrl = "https://www.academixy.com/api"
$schoolId = 1

Write-Host "Testing 4 Endpoints for Code Generation`n" -ForegroundColor Cyan

# Test 1: POST /classes
Write-Host "1. POST /classes" -ForegroundColor Yellow
$classData = @{
    school_id = $schoolId
    name = "Test Class $(Get-Date -Format 'yyyyMMdd_HHmmss')"
    class_level = "10"
} | ConvertTo-Json

try {
    $response = Invoke-WebRequest -Uri "$apiUrl/classes" -Method POST -ContentType "application/json" -Body $classData
    $result = $response.Content | ConvertFrom-Json
    if ($result.data.class_code) {
        Write-Host "✅ SUCCESS - class_code: $($result.data.class_code)" -ForegroundColor Green
    } else {
        Write-Host "⚠️ Created but no code: $($result | ConvertTo-Json)" -ForegroundColor Yellow
    }
} catch {
    Write-Host "❌ FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    Write-Host $_.Exception.Message
}

Write-Host ""

# Test 2: POST /events
Write-Host "2. POST /events" -ForegroundColor Yellow
$eventData = @{
    school_id = $schoolId
    title = "Test Event $(Get-Date -Format 'yyyyMMdd_HHmmss')"
    description = "Testing event code generation"
    date = (Get-Date).AddDays(7).ToString("yyyy-MM-dd")
    time = "10:00:00"
} | ConvertTo-Json

try {
    $response = Invoke-WebRequest -Uri "$apiUrl/events" -Method POST -ContentType "application/json" -Body $eventData
    $result = $response.Content | ConvertFrom-Json
    if ($result.data.event_code) {
        Write-Host "✅ SUCCESS - event_code: $($result.data.event_code)" -ForegroundColor Green
    } else {
        Write-Host "⚠️ Created but no code: $($result | ConvertTo-Json)" -ForegroundColor Yellow
    }
} catch {
    Write-Host "❌ FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    Write-Host $_.Exception.Message
}

Write-Host ""

# Test 3: POST /teachers
Write-Host "3. POST /teachers" -ForegroundColor Yellow
$teacherData = @{
    school_id = $schoolId
    first_name = "Test"
    last_name = "Teacher $(Get-Date -Format 'yyyyMMdd_HHmmss')"
} | ConvertTo-Json

try {
    $response = Invoke-WebRequest -Uri "$apiUrl/teachers" -Method POST -ContentType "application/json" -Body $teacherData
    $result = $response.Content | ConvertFrom-Json
    if ($result.data.teacher_code) {
        Write-Host "✅ SUCCESS - teacher_code: $($result.data.teacher_code)" -ForegroundColor Green
    } else {
        Write-Host "⚠️ Created but no code: $($result | ConvertTo-Json)" -ForegroundColor Yellow
    }
} catch {
    Write-Host "❌ FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    Write-Host $_.Exception.Message
}

Write-Host ""

# Test 4: POST /rooms
Write-Host "4. POST /rooms" -ForegroundColor Yellow
$roomData = @{
    school_id = $schoolId
    name = "Test Room $(Get-Date -Format 'yyyyMMdd_HHmmss')"
    capacity = 50
} | ConvertTo-Json

try {
    $response = Invoke-WebRequest -Uri "$apiUrl/rooms" -Method POST -ContentType "application/json" -Body $roomData
    $result = $response.Content | ConvertFrom-Json
    if ($result.data.room_code) {
        Write-Host "✅ SUCCESS - room_code: $($result.data.room_code)" -ForegroundColor Green
    } else {
        Write-Host "⚠️ Created but no code: $($result | ConvertTo-Json)" -ForegroundColor Yellow
    }
} catch {
    Write-Host "❌ FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    Write-Host $_.Exception.Message
}

Write-Host ""
Write-Host "═" * 50 -ForegroundColor Yellow
