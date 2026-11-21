<?php
/** Non-destructive constraint: refuse conflicting/invalid data, never choose a score. */
return function(PDO $db):void {
    if($db->query('SELECT 1 FROM grades WHERE exam_id IS NOT NULL GROUP BY school_id,exam_id,student_id HAVING COUNT(*)>1 LIMIT 1')->fetchColumn())throw new RuntimeException('Duplicate grades require reviewed reconciliation before constraint installation');
    $invalid=$db->query('SELECT g.id FROM grades g LEFT JOIN exams e ON e.id=g.exam_id LEFT JOIN students s ON s.id=g.student_id LEFT JOIN subjects u ON u.id=g.subject_id LEFT JOIN classes c ON c.id=g.class_id WHERE g.exam_id IS NOT NULL AND (e.id IS NULL OR s.id IS NULL OR u.id IS NULL OR c.id IS NULL OR e.school_id<>g.school_id OR s.school_id<>g.school_id OR u.school_id<>g.school_id OR c.school_id<>g.school_id OR e.subject_id<>g.subject_id OR e.class_id<>g.class_id OR g.marks_obtained IS NULL OR g.marks_obtained<0 OR g.marks_obtained>e.total_marks) LIMIT 1')->fetchColumn();
    if($invalid)throw new RuntimeException('Invalid exam grade context; constraint migration refused');
    $db->exec('CREATE UNIQUE INDEX uq_grades_school_exam_student ON grades(school_id,exam_id,student_id)');
    foreach(['INSERT'=>'grade_scope_insert','UPDATE'=>'grade_scope_update']as$event=>$name){
        $db->exec("CREATE TRIGGER `$name` BEFORE $event ON grades FOR EACH ROW BEGIN
            IF NOT EXISTS(SELECT 1 FROM students WHERE id=NEW.student_id AND school_id=NEW.school_id)
                OR NOT EXISTS(SELECT 1 FROM subjects WHERE id=NEW.subject_id AND school_id=NEW.school_id)
                OR NOT EXISTS(SELECT 1 FROM classes WHERE id=NEW.class_id AND school_id=NEW.school_id)
                THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Grade tenant context is invalid'; END IF;
            IF NEW.exam_id IS NOT NULL AND NOT EXISTS(SELECT 1 FROM exams WHERE id=NEW.exam_id AND school_id=NEW.school_id AND subject_id=NEW.subject_id AND class_id=NEW.class_id AND NEW.marks_obtained IS NOT NULL AND NEW.marks_obtained>=0 AND NEW.marks_obtained<=total_marks)
                THEN SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT='Grade exam context is invalid'; END IF;
        END");
    }

};
