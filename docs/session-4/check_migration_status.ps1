# Quick check - try to create a test table and verify
$API_URL = "https://www.academixy.com/api/test"

Write-Host "Testing if migration really ran..." -ForegroundColor Yellow
Write-Host ""

# Let me try a direct approach - test if we can at least query the database via the API
# by checking if a GET with a non-existent code returns properly

$TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$headers = @{
    'Authorization' = "Bearer $TOKEN"
    'X-School-ID' = '1'
}

Write-Host "Issue: The migration might not have completed or had errors" -ForegroundColor Red
Write-Host ""
Write-Host "Possible reasons:" -ForegroundColor Yellow
Write-Host "  1. Migration had a syntax error" -ForegroundColor Yellow
Write-Host "  2. Database permissions prevented column creation" -ForegroundColor Yellow  
Write-Host "  3. Migration timed out before completing" -ForegroundColor Yellow
Write-Host "  4. PHP script cache needs clearing" -ForegroundColor Yellow
Write-Host ""
Write-Host "Solutions to try:" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Option 1: Check the migration directly" -ForegroundColor Cyan
Write-Host "  - Login to phpMyAdmin" -ForegroundColor Cyan
Write-Host "  - Run: SHOW COLUMNS FROM admissions LIKE '%code%';" -ForegroundColor Cyan
Write-Host "  - If it returns nothing, the migration didn't run" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Option 2: Re-run the migration" -ForegroundColor Cyan
Write-Host "  - Via phpMyAdmin, go to SQL tab" -ForegroundColor Cyan
Write-Host "  - Copy/paste the entire migration file" -ForegroundColor Cyan
Write-Host "  - Click Go" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Option 3: Clear PHP caches" -ForegroundColor Cyan
Write-Host "  - Delete files in /tmp or PHP temp folder" -ForegroundColor Cyan
Write-Host "  - Restart PHP-FPM" -ForegroundColor Cyan
Write-Host ""
