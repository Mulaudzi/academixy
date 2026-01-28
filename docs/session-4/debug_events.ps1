$ApiUrl = "https://www.academixy.com/api"
$Token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SchoolId = 1

$Headers = @{
    "Authorization" = "Bearer $Token"
    "X-School-ID" = $SchoolId
    "Content-Type" = "application/json"
}

Write-Host "Debugging POST /events error..." -ForegroundColor Yellow
Write-Host ""

$Data = @{
    school_id = $SchoolId
    title = "Test Event"
    description = "Test"
    start_date = "2026-02-15"
} | ConvertTo-Json

try {
    $Response = Invoke-WebRequest -Uri "$ApiUrl/events" -Method POST -Headers $Headers -Body $Data -UseBasicParsing
    Write-Host "Success: $($Response.StatusCode)" -ForegroundColor Green
}
catch {
    Write-Host "Error: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $ErrorStream = $_.Exception.Response.GetResponseStream()
    $Reader = New-Object System.IO.StreamReader($ErrorStream)
    $ErrorContent = $Reader.ReadToEnd() | ConvertFrom-Json
    
    Write-Host "Message: $($ErrorContent.message)" -ForegroundColor Red
    Write-Host "Details: $($ErrorContent.error)" -ForegroundColor Red
    Write-Host "File: $($ErrorContent.file)" -ForegroundColor Red
}
