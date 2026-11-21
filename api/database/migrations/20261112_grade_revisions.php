<?php
/** Additive technical concurrency and historical-context guards; no score normalization. */
return function(PDO $db):void {
    $invalid=$db->query('SELECT g.id FROM grades g JOIN exams e ON e.id=g.exam_id WHERE NOT(g.term<=>e.term) OR NOT(g.academic_year<=>e.academic_year) LIMIT 1')->fetchColumn();
    if($invalid)throw new RuntimeException('Historic exam term/year mismatch; revision migration refused without changing results');
    $db->exec('ALTER TABLE grades ADD COLUMN revision BIGINT UNSIGNED NOT NULL DEFAULT 1');
    $db->exec("CREATE TRIGGER grade_revision_update BEFORE UPDATE ON grades FOR EACH ROW BEGIN
        SET NEW.revision=OLD.revision+1;
    END");
    foreach(['INSERT'=>'grade_period_insert','UPDATE'=>'grade_period_update']as$event=>$name)$db->exec("CREATE TRIGGER `$name` BEFORE $event ON grades FOR EACH ROW BEGIN
        IF NEW.exam_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM exams WHERE id=NEW.exam_id AND term<=>NEW.term AND academic_year<=>NEW.academic_year)
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Grade exam period is invalid'; END IF;
    END");
    $db->exec("CREATE TRIGGER exam_result_context_update BEFORE UPDATE ON exams FOR EACH ROW BEGIN
        IF (NOT(NEW.school_id<=>OLD.school_id) OR NOT(NEW.class_id<=>OLD.class_id) OR NOT(NEW.subject_id<=>OLD.subject_id) OR NOT(NEW.total_marks<=>OLD.total_marks) OR NOT(NEW.term<=>OLD.term) OR NOT(NEW.academic_year<=>OLD.academic_year))
            AND EXISTS(SELECT 1 FROM grades WHERE exam_id=OLD.id)
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Recorded results require unchanged exam context'; END IF;
    END");
    foreach(['students'=>'student_id','classes'=>'class_id','subjects'=>'subject_id']as$table=>$key)$db->exec("CREATE TRIGGER `{$table}_result_school_update` BEFORE UPDATE ON `$table` FOR EACH ROW BEGIN
        IF NOT(NEW.school_id<=>OLD.school_id) AND EXISTS(SELECT 1 FROM grades WHERE `$key`=OLD.id)
            THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Recorded results require unchanged school ownership'; END IF;
    END");
};
