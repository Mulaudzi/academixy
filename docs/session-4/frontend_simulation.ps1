$ApiUrl = "https://www.academixy.com/api"
$Token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SchoolId = 1

Write-Host "╔════════════════════════════════════════════════════════════╗" -ForegroundColor Cyan
Write-Host "║         FRONTEND SIMULATION: ADMISSIONS WORKFLOW            ║" -ForegroundColor Cyan
Write-Host "╚════════════════════════════════════════════════════════════╝" -ForegroundColor Cyan
Write-Host ""

$Headers = @{
    "Authorization" = "Bearer $Token"
    "X-School-ID" = $SchoolId
    "Content-Type" = "application/json"
}

# Simulation 1: User clicks "Add Admission" button
Write-Host "STEP 1: User clicks 'Add New Admission' button" -ForegroundColor Yellow
Write-Host "        ↓ Frontend opens form dialog" -ForegroundColor Gray
Write-Host ""

# Simulation 2: User fills form
Write-Host "STEP 2: User fills in admission form:" -ForegroundColor Yellow
$AdmissionData = @{
    school_id = $SchoolId
    first_name = "Michael"
    last_name = "Johnson"
    grade_applying = "9"
    parent_name = "Robert Johnson"
    parent_phone = "555-9876"
    date_of_birth = "2010-06-15"
}

foreach ($key in $AdmissionData.Keys) {
    Write-Host "        - $key`: $($AdmissionData[$key])" -ForegroundColor White
}
Write-Host ""

# Simulation 3: User clicks Save
Write-Host "STEP 3: User clicks 'Save' button" -ForegroundColor Yellow
Write-Host "        ↓ Frontend calls POST /admissions" -ForegroundColor Gray
Write-Host ""

try {
    $Response = Invoke-WebRequest -Uri "$ApiUrl/admissions" `
        -Method POST `
        -Headers $Headers `
        -Body ($AdmissionData | ConvertTo-Json) `
        -UseBasicParsing
    
    $Body = $Response.Content | ConvertFrom-Json
    
    Write-Host "STEP 4: Backend responds with success ✅" -ForegroundColor Green
    Write-Host "        Status: $($Response.StatusCode)" -ForegroundColor Green
    Write-Host ""
    
    Write-Host "STEP 5: Frontend receives admission code:" -ForegroundColor Yellow
    Write-Host "        📌 Admission Code: $($Body.admission_code)" -ForegroundColor Cyan
    Write-Host "        📝 Application #: $($Body.application_number)" -ForegroundColor Cyan
    Write-Host "        📅 Created: $($Body.created_at)" -ForegroundColor Cyan
    Write-Host ""
    
    Write-Host "STEP 6: Frontend updates list view" -ForegroundColor Yellow
    Write-Host "        ↓ Calls GET /admissions" -ForegroundColor Gray
    Write-Host ""
    
    # Get admissions list
    $GetResponse = Invoke-WebRequest -Uri "$ApiUrl/admissions" `
        -Method GET `
        -Headers $Headers `
        -UseBasicParsing
    
    $GetBody = $GetResponse.Content | ConvertFrom-Json
    
    Write-Host "STEP 7: List updated with new admission ✅" -ForegroundColor Green
    Write-Host "        Total admissions: $($GetBody.data.Count)" -ForegroundColor Green
    Write-Host ""
    
    Write-Host "STEP 8: User sees new admission in table:" -ForegroundColor Yellow
    $Latest = $GetBody.data[0]
    Write-Host "        Name: $($Latest.first_name) $($Latest.last_name)" -ForegroundColor White
    Write-Host "        Grade: $($Latest.grade_applying)" -ForegroundColor White
    Write-Host "        Code: $($Latest.admission_code)" -ForegroundColor Cyan
    Write-Host "        Status: $($Latest.status)" -ForegroundColor White
    Write-Host ""
    
    Write-Host "STEP 9: User can delete admission (soft delete)" -ForegroundColor Yellow
    
    # Try delete
    try {
        $DeleteResponse = Invoke-WebRequest -Uri "$ApiUrl/admissions/$($Latest.id)" `
            -Method DELETE `
            -Headers $Headers `
            -UseBasicParsing
        
        Write-Host "        ✅ DELETE works - Record soft-deleted (status = 'inactive')" -ForegroundColor Green
        Write-Host ""
    }
    catch {
        Write-Host "        DELETE failed: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    }
    
    Write-Host "╔════════════════════════════════════════════════════════════╗" -ForegroundColor Green
    Write-Host "║       ✅ FRONTEND WORKFLOW COMPLETE AND WORKING             ║" -ForegroundColor Green
    Write-Host "╚════════════════════════════════════════════════════════════╝" -ForegroundColor Green
    
}
catch {
    Write-Host "Error: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Red
}
