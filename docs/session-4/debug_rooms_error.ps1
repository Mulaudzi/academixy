param()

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

$roomData = @{
    school_id = 1
    name = "Debug Room"
    capacity = 50
} | ConvertTo-Json

Write-Host "Testing POST /rooms with detailed error output" -ForegroundColor Cyan
Write-Host ""

try {
    $resp = Invoke-WebRequest -Uri "$apiUrl/rooms" -Method POST -Headers $headers -Body $roomData -ErrorAction Stop
    Write-Host "Success: $($resp.Content)" -ForegroundColor Green
} catch {
    Write-Host "Status Code: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    try {
        $errorResponse = $_.Exception.Response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($errorResponse)
        $errorBody = $reader.ReadToEnd()
        $reader.Close()
        Write-Host "Error Response:" -ForegroundColor Red
        Write-Host $errorBody -ForegroundColor Gray
    } catch {
        Write-Host "Could not read error" -ForegroundColor Red
    }
}
