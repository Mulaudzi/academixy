<?php
/** Append-only reconciliation custody. No grade rows changed by this migration. */
return function(PDO $db):void {
    $db->exec("CREATE TABLE grade_reconciliations (
        id CHAR(32) PRIMARY KEY, plan_sha256 CHAR(64) NOT NULL,
        school_id INT NOT NULL, exam_id INT NOT NULL, student_id INT NOT NULL,
        keeper_id INT NOT NULL, reviewer VARCHAR(120) NOT NULL, reason TEXT NOT NULL,
        source_backup_sha256 CHAR(64) NOT NULL, before_rows LONGTEXT NOT NULL,
        before_sha256 CHAR(64) NOT NULL, after_row LONGTEXT NOT NULL,
        after_sha256 CHAR(64) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_grade_reconciliation_plan(plan_sha256,school_id,exam_id,student_id)
    ) ENGINE=InnoDB");
    $db->exec("CREATE TRIGGER grade_reconciliations_no_update BEFORE UPDATE ON grade_reconciliations FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Grade reconciliation history is append only'");
    $db->exec("CREATE TRIGGER grade_reconciliations_no_delete BEFORE DELETE ON grade_reconciliations FOR EACH ROW SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Grade reconciliation history is append only'");
};
