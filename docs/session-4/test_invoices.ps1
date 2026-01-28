$ApiUrl = "https://www.academixy.com/api"
$Token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SchoolId = 1

Write-Host "=== INVOICE TEST ===" -ForegroundColor Cyan
Write-Host ""

$Headers = @{
    "Authorization" = "Bearer $Token"
    "X-School-ID" = $SchoolId
    "Content-Type" = "application/json"
}

$InvoiceData = @{
    school_id = $SchoolId
    student_id = 1
    amount = 50000
    due_date = "2026-02-19"
    description = "Test Invoice"
} | ConvertTo-Json

Write-Host "Testing POST /invoices..." -ForegroundColor Yellow
Write-Host "Payload: $InvoiceData" -ForegroundColor Gray
Write-Host ""

try {
    $Response = Invoke-WebRequest -Uri "$ApiUrl/invoices" `
        -Method POST `
        -Headers $Headers `
        -Body $InvoiceData `
        -UseBasicParsing
    
    Write-Host "✅ Success: $($Response.StatusCode)" -ForegroundColor Green
    Write-Host $Response.Content
}
catch {
    Write-Host "❌ Error: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
    
    # Try to get error details
    try {
        $ErrorResponse = $_ | Select-Object -ExpandProperty Exception | Select-Object -ExpandProperty Response
        $Reader = New-Object System.IO.StreamReader($ErrorResponse.GetResponseStream())
        $ErrorContent = $Reader.ReadToEnd()
        Write-Host "Error Details:" -ForegroundColor Yellow
        Write-Host $ErrorContent -ForegroundColor Red
    }
    catch {
        Write-Host "Could not read error response"
    }
}
