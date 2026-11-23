param()
$ftpHost = "ftp.academixy.com"
$ftpUser = "sxndfomx"
$ftpPass = "REDACTED_ROTATE_REQUIRED"

Write-Host "FTP Deployment Started" -ForegroundColor Green

# Upload RoomController.php
$uri1 = "ftp://$ftpHost/public_html/api/controllers/RoomController.php"
$file1 = "c:\Users\venda\OneDrive\Documents\GitHub\academixy\api\controllers\RoomController.php"

$ftpReq = [System.Net.FtpWebRequest]::Create($uri1)
$ftpReq.Credentials = New-Object System.Net.NetworkCredential($ftpUser, $ftpPass)
$ftpReq.Method = [System.Net.WebRequestMethods+Ftp]::UploadFile
$ftpReq.UseBinary = $true

try {
    $fileBytes = [System.IO.File]::ReadAllBytes($file1)
    $ftpReq.ContentLength = $fileBytes.Length
    $stream = $ftpReq.GetRequestStream()
    $stream.Write($fileBytes, 0, $fileBytes.Length)
    $stream.Close()
    $response = $ftpReq.GetResponse()
    $response.Close()
    Write-Host "Uploaded RoomController.php" -ForegroundColor Green
} catch {
    Write-Host "Error uploading RoomController: $_" -ForegroundColor Red
}

# Upload api.php routes
$uri2 = "ftp://$ftpHost/public_html/api/routes/api.php"
$file2 = "c:\Users\venda\OneDrive\Documents\GitHub\academixy\api\routes\api.php"

$ftpReq2 = [System.Net.FtpWebRequest]::Create($uri2)
$ftpReq2.Credentials = New-Object System.Net.NetworkCredential($ftpUser, $ftpPass)
$ftpReq2.Method = [System.Net.WebRequestMethods+Ftp]::UploadFile
$ftpReq2.UseBinary = $true

try {
    $fileBytes2 = [System.IO.File]::ReadAllBytes($file2)
    $ftpReq2.ContentLength = $fileBytes2.Length
    $stream2 = $ftpReq2.GetRequestStream()
    $stream2.Write($fileBytes2, 0, $fileBytes2.Length)
    $stream2.Close()
    $response2 = $ftpReq2.GetResponse()
    $response2.Close()
    Write-Host "Uploaded api.php routes" -ForegroundColor Green
} catch {
    Write-Host "Error uploading api.php: $_" -ForegroundColor Red
}

Write-Host "Deployment complete" -ForegroundColor Green
