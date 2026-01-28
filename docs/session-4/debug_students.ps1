$ApiUrl = "https://www.academixy.com/api"
$Token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SchoolId = 1

$Headers = @{
    "Authorization" = "Bearer $Token"
    "X-School-ID" = $SchoolId
    "Content-Type" = "application/json"
}

Write-Host "Testing POST /students with detailed error..." -ForegroundColor Yellow

$StudentData = @{
    school_id = $SchoolId
    first_name = "Jane"
    last_name = "Smith"
    date_of_birth = "2010-01-15"
    gender = "Female"
} | ConvertTo-Json

try {
    $Response = Invoke-WebRequest -Uri "$ApiUrl/students" -Method POST -Headers $Headers -Body $StudentData -UseBasicParsing
    Write-Host "✅ Success: $($Response.StatusCode)" -ForegroundColor Green
    $Response.Content | ConvertFrom-Json | ConvertTo-Json -Depth 3
}
catch {
    Write-Host "Status: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $ErrorStream = $_.Exception.Response.GetResponseStream()
    $Reader = New-Object System.IO.StreamReader($ErrorStream)
    $ErrorContent = $Reader.ReadToEnd()
    
    Write-Host "Error Response:" -ForegroundColor Yellow
    Write-Host $ErrorContent -ForegroundColor Red
}
