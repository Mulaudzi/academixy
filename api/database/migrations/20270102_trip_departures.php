<?php
declare(strict_types=1);
// Nullable additions preserve historical trips. Retain both columns on application rollback.
return static function(PDO $db):void {
    foreach (['transport_routes','driver_boarding_runs'] as $table) {
        $column=$db->prepare("SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? AND column_name='planned_departure'");
        $column->execute([$table]);
        if (!$column->fetchColumn()) $db->exec("ALTER TABLE $table ADD COLUMN planned_departure TIME NULL");
    }
};
