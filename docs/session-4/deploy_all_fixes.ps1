param()
$ftpHost = "ftp.academixy.com"
$ftpUser = "sxndfomx"
$ftpPass = "REDACTED_ROTATE_REQUIRED"

Write-Host "FTP Deployment" -ForegroundColor Green

function Upload-FileViaFTP {
    param([string]$LocalPath, [string]$RemotePath)
    $uri = "ftp://$ftpHost$RemotePath"
    $ftpReq = [System.Net.FtpWebRequest]::Create($uri)
    $ftpReq.Credentials = New-Object System.Net.NetworkCredential($ftpUser, $ftpPass)
    $ftpReq.Method = [System.Net.WebRequestMethods+Ftp]::UploadFile
    $ftpReq.UseBinary = $true
    try {
        $fileBytes = [System.IO.File]::ReadAllBytes($LocalPath)
        $ftpReq.ContentLength = $fileBytes.Length
        $stream = $ftpReq.GetRequestStream()
        $stream.Write($fileBytes, 0, $fileBytes.Length)
        $stream.Close()
        $response = $ftpReq.GetResponse()
        $response.Close()
        return $true
    } catch {
        Write-Host "Error: $_" -ForegroundColor Red
        return $false
    }
}

$root = "c:\Users\venda\OneDrive\Documents\GitHub\academixy"

$files = @(
    @{Local = "$root\api\controllers\ClassController.php"; Remote = "/public_html/api/controllers/ClassController.php"},
    @{Local = "$root\api\controllers\EventController.php"; Remote = "/public_html/api/controllers/EventController.php"},
    @{Local = "$root\api\controllers\TeacherController.php"; Remote = "/public_html/api/controllers/TeacherController.php"},
    @{Local = "$root\api\controllers\RoomController.php"; Remote = "/public_html/api/controllers/RoomController.php"},
    @{Local = "$root\api\routes\api.php"; Remote = "/public_html/api/routes/api.php"},
    @{Local = "$root\api\middleware\RBACMiddleware.php"; Remote = "/public_html/api/middleware/RBACMiddleware.php"}
)

foreach ($file in $files) {
    Write-Host "Uploading $(Split-Path $file.Local -Leaf)..." -ForegroundColor Cyan
    if (Upload-FileViaFTP $file.Local $file.Remote) {
        Write-Host "OK" -ForegroundColor Green
    } else {
        Write-Host "FAILED" -ForegroundColor Red
    }
}

Write-Host "Done" -ForegroundColor Green
