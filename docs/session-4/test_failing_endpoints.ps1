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

Start-Sleep -Seconds 1

Write-Host "Testing GET /health" -ForegroundColor Cyan
try {
    $resp = Invoke-WebRequest -Uri "$apiUrl/health" -Method GET -Headers $headers -ErrorAction Stop
    Write-Host "Status: $($resp.StatusCode)" -ForegroundColor Green
    $data = $resp.Content | ConvertFrom-Json
    Write-Host "success field: $($data.success)" -ForegroundColor Yellow
    Write-Host "First 500 chars:" -ForegroundColor Yellow
    Write-Host ($data | ConvertTo-Json -Depth 2).Substring(0, 500) -ForegroundColor Gray
} catch {
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}

Start-Sleep -Seconds 1

Write-Host ""
Write-Host "Testing GET /invoices" -ForegroundColor Cyan
try {
    $resp = Invoke-WebRequest -Uri "$apiUrl/invoices?limit=5" -Method GET -Headers $headers -ErrorAction Stop
    Write-Host "Status: $($resp.StatusCode)" -ForegroundColor Green
    $data = $resp.Content | ConvertFrom-Json
    Write-Host "success field: $($data.success)" -ForegroundColor Yellow
    Write-Host "data field: $($null -ne $data.data)" -ForegroundColor Yellow
    Write-Host "First 500 chars:" -ForegroundColor Yellow
    Write-Host ($data | ConvertTo-Json -Depth 1).Substring(0, 500) -ForegroundColor Gray
} catch {
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}
