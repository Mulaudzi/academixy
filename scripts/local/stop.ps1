$ErrorActionPreference = 'Stop'
$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$receipt = Join-Path $projectRoot 'storage\local\processes.json'
if (!(Test-Path -LiteralPath $receipt)) { Write-Output 'No local processes recorded.'; return }
$records = ConvertFrom-Json -InputObject (Get-Content -LiteralPath $receipt -Raw)
foreach ($record in ($records | Sort-Object @{Expression={if ($_.name -eq 'database') { 1 } else { 0 }}})) {
    $process = Get-Process -Id $record.pid -ErrorAction SilentlyContinue
    if (!$process) { continue }
    $started = [DateTimeOffset]::Parse($record.started).UtcDateTime
    if ([Math]::Abs(($process.StartTime.ToUniversalTime() - $started).TotalSeconds) -gt 2) { throw "Process identity changed for $($record.name); refusing to stop it." }
    if ($record.name -eq 'database') {
        & php (Join-Path $PSScriptRoot 'shutdown.php')
        if ($LASTEXITCODE -ne 0) { throw 'Graceful database shutdown failed; database was not force-stopped.' }
    } else { Stop-Process -Id $record.pid }
    Write-Output "Stopped local $($record.name)."
}
