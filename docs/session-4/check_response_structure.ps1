param()

$apiUrl = "https://www.academixy.com/api"
$schoolId = 1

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

# Test POST /classes
Write-Host "Testing POST /classes" -ForegroundColor Yellow

$classData = @{
    school_id = $schoolId
    name = "Debug Class $(Get-Date -Format 'yyyyMMdd_HHmmss')"
    grade = "10"
} | ConvertTo-Json

$resp = Invoke-WebRequest -Uri "$apiUrl/classes" -Method POST -Headers $headers -Body $classData -ErrorAction Stop
$result = $resp.Content | ConvertFrom-Json

Write-Host "Full Response:" -ForegroundColor Cyan
Write-Host ($result | ConvertTo-Json -Depth 10) -ForegroundColor Gray
