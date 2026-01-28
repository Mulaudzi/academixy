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

Write-Host "Testing GET /health" -ForegroundColor Cyan
try {
    $resp = Invoke-WebRequest -Uri "$apiUrl/health" -Method GET -Headers $headers -ErrorAction Stop
    Write-Host "Status: $($resp.StatusCode)" -ForegroundColor Green
    Write-Host "Content length: $($resp.Content.Length)" -ForegroundColor Yellow
    Write-Host "Raw content:" -ForegroundColor Yellow
    Write-Host "$($resp.Content)" -ForegroundColor Gray
} catch {
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}
