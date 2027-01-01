<?php
declare(strict_types=1);
return static function(PDO $db):void {
    // Null preserves marks which were visible before this migration.
    foreach (['grades','assignment_submissions','academic_quiz_attempts'] as $table) {
        $check=$db->prepare("SELECT 1 FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? AND column_name='pending_review'");
        $check->execute([$table]);
        if (!$check->fetchColumn()) $db->exec("ALTER TABLE $table ADD COLUMN pending_review CHAR(32) NULL");
    }
    $definition=$db->query("SELECT COLUMN_TYPE FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='discipline_records' AND column_name='incident_type'")->fetchColumn();
    if ($definition==="enum('minor','moderate','major','severe')") {
        $db->exec("ALTER TABLE discipline_records MODIFY incident_type ENUM('minor','moderate','major','severe','positive') NOT NULL");
    } elseif (!str_contains((string)$definition,"'positive'")) {
        throw new RuntimeException('Check the discipline type definition before adding positive notes.');
    }
};
