$apiUrl = "https://www.academixy.com/api"

$loginData = @{
    email = "admin@academixy.com"
    password = "Test@123"
} | ConvertTo-Json

$loginResp = Invoke-WebRequest -Uri "$apiUrl/auth/login" -Method POST -ContentType "application/json" -Body $loginData -ErrorAction Stop
$token = ($loginResp.Content | ConvertFrom-Json).data.token

$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}

Start-Sleep -Seconds 2

# Test adding an admission
Write-Host "Testing POST /admissions" -ForegroundColor Cyan
$admissionData = @{
    school_id = 1
    first_name = "Test"
    last_name = "Admission"
    grade_applying = "Grade 1"
    parent_name = "Parent"
    parent_phone = "0123456789"
} | ConvertTo-Json

try {
    $resp = Invoke-WebRequest -Uri "$apiUrl/admissions" -Method POST -Headers $headers -Body $admissionData -ErrorAction Stop
    Write-Host "Status: $($resp.StatusCode)" -ForegroundColor Green
    Write-Host "Response: $($resp.Content)" -ForegroundColor Gray
} catch {
    Write-Host "Status: $($_.Exception.Response.StatusCode.Value__)" -ForegroundColor Red
    try {
        $errorStream = $_.Exception.Response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($errorStream)
        $errorBody = $reader.ReadToEnd()
        $reader.Close()
        Write-Host "Error: $errorBody" -ForegroundColor Red
    } catch {
        Write-Host "Could not read error" -ForegroundColor Red
    }
}

Start-Sleep -Seconds 2

# Test adding a vehicle
Write-Host ""
Write-Host "Testing POST /transport/vehicles" -ForegroundColor Cyan
$vehicleData = @{
    school_id = 1
    vehicle_number = "BUS001"
    capacity = 50
} | ConvertTo-Json

try {
    $resp = Invoke-WebRequest -Uri "$apiUrl/transport/vehicles" -Method POST -Headers $headers -Body $vehicleData -ErrorAction Stop
    Write-Host "Status: $($resp.StatusCode)" -ForegroundColor Green
    Write-Host "Response: $($resp.Content)" -ForegroundColor Gray
} catch {
    Write-Host "Status: $($_.Exception.Response.StatusCode.Value__)" -ForegroundColor Red
    try {
        $errorStream = $_.Exception.Response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($errorStream)
        $errorBody = $reader.ReadToEnd()
        $reader.Close()
        Write-Host "Error: $errorBody" -ForegroundColor Red
    } catch {
        Write-Host "Could not read error" -ForegroundColor Red
    }
}
