<?php
declare(strict_types=1);
return static function(PDO $db):void {
    if (!$db->query("SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='classes' AND column_name='campus_art'")->fetchColumn())
        $db->exec("ALTER TABLE classes ADD COLUMN campus_art VARCHAR(16) NULL");
};
