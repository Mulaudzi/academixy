param()

$apiUrl = "https://www.academixy.com/api"

# Login
$loginData = @{
    email = "admin@academixy.com"
    password = "Test@123"
} | ConvertTo-Json

Write-Host "Authenticating..." -ForegroundColor Yellow
$loginResp = Invoke-WebRequest -Uri "$apiUrl/auth/login" -Method POST -ContentType "application/json" -Body $loginData -ErrorAction Stop -UseBasicParsing
$token = ($loginResp.Content | ConvertFrom-Json).data.token
Write-Host "Got token: $($token.Substring(0, 20))..." -ForegroundColor Green

$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}

function Test-Endpoint-Verbose {
    param(
        [string]$Name,
        [string]$Endpoint,
        [string]$Method = "GET",
        [int]$Delay = 1
    )
    
    Start-Sleep -Seconds $Delay
    
    Write-Host ""
    Write-Host "Testing: $Name" -ForegroundColor Cyan
    Write-Host "URL: $apiUrl/$Endpoint" -ForegroundColor Gray
    
    try {
        $resp = Invoke-WebRequest -Uri "$apiUrl/$Endpoint" -Method $Method -Headers $headers -ErrorAction Stop -UseBasicParsing
        $data = $resp.Content | ConvertFrom-Json
        Write-Host "Status: $($resp.StatusCode)" -ForegroundColor Green
        Write-Host "Success: $($data.success)" -ForegroundColor Green
        if ($data.data) {
            Write-Host "Data count: $(($data.data | Measure-Object).Count)" -ForegroundColor Green
        }
    } catch {
        $statusCode = $_.Exception.Response.StatusCode.Value__
        Write-Host "Status: $statusCode" -ForegroundColor Red
        
        try {
            $errorStream = $_.Exception.Response.GetResponseStream()
            $reader = New-Object System.IO.StreamReader($errorStream)
            $errorBody = $reader.ReadToEnd()
            $reader.Close()
            $errorData = $errorBody | ConvertFrom-Json
            Write-Host "Message: $($errorData.message)" -ForegroundColor Red
        } catch {
            Write-Host "Could not parse error" -ForegroundColor Red
        }
    }
}

Write-Host "============================================" -ForegroundColor Yellow
Write-Host "DETAILED FAILURE DIAGNOSIS" -ForegroundColor Yellow
Write-Host "============================================" -ForegroundColor Yellow

Test-Endpoint-Verbose -Name "GET /auth/me" -Endpoint "auth/me"

Test-Endpoint-Verbose -Name "GET /staff" -Endpoint "staff?limit=5"

Test-Endpoint-Verbose -Name "GET /library/books" -Endpoint "library/books?limit=5"

Test-Endpoint-Verbose -Name "GET /invoices" -Endpoint "invoices?limit=5"

Test-Endpoint-Verbose -Name "GET /grades" -Endpoint "grades?limit=5"

Test-Endpoint-Verbose -Name "GET /attendance" -Endpoint "attendance?limit=5"

Test-Endpoint-Verbose -Name "GET /health" -Endpoint "health"

Test-Endpoint-Verbose -Name "GET /health/detailed" -Endpoint "health/detailed"

Write-Host ""
Write-Host "============================================" -ForegroundColor Yellow
Write-Host "END DIAGNOSTIC" -ForegroundColor Yellow
Write-Host "============================================" -ForegroundColor Yellow
