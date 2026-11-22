param(
    [string]$MariaDbBin = 'C:\xampp\mysql\bin',
    [string]$Php = 'php',
    [ValidateRange(1024, 65535)][int]$FrontendPort = 8090
)
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$statePath = Join-Path $projectRoot 'storage\local'
& $Php (Join-Path $PSScriptRoot 'prepare.php')
if ($LASTEXITCODE -ne 0) { throw 'Local configuration preparation failed.' }
$dataPath = Join-Path $statePath 'mysql'
$serverPath = Join-Path $MariaDbBin 'mysqld.exe'
if (!(Test-Path -LiteralPath $serverPath)) { throw "MariaDB executable not found: $serverPath" }
if (!(Test-Path -LiteralPath (Join-Path $dataPath 'mysql'))) {
    if (Test-Path -LiteralPath $dataPath) { throw 'Incomplete data directory exists. Inspect it before initializing; nothing was removed.' }
    & (Join-Path $MariaDbBin 'mysql_install_db.exe') "--datadir=$dataPath" '--port=3318' '--silent'
    if ($LASTEXITCODE -ne 0) { throw 'Isolated MariaDB initialization failed.' }
}
$runningPath = Join-Path $statePath 'processes.json'
$processRecords = @()
if (Test-Path -LiteralPath $runningPath) { $processRecords = ConvertFrom-Json -InputObject (Get-Content -LiteralPath $runningPath -Raw) }
function Start-LocalService($ServiceName, $Executable, $Arguments, $Port) {
    $listener = Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue
    $saved = $processRecords | Where-Object { $_.name -eq $ServiceName }
    if ($listener) {
        if (!$saved -or $saved.pid -notin $listener.OwningProcess) { throw "Port $Port is occupied by an unmanaged process." }
        return $saved
    }
    $process = Start-Process -FilePath $Executable -ArgumentList $Arguments -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $statePath "$ServiceName.stdout.log") -RedirectStandardError (Join-Path $statePath "$ServiceName.stderr.log")
    $record = [pscustomobject]@{name=$ServiceName; pid=$process.Id; executable=$Executable; started=$process.StartTime.ToUniversalTime().ToString('o')}
    $script:processRecords = @($processRecords | Where-Object { $_.name -ne $ServiceName }) + $record
    ConvertTo-Json -InputObject @($script:processRecords) | Set-Content -LiteralPath $runningPath -Encoding UTF8
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        Start-Sleep -Milliseconds 250
        if ($process.HasExited) { throw "$ServiceName stopped; inspect storage/local/$ServiceName.stderr.log" }
        if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) { return $record }
    }
    throw "$ServiceName did not begin listening on $Port."
}
$mysqlArgs = @('--no-defaults', "--basedir=`"$((Split-Path $MariaDbBin -Parent) -replace '\\','/')`"", "--datadir=`"$($dataPath -replace '\\','/')`"", '--port=3318', '--bind-address=127.0.0.1', '--skip-name-resolve', '--max-allowed-packet=32M')
$null = Start-LocalService 'database' $serverPath $mysqlArgs 3318
& $Php (Join-Path $PSScriptRoot 'initialize.php')
if ($LASTEXITCODE -ne 0) { throw 'Local database bootstrap failed. Existing data retained.' }
& $Php (Join-Path $PSScriptRoot 'migrate-core.php')
if ($LASTEXITCODE -ne 0) { throw 'Core migrations failed. Existing data retained.' }
$phpPath = (Get-Command $Php).Source
$null = Start-LocalService 'api' $phpPath @('-S', '127.0.0.1:8081', '-t', 'api', 'api/router.php') 8081
$nodePath = (Get-Command node).Source
$null = Start-LocalService 'frontend' $nodePath @('node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', $FrontendPort, '--strictPort') $FrontendPort
Write-Output "Frontend: http://127.0.0.1:$FrontendPort | API: http://127.0.0.1:$FrontendPort/api | Database: 127.0.0.1:3318"
Write-Output 'Synthetic login details: storage/local/test-accounts.json. Stop with scripts/local/stop.ps1.'
