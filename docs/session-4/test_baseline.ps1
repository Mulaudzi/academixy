param()

$apiUrl = "https://www.academixy.com/api"

Write-Host "Testing previously working endpoint..." -ForegroundColor Cyan

# Test POST /admissions (this was fully working)
$admData = @{
    school_id = 1
    first_name = "Test"
    last_name = "Student $(Get-Date -Format 'yyyyMMdd_HHmmss')"
    email = "test$(Get-Date -Format 'yyyyMMdd_HHmmss')@test.com"
    phone = "555-1234"
    admission_date = (Get-Date).ToString("yyyy-MM-dd")
    status = "pending"
} | ConvertTo-Json

Write-Host "POST /admissions" -ForegroundColor Yellow

try {
    $response = Invoke-WebRequest -Uri "$apiUrl/admissions" -Method POST -ContentType "application/json" -Body $admData -ErrorAction Stop
    $result = $response.Content | ConvertFrom-Json
    Write-Host "SUCCESS - Code: $($result.data.admission_code)" -ForegroundColor Green
    Write-Host "Full response: $($result | ConvertTo-Json)" -ForegroundColor Gray
} catch {
    Write-Host "FAILED: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    try {
        $errorResponse = $_.Exception.Response.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($errorResponse)
        $errorBody = $reader.ReadToEnd()
        Write-Host "Error: $errorBody" -ForegroundColor Red
        $reader.Close()
    } catch {}
}
