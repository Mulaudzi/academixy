<?php
declare(strict_types=1);
require_once __DIR__.'/../../services/OwnerSetupPlan.php';

return static function (PDO $db): void {
    $db->exec('ALTER TABLE school_governance_setup MODIFY completed_by INT NULL, MODIFY completed_at DATETIME NULL');
    $db->exec('ALTER TABLE school_governance_setup ADD COLUMN IF NOT EXISTS selected_areas JSON NULL AFTER school_id');
    $db->exec('ALTER TABLE school_governance_setup ADD COLUMN IF NOT EXISTS completed_areas JSON NULL AFTER selected_areas');
    $db->exec('ALTER TABLE school_governance_setup ADD COLUMN IF NOT EXISTS updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP AFTER completed_at');
    $all = json_encode(OwnerSetupPlan::AREAS,JSON_THROW_ON_ERROR);
    $empty = json_encode([],JSON_THROW_ON_ERROR);
    $update = $db->prepare('UPDATE school_governance_setup SET selected_areas=COALESCE(selected_areas,?), completed_areas=COALESCE(completed_areas,IF(completed_at IS NULL,?,?))');
    $update->execute([$all,$empty,$all]);
};
