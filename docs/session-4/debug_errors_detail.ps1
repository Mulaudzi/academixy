$apiUrl = "https://www.academixy.com/api"
$schoolId = 1

Write-Host "Getting detailed error info`n" -ForegroundColor Cyan

# Test rooms first since it's the new one
Write-Host "Testing POST /rooms" -ForegroundColor Yellow
$roomData = @{
    school_id = $schoolId
    name = "Debug Room $(Get-Date -Format 'yyyyMMdd_HHmmss')"
    capacity = 50
} | ConvertTo-Json

Write-Host "Request Body: $roomData`n" -ForegroundColor Gray

try {
    $response = Invoke-WebRequest -Uri "$apiUrl/rooms" -Method POST -ContentType "application/json" -Body $roomData -ErrorAction Stop
    $result = $response.Content | ConvertFrom-Json
    Write-Host "✅ Response: $($result | ConvertTo-Json -Depth 5)" -ForegroundColor Green
} catch {
    Write-Host "Response Status: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    Write-Host "Response Body:" -ForegroundColor Red
    $errorResponse = $_.Exception.Response.GetResponseStream()
    $reader = New-Object System.IO.StreamReader($errorResponse)
    $errorBody = $reader.ReadToEnd()
    Write-Host $errorBody -ForegroundColor Red
    $reader.Close()
}
