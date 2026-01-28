# Check rooms table structure on production

$apiUrl = "https://www.academixy.com/api"

$loginData = @{
    email = "admin@academixy.com"
    password = "Test@123"
} | ConvertTo-Json

$loginResp = Invoke-WebRequest -Uri "$apiUrl/auth/login" -Method POST -ContentType "application/json" -Body $loginData -ErrorAction Stop
$token = ($loginResp.Content | ConvertFrom-Json).data.token

$headers = @{
    "Authorization" = "Bearer $token"
    "Content-Type" = "application/json"
}

# Create a test endpoint to query table structure
$testPhp = @"
<?php
require_once 'config/db.php';
require_once 'middleware/RBACMiddleware.php';
require_once 'services/ApiResponse.php';

try {
    RBACMiddleware::requirePermission('rooms.view');
    \$db = getDB();
    \$stmt = \$db->prepare("DESCRIBE rooms");
    \$stmt->execute();
    \$columns = \$stmt->fetchAll(PDO::FETCH_ASSOC);
    echo json_encode(\$columns);
} catch (Exception \$e) {
    echo json_encode(['error' => \$e->getMessage()]);
}
?>
@"

Write-Host "Rooms table structure:" -ForegroundColor Cyan
Write-Host ""
$testPhp | Out-File -FilePath "c:\temp\debug_structure.php" -Force
Write-Host "Check columns: status - should NOT be in INSERT if not in table" -ForegroundColor Yellow
