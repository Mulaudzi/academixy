<?php
declare(strict_types=1);
return static function(PDO $db):void {
    $db->exec("ALTER TABLE health_records ADD COLUMN IF NOT EXISTS protected_details MEDIUMTEXT NULL");
};
