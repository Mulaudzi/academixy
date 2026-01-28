# Quick diagnostic test - simplified
$API_URL = "https://www.academixy.com/api"
$TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SCHOOL_ID = "1"

$headers = @{
    'Authorization' = "Bearer $TOKEN"
    'X-School-ID' = $SCHOOL_ID
    'Content-Type' = 'application/json'
}

Write-Host "=== API DIAGNOSTIC TEST ===" -ForegroundColor Cyan
Write-Host ""

# Test 1: Simple GET
Write-Host "1. Testing GET /classes..." -ForegroundColor Yellow
try {
    $response = Invoke-RestMethod -Uri "$API_URL/classes" -Headers $headers -Method GET -TimeoutSec 5
    Write-Host "   Response: Success" -ForegroundColor Green
    Write-Host "   Data count: $($response.data.Count)"
} catch {
    Write-Host "   Error: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host ""
Write-Host "2. Testing POST /admissions..." -ForegroundColor Yellow

$today = (Get-Date).ToString("yyyy-MM-dd")
$data = @{
    school_id = 1
    first_name = "TestStudent"
    last_name = "Demo"
    grade_applying = "1"
    parent_name = "Parent"
    parent_phone = "1234567890"
} | ConvertTo-Json

Write-Host "   Request body: $data" -ForegroundColor Gray
try {
    $response = Invoke-RestMethod -Uri "$API_URL/admissions" -Headers $headers -Method POST -Body $data -TimeoutSec 5
    Write-Host "   Response: Success" -ForegroundColor Green
    Write-Host "   Generated Code: $($response.data.admission_code)" -ForegroundColor Green
} catch {
    Write-Host "   Error: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "   Full error: $($_.Exception.Response)" -ForegroundColor Red
}

Write-Host ""
Write-Host "3. Testing DELETE /students/10..." -ForegroundColor Yellow
try {
    $response = Invoke-RestMethod -Uri "$API_URL/students/10" -Headers $headers -Method DELETE -TimeoutSec 5
    Write-Host "   Response: Success" -ForegroundColor Green
    Write-Host "   Message: $($response.message)" -ForegroundColor Green
} catch {
    Write-Host "   Error: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host ""
