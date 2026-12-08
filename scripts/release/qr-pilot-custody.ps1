param(
    [Parameter(Mandatory)][ValidateSet('Create','ReadForInstaller','SealQrHandoff')][string]$Mode,
    [Parameter(Mandatory)][string]$Bundle,
    [string]$QrBundle
)
$ErrorActionPreference = 'Stop'
if (-not $IsWindows) { throw 'This bundle requires Windows user-bound DPAPI.' }
function Protect-ToNewFile([string]$Value,[string]$Path) {
    $protected = ConvertFrom-SecureString (ConvertTo-SecureString $Value -AsPlainText -Force)
    $stream = [System.IO.File]::Open($Path,'CreateNew','Write','None')
    try {
        $encoded = [System.Text.Encoding]::UTF8.GetBytes($protected)
        $stream.Write($encoded,0,$encoded.Length)
        $stream.Flush($true)
    } finally { $stream.Dispose() }
}
if ($Mode -eq 'Create') {
    if (Test-Path -LiteralPath $Bundle) { throw 'Existing bundle retained.' }
    $bytesA = [byte[]]::new(32)
    $bytesB = [byte[]]::new(32)
    [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytesA)
    [System.Security.Cryptography.RandomNumberGenerator]::Fill($bytesB)
    $value = @{
        client = 'academixy-qr-pilot-v1'
        to_qr = [Convert]::ToHexString($bytesA).ToLowerInvariant()
        to_academixy = [Convert]::ToHexString($bytesB).ToLowerInvariant()
    } | ConvertTo-Json -Compress
    try {
        Protect-ToNewFile $value $Bundle
    } finally {
        [Array]::Clear($bytesA,0,$bytesA.Length)
        [Array]::Clear($bytesB,0,$bytesB.Length)
    }
    Write-Output 'ACCOUNT_BOUND_BUNDLE_CREATED'
} else {
    $secure = ConvertTo-SecureString ([System.IO.File]::ReadAllText($Bundle))
    $ptr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
        $plain = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($ptr)
        if ($Mode -eq 'SealQrHandoff') {
            if ([string]::IsNullOrWhiteSpace($QrBundle)) { throw 'QR handoff path required.' }
            $own = $plain | ConvertFrom-Json
            $digest = [Convert]::ToHexString([System.Security.Cryptography.SHA256]::HashData(
                [System.Text.Encoding]::UTF8.GetBytes($own.to_qr))).ToLowerInvariant()
            $handoff = @{schema_version=1; client_id=$own.client; academixy_to_qr_token_sha256=$digest;
                         qr_to_academixy_proof_token=$own.to_academixy} | ConvertTo-Json -Compress
            Protect-ToNewFile $handoff $QrBundle
            Write-Output 'RECIPIENT_MINIMAL_QR_HANDOFF_CREATED'
        } else {
            # For a child process with captured stdout only. Never run this mode in a terminal.
            [Console]::Out.Write($plain)
        }
    }
    finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($ptr) }
}
