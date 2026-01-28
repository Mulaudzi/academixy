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
$resp = Invoke-WebRequest -Uri "$apiUrl/health" -Method GET -Headers $headers -ErrorAction Stop
$data = $resp.Content | ConvertFrom-Json

Write-Host "Status Code: $($resp.StatusCode)" -ForegroundColor Green
Write-Host "Raw response (first 800 chars):" -ForegroundColor Yellow
$json = $data | ConvertTo-Json -Depth 2
Write-Host $json.Substring(0, [Math]::Min(800, $json.Length)) -ForegroundColor Gray

Write-Host ""
Write-Host "Parsed fields:" -ForegroundColor Yellow
Write-Host "  success: $($data.success)" -ForegroundColor Gray
Write-Host "  message: $($data.message)" -ForegroundColor Gray
Write-Host "  has data: $($null -ne $data.data)" -ForegroundColor Gray
if ($data.data) {
    Write-Host "  data.status: $($data.data.status)" -ForegroundColor Gray
}
