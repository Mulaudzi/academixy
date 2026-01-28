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

# Test GET /auth/me
Write-Host "Testing GET /auth/me" -ForegroundColor Cyan
try {
    $resp = Invoke-WebRequest -Uri "$apiUrl/auth/me" -Method GET -Headers $headers -ErrorAction Stop
    Write-Host "Status: $($resp.StatusCode)" -ForegroundColor Green
    $data = $resp.Content | ConvertFrom-Json
    Write-Host "Raw response:" -ForegroundColor Yellow
    Write-Host ($data | ConvertTo-Json -Depth 3) -ForegroundColor Gray
    Write-Host ""
    Write-Host "success field: $($data.success)" -ForegroundColor Cyan
    Write-Host "data field exists: $($null -ne $data.data)" -ForegroundColor Cyan
} catch {
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}

Start-Sleep -Seconds 2

# Test GET /health/detailed
Write-Host "Testing GET /health/detailed" -ForegroundColor Cyan
try {
    $resp = Invoke-WebRequest -Uri "$apiUrl/health/detailed" -Method GET -Headers $headers -ErrorAction Stop
    Write-Host "Status: $($resp.StatusCode)" -ForegroundColor Green
    $data = $resp.Content | ConvertFrom-Json
    Write-Host "Raw response:" -ForegroundColor Yellow
    Write-Host ($data | ConvertTo-Json -Depth 3) -ForegroundColor Gray
    Write-Host ""
    Write-Host "success field: $($data.success)" -ForegroundColor Cyan
    Write-Host "data field exists: $($null -ne $data.data)" -ForegroundColor Cyan
} catch {
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}

Start-Sleep -Seconds 2

# Test GET /invoices
Write-Host "Testing GET /invoices" -ForegroundColor Cyan
try {
    $resp = Invoke-WebRequest -Uri "$apiUrl/invoices?limit=5" -Method GET -Headers $headers -ErrorAction Stop
    Write-Host "Status: $($resp.StatusCode)" -ForegroundColor Green
    $data = $resp.Content | ConvertFrom-Json
    Write-Host "Raw response:" -ForegroundColor Yellow
    Write-Host ($data | ConvertTo-Json -Depth 3) -ForegroundColor Gray
    Write-Host ""
    Write-Host "success field: $($data.success)" -ForegroundColor Cyan
    Write-Host "data field exists: $($null -ne $data.data)" -ForegroundColor Cyan
} catch {
    Write-Host "Error: $($_.Exception.Message)" -ForegroundColor Red
}
