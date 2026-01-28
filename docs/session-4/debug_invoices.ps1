$ApiUrl = "https://www.academixy.com/api"
$Token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SchoolId = 1

$Headers = @{
    "Authorization" = "Bearer $Token"
    "X-School-ID" = $SchoolId
    "Content-Type" = "application/json"
}

Write-Host "Testing POST /invoices with detailed error..." -ForegroundColor Yellow
Write-Host ""

$InvoiceData = @{
    school_id = $SchoolId
    student_id = 1
    due_date = "2026-02-19"
    items = @(
        @{
            description = "Tuition"
            quantity = 1
            unit_price = 50000
        }
    )
} | ConvertTo-Json -Depth 3

try {
    $Response = Invoke-WebRequest -Uri "$ApiUrl/invoices" -Method POST -Headers $Headers -Body $InvoiceData -UseBasicParsing
    Write-Host "✅ Success: $($Response.StatusCode)" -ForegroundColor Green
    Write-Host $Response.Content | ConvertFrom-Json | ConvertTo-Json -Depth 3
}
catch {
    Write-Host "Status: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    $ErrorStream = $_.Exception.Response.GetResponseStream()
    $Reader = New-Object System.IO.StreamReader($ErrorStream)
    $ErrorContent = $Reader.ReadToEnd()
    
    Write-Host "Raw Error Response:" -ForegroundColor Yellow
    Write-Host $ErrorContent -ForegroundColor Red
}
