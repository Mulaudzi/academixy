# Check if migration actually ran
$API_URL = "https://www.academixy.com/api"
$TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SCHOOL_ID = "1"

$headers = @{
    'Authorization' = "Bearer $TOKEN"
    'X-School-ID' = $SCHOOL_ID
    'Content-Type' = 'application/json'
}

Write-Host "=== MIGRATION VERIFICATION TEST ===" -ForegroundColor Cyan
Write-Host ""

# Try a simple POST to see actual error
$data = @{
    school_id = 1
    first_name = "Test"
    last_name = "User"
    grade_applying = "10"
    parent_name = "Parent"
    parent_phone = "1234567890"
} | ConvertTo-Json

Write-Host "Sending POST /admissions request..." -ForegroundColor Yellow
Write-Host "Payload: $data" -ForegroundColor Gray
Write-Host ""

try {
    $response = Invoke-WebRequest -Uri "$API_URL/admissions" `
        -Headers $headers `
        -Method POST `
        -Body $data `
        -TimeoutSec 10 `
        -ContentType 'application/json'
    
    Write-Host "Response Status: $($response.StatusCode)" -ForegroundColor Green
    Write-Host "Response Body: $($response.Content)" -ForegroundColor Green
} catch {
    Write-Host "Status Code: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    Write-Host "Error Message: $($_.Exception.Message)" -ForegroundColor Red
    
    try {
        $stream = $_.Exception.Response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream)
        $errorBody = $reader.ReadToEnd()
        $reader.Close()
        
        Write-Host ""
        Write-Host "Full Error Response:" -ForegroundColor Yellow
        Write-Host $errorBody -ForegroundColor Yellow
        
        # Try to parse as JSON
        try {
            $errorJson = $errorBody | ConvertFrom-Json
            Write-Host ""
            Write-Host "Parsed Error Details:" -ForegroundColor Red
            Write-Host "  Message: $($errorJson.message)" -ForegroundColor Red
            Write-Host "  Error: $($errorJson.error)" -ForegroundColor Red
            Write-Host "  File: $($errorJson.file)" -ForegroundColor Red
        } catch {}
    } catch {}
}
