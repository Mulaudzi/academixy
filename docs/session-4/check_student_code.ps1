$ApiUrl = "https://www.academixy.com/api"
$Token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SchoolId = 1

$Headers = @{
    "Authorization" = "Bearer $Token"
    "X-School-ID" = $SchoolId
    "Content-Type" = "application/json"
}

Write-Host "Testing GET /students (latest)..." -ForegroundColor Yellow

try {
    $Response = Invoke-WebRequest -Uri "$ApiUrl/students" -Method GET -Headers $Headers -UseBasicParsing
    $Body = $Response.Content | ConvertFrom-Json
    Write-Host "✅ Got students" -ForegroundColor Green
    
    if ($Body.data -and $Body.data.Count -gt 0) {
        $Latest = $Body.data[0]
        Write-Host ""
        Write-Host "Latest Student:" -ForegroundColor Cyan
        Write-Host "  ID: $($Latest.id)" -ForegroundColor White
        Write-Host "  Name: $($Latest.first_name) $($Latest.last_name)" -ForegroundColor White
        Write-Host "  Code: $($Latest.student_code)" -ForegroundColor Green
    }
}
catch {
    Write-Host "❌ Error: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
}
