param([ValidateRange(1024,65535)][int]$Port = 8095)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$stamp = (Get-Date).ToUniversalTime().ToString('yyyyMMddTHHmmssZ')
$artifacts = Join-Path $root "storage\checkpoints\$stamp-email-verification"
$secrets = Join-Path $artifacts 'secrets'
foreach ($path in @($artifacts, $secrets, (Join-Path $artifacts 'runtime'), (Join-Path $artifacts 'providers'), (Join-Path $artifacts 'container'))) {
    $null = New-Item -ItemType Directory -Path $path -Force
}
function Write-Secret([string]$Name) {
    $bytes = New-Object byte[] 32
    [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
    [System.IO.File]::WriteAllText((Join-Path $secrets $Name), [Convert]::ToHexString($bytes).ToLowerInvariant())
}
foreach ($name in @('root-db-password','runtime-db-password','migration-db-password','jwt-secret')) { Write-Secret $name }

$env:CHECKPOINT_RUN = $stamp
$env:ARTIFACTS_DIR = $artifacts
$env:CHECKPOINT_HTTP_PORT = [string]$Port
$env:CHECKPOINT_SUBNET = '172.31.248.0/28'
$project = ('academixy-auth-' + $stamp).ToLowerInvariant()
$compose = Join-Path $root 'docker\checkpoint\compose.yaml'
$state = [ordered]@{ run=$stamp; project=$project; artifacts=$artifacts; status='STARTED'; commands=@() }
try {
    $state.commands += 'docker compose up --build -d web db capture'
    & docker compose -p $project -f $compose up --build -d web db capture
    if ($LASTEXITCODE -ne 0) { throw 'Checkpoint services failed to start' }
    $state.commands += 'docker compose run --rm init'
    & docker compose -p $project -f $compose run --rm init
    if ($LASTEXITCODE -ne 0) { throw 'Checkpoint database initialization failed' }
    for ($attempt=0; $attempt -lt 60; $attempt++) {
        try { $health = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$Port/api/health" -TimeoutSec 3; if ($health.StatusCode -eq 200) { break } } catch {}
        Start-Sleep -Seconds 1
    }
    if (!$health -or $health.StatusCode -ne 200) { throw 'Checkpoint API did not become healthy' }
    $env:ACADEMIXY_TEST_BASE = "http://127.0.0.1:$Port"
    $env:ACADEMIXY_MAIL_DIR = Join-Path $artifacts 'runtime\mail'
    $state.commands += 'node scripts/local/core-registration.mjs'
    & node (Join-Path $root 'scripts\local\core-registration.mjs')
    if ($LASTEXITCODE -ne 0) { throw 'Email verification integration regression failed' }
    Copy-Item -LiteralPath (Join-Path $root 'storage\local\core-registration.json') -Destination (Join-Path $artifacts 'core-registration.json')
    $state.status = 'PASS'
} catch {
    $state.status = 'FAIL'
    $state.error = $_.Exception.Message
    throw
} finally {
    $state.commands += 'docker compose down (volume preserved)'
    & docker compose -p $project -f $compose down
    $state.finished_at = (Get-Date).ToUniversalTime().ToString('o')
    $state | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath (Join-Path $artifacts 'run.json') -Encoding UTF8
    Write-Output "Evidence: $artifacts"
}
