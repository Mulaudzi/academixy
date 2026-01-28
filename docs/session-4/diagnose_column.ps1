# Check the exact column name in the database
$API_URL = "https://www.academixy.com/api"
$TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"

Write-Host "Testing with BOTH possible column names..." -ForegroundColor Yellow
Write-Host ""

$headers = @{
    'Authorization' = "Bearer $TOKEN"
    'X-School-ID' = '1'
    'Content-Type' = 'application/json'
}

# Try with admission_code (singular)
Write-Host "Test 1: Using admission_code (singular)..." -ForegroundColor Cyan
$data1 = @{
    school_id = 1
    first_name = "Test1"
    last_name = "Singular"
    grade_applying = "10"
    parent_name = "Parent"
    parent_phone = "123"
} | ConvertTo-Json

try {
    $response = Invoke-RestMethod -Uri "$API_URL/admissions" -Headers $headers -Method POST -Body $data1 -TimeoutSec 5
    Write-Host "✅ SUCCESS with admission_code" -ForegroundColor Green
    Write-Host "Response: $($response.data.admission_code)" -ForegroundColor Green
} catch {
    $msg = $_.Exception.Message
    Write-Host "❌ FAILED: $msg" -ForegroundColor Red
}

Write-Host ""
Write-Host "Test 2: Check what column actually exists..." -ForegroundColor Cyan
Write-Host "If 'admission_code' exists: use singular" -ForegroundColor Yellow
Write-Host "If 'admissions_code' exists: use plural" -ForegroundColor Yellow
Write-Host ""
Write-Host "The error should tell us which one the database has." -ForegroundColor Gray
