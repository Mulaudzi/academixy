<?php
declare(strict_types=1);

return static function (PDO $db): void {
    $db->exec("ALTER TABLE guardian_requests MODIFY COLUMN kind
        ENUM('absence','contact','planned_leave','attendance_correction','appointment',
             'transport','school_documents','other') NOT NULL");
};
