$FTPHost = "ftp.academixy.com"
$FTPUser = "sxndfomx"
$FTPPass = "REDACTED_ROTATE_REQUIRED"
$FTPPort = 21
$RemotePath = "/www.academixy/api/"
$LocalPath = "C:\Users\venda\OneDrive\Documents\GitHub\academixy\api"

$FilesToUpload = @(
    "fix_and_verify_system.php",
    "post_fix_integration_test.php",
    "diagnostic_server.php"
)

Write-Host "Connecting to FTP server..." -ForegroundColor Yellow

$FTPUri = "ftp://$FTPHost`:$FTPPort$RemotePath"
$Credential = New-Object System.Net.NetworkCredential($FTPUser, $FTPPass)
$WebClient = New-Object System.Net.WebClient
$WebClient.Credentials = $Credential

Write-Host "Connected successfully" -ForegroundColor Green
Write-Host ""
Write-Host "Uploading fix scripts..." -ForegroundColor Yellow

foreach ($File in $FilesToUpload) {
    $LocalFile = Join-Path $LocalPath $File
    $RemoteFile = "$FTPUri$File"
    
    if (Test-Path $LocalFile) {
        $WebClient.UploadFile($RemoteFile, $LocalFile)
        Write-Host "Uploaded: $File" -ForegroundColor Green
    } else {
        Write-Host "Not found: $LocalFile" -ForegroundColor Red
    }
}

Write-Host ""
Write-Host "Upload complete!" -ForegroundColor Green
Write-Host ""
Write-Host "Files uploaded to: ftp://academixy.com/www.academixy/api/" -ForegroundColor Cyan
Write-Host ""
Write-Host "NEXT STEP: SSH into your server and run:" -ForegroundColor Yellow
Write-Host "  php /www/academixy/api/fix_and_verify_system.php" -ForegroundColor White

