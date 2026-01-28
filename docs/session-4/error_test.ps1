# Test with error capture
$API_URL = "https://www.academixy.com/api"
$TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SCHOOL_ID = "1"

$headers = @{
    'Authorization' = "Bearer $TOKEN"
    'X-School-ID' = $SCHOOL_ID
    'Content-Type' = 'application/json'
}

Write-Host "=== API ERROR DIAGNOSTIC ===" -ForegroundColor Cyan
Write-Host ""

# Test with exception detail capture
$data = @{
    school_id = 1
    first_name = "John"
    last_name = "Doe"
    grade_applying = "10"
    parent_name = "Parent"
    parent_phone = "123"
} | ConvertTo-Json

Write-Host "Attempting POST /admissions..." -ForegroundColor Yellow
Write-Host "Headers: $(($headers.GetEnumerator() | ForEach-Object { "$($_.Key): $($_.Value)" }) -join ', ')" -ForegroundColor Gray
Write-Host "Body: $data" -ForegroundColor Gray
Write-Host ""

try {
    $response = Invoke-WebRequest -Uri "$API_URL/admissions" `
        -Headers $headers `
        -Method POST `
        -Body $data `
        -TimeoutSec 10 `
        -SkipHttpErrorCheck

    Write-Host "Status Code: $($response.StatusCode)" -ForegroundColor Green
    Write-Host "Response Body:"
    Write-Host $response.Content -ForegroundColor Yellow
} catch {
    Write-Host "Exception Caught:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    Write-Host ""
    if ($_.Exception.Response) {
        Write-Host "Response Status: $($_.Exception.Response.StatusCode)" -ForegroundColor Yellow
        $stream = $_.Exception.Response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream)
        $responseBody = $reader.ReadToEnd()
        Write-Host "Error Details: $responseBody" -ForegroundColor Yellow
        $reader.Close()
    }
}
