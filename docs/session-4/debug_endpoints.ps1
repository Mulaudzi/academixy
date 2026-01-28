$ApiUrl = "https://www.academixy.com/api"
$Token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJ1c2VyX2lkIjoiMSIsImVtYWlsIjoiYWRtaW5AYWNhZGVtaXh5LmNvbSIsInJvbGUiOiJhZG1pbiIsInNjaG9vbF9pZCI6IjEiLCJpYXQiOjE3Njg3ODEyMjMsImV4cCI6MTc2ODg2NzYyM30.SmdQxTmiXHwExjihzxengDqIEfT1Tm0LR3HzwHIFCNo"
$SchoolId = 1

$Headers = @{
    "Authorization" = "Bearer $Token"
    "X-School-ID" = $SchoolId
    "Content-Type" = "application/json"
}

function Test-Endpoint {
    param([string]$Name, [string]$Endpoint, [hashtable]$Data)
    
    Write-Host "$Name" -ForegroundColor Yellow
    try {
        $Response = Invoke-WebRequest -Uri "$ApiUrl$Endpoint" -Method POST -Headers $Headers -Body ($Data | ConvertTo-Json) -UseBasicParsing
        Write-Host "  SUCCESS: $($Response.StatusCode)" -ForegroundColor Green
    }
    catch {
        Write-Host "  Error: $($_.Exception.Response.StatusCode)" -ForegroundColor Red
        try {
            $ErrorStream = $_.Exception.Response.GetResponseStream()
            $Reader = New-Object System.IO.StreamReader($ErrorStream)
            $ErrorContent = $Reader.ReadToEnd() | ConvertFrom-Json
            Write-Host "  Message: $($ErrorContent.message)" -ForegroundColor Red
            if ($ErrorContent.error) {
                Write-Host "  Details: $($ErrorContent.error)" -ForegroundColor Red
            }
        } catch {}
    }
    Write-Host ""
}

Write-Host "DETAILED ERROR ANALYSIS" -ForegroundColor Cyan
Write-Host ""

Test-Endpoint "Teachers Error:" "/teachers" @{
    school_id = $SchoolId
    first_name = "Teacher"
    last_name = "Name"
    email = "teacher@test.com"
    phone = "555-5678"
    subject_id = 1
    qualification = "B.Ed"
}

Test-Endpoint "Classes Error:" "/classes" @{
    school_id = $SchoolId
    name = "Test Class"
    level = "10"
    capacity = 40
    teacher_id = 1
}

Test-Endpoint "Events Error:" "/events" @{
    school_id = $SchoolId
    name = "Test Event"
    description = "A test event"
    event_date = "2026-02-15"
    location = "School Hall"
}

Test-Endpoint "Subjects Error:" "/subjects" @{
    school_id = $SchoolId
    name = "Test Subject"
    code = "TST"
    description = "Test subject"
}
