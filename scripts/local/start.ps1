param(
    [string]$MariaDbBin = 'C:\xampp\mysql\bin',
    [string]$Php = 'php',
    [ValidateRange(1024, 65535)][int]$DatabasePort = 3318,
    [ValidateRange(1024, 65535)][int]$ApiPort = 8081,
    [ValidateRange(1024, 65535)][int]$FrontendPort = 8090
)
$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$statePath = Join-Path $projectRoot 'storage\local'
$env:ACADEMIXY_LOCAL_DB_PORT = [string]$DatabasePort
& $Php (Join-Path $PSScriptRoot 'prepare.php')
if ($LASTEXITCODE -ne 0) { throw 'Local configuration preparation failed.' }
$dataPath = Join-Path $statePath 'mysql'
$serverPath = Join-Path $MariaDbBin 'mysqld.exe'
if (!(Test-Path -LiteralPath $serverPath)) { throw "MariaDB executable not found: $serverPath" }
if (!(Test-Path -LiteralPath (Join-Path $dataPath 'mysql'))) {
    if (Test-Path -LiteralPath $dataPath) { throw 'Incomplete data directory exists. Inspect it before initializing; nothing was removed.' }
    & (Join-Path $MariaDbBin 'mysql_install_db.exe') "--datadir=$dataPath" "--port=$DatabasePort" '--silent'
    if ($LASTEXITCODE -ne 0) { throw 'Isolated MariaDB initialization failed.' }
}
$runningPath = Join-Path $statePath 'processes.json'
$processRecords = @()
if (Test-Path -LiteralPath $runningPath) { $processRecords = ConvertFrom-Json -InputObject (Get-Content -LiteralPath $runningPath -Raw) }
function Test-LoopbackListener($Port) {
    $client = [System.Net.Sockets.TcpClient]::new()
    try {
        $connected = $client.ConnectAsync('127.0.0.1', $Port)
        return $connected.Wait(500) -and $client.Connected
    } catch {
        return $false
    } finally {
        $client.Dispose()
    }
}
function Start-LocalService($ServiceName, $Executable, $Arguments, $Port) {
    $saved = $processRecords | Where-Object { $_.name -eq $ServiceName }
    if (Test-LoopbackListener $Port) {
        $owned = if ($saved) { Get-Process -Id $saved.pid -ErrorAction SilentlyContinue } else { $null }
        if (!$owned -or $owned.HasExited -or ![System.IO.Path]::GetFullPath($owned.Path).Equals([System.IO.Path]::GetFullPath($saved.executable), [System.StringComparison]::OrdinalIgnoreCase)) {
            throw "Port $Port is occupied by an unmanaged process."
        }
        return $saved
    }
    $process = Start-Process -FilePath $Executable -ArgumentList $Arguments -WorkingDirectory $projectRoot -WindowStyle Hidden -PassThru -RedirectStandardOutput (Join-Path $statePath "$ServiceName.stdout.log") -RedirectStandardError (Join-Path $statePath "$ServiceName.stderr.log")
    $record = [pscustomobject]@{name=$ServiceName; pid=$process.Id; executable=$Executable; started=$process.StartTime.ToUniversalTime().ToString('o')}
    $script:processRecords = @($processRecords | Where-Object { $_.name -ne $ServiceName }) + $record
    ConvertTo-Json -InputObject @($script:processRecords) | Set-Content -LiteralPath $runningPath -Encoding UTF8
    for ($attempt = 0; $attempt -lt 40; $attempt++) {
        Start-Sleep -Milliseconds 250
        if ($process.HasExited) { throw "$ServiceName stopped; inspect storage/local/$ServiceName.stderr.log" }
        if (Test-LoopbackListener $Port) { return $record }
    }
    throw "$ServiceName did not begin listening on $Port."
}
$mysqlArgs = @('--no-defaults', "--basedir=`"$((Split-Path $MariaDbBin -Parent) -replace '\\','/')`"", "--datadir=`"$($dataPath -replace '\\','/')`"", '--port=3318', '--bind-address=127.0.0.1', '--skip-name-resolve', '--max-allowed-packet=32M')
$mysqlArgs = $mysqlArgs | ForEach-Object { if ($_ -eq '--port=3318') { "--port=$DatabasePort" } else { $_ } }
$null = Start-LocalService 'database' $serverPath $mysqlArgs $DatabasePort
& $Php (Join-Path $PSScriptRoot 'initialize.php')
if ($LASTEXITCODE -ne 0) { throw 'Local database bootstrap failed. Existing data retained.' }
& $Php (Join-Path $PSScriptRoot 'migrate-core.php')
if ($LASTEXITCODE -ne 0) { throw 'Core migrations failed. Existing data retained.' }
$phpPath = (Get-Command $Php).Source
$null = Start-LocalService 'api' $phpPath @('-S', "127.0.0.1:$ApiPort", '-t', 'api', 'api/router.php') $ApiPort
$nodePath = (Get-Command node).Source
$env:VITE_API_PROXY_TARGET = "http://127.0.0.1:$ApiPort"
$null = Start-LocalService 'frontend' $nodePath @('node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', $FrontendPort, '--strictPort') $FrontendPort
Write-Output "Frontend: http://127.0.0.1:$FrontendPort | API: http://127.0.0.1:$FrontendPort/api (backend 127.0.0.1:$ApiPort) | Database: 127.0.0.1:$DatabasePort"
Write-Output 'Synthetic login details: storage/local/test-accounts.json. Stop with scripts/local/stop.ps1.'
