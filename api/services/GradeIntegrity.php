<?php
/** Read-only, consistent-snapshot preflight. No winner selection, DDL or data repair. */
class GradeIntegrity {
    public static function inspect(PDO $db):array {
        if($db->inTransaction())throw new RuntimeException('Independent read-only snapshot required');
        $db->exec('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
        $db->exec('SET TRANSACTION READ ONLY');$db->beginTransaction();
        try {
            $groups=$db->query('SELECT school_id,exam_id,student_id,COUNT(*) row_count FROM grades WHERE exam_id IS NOT NULL GROUP BY school_id,exam_id,student_id HAVING COUNT(*)>1 ORDER BY school_id,exam_id,student_id')->fetchAll(PDO::FETCH_ASSOC);
            foreach($groups as&$group){
                $q=$db->prepare('SELECT * FROM grades WHERE school_id=? AND exam_id=? AND student_id=? ORDER BY id');$q->execute([$group['school_id'],$group['exam_id'],$group['student_id']]);$rows=$q->fetchAll(PDO::FETCH_ASSOC);
                $group['rows']=array_map(fn($row)=>['id'=>(int)$row['id'],'marks_obtained'=>$row['marks_obtained'],'percentage'=>$row['percentage'],'grade_letter'=>$row['grade_letter'],'snapshot_sha256'=>hash('sha256',json_encode($row,JSON_THROW_ON_ERROR))],$rows);
                $group['group_sha256']=hash('sha256',json_encode($rows,JSON_THROW_ON_ERROR));
                $content=[];foreach($rows as$row){foreach(['id','grade_code','created_at','updated_at','graded_by']as$key)unset($row[$key]);$content[]=json_encode($row,JSON_THROW_ON_ERROR);}
                $group['classification']=count(array_unique($content))===1?'same_content_requires_review':'conflicting_content_requires_review';
            }unset($group);
            $invalid=$db->query('SELECT g.id FROM grades g LEFT JOIN exams e ON e.id=g.exam_id LEFT JOIN students s ON s.id=g.student_id LEFT JOIN subjects u ON u.id=g.subject_id LEFT JOIN classes c ON c.id=g.class_id WHERE g.exam_id IS NOT NULL AND (e.id IS NULL OR s.id IS NULL OR u.id IS NULL OR c.id IS NULL OR g.school_id<>e.school_id OR g.school_id<>s.school_id OR g.school_id<>u.school_id OR g.school_id<>c.school_id OR g.subject_id<>e.subject_id OR g.class_id<>e.class_id OR g.marks_obtained IS NULL OR g.marks_obtained<0 OR g.marks_obtained>e.total_marks) ORDER BY g.id')->fetchAll(PDO::FETCH_COLUMN);
            $rows=(int)$db->query('SELECT COUNT(*) FROM grades')->fetchColumn();
            $idx=$db->query("SELECT COLUMN_NAME,NON_UNIQUE FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='grades' AND INDEX_NAME='uq_grades_school_exam_student' ORDER BY SEQ_IN_INDEX")->fetchAll(PDO::FETCH_ASSOC);
            $enforced=count($idx)===3&&array_column($idx,'COLUMN_NAME')===['school_id','exam_id','student_id']&&!array_filter($idx,fn($r)=>(int)$r['NON_UNIQUE']!==0);
            $result=['read_only'=>true,'rows'=>$rows,'duplicate_groups'=>$groups,'invalid_exam_grade_ids'=>array_map('intval',$invalid),'unique_index_enforced'=>$enforced,'unique_index_preflight'=>$enforced?($invalid?'ENFORCED_WITH_INVALID_CONTEXT':'ENFORCED'):(!$groups&&!$invalid?'CANDIDATE_ONLY_REQUIRES_EXCLUSIVE_MAINTENANCE_AND_CANONICAL_SUCCESSOR':'BLOCKED_PRESERVE_EXISTING_ROWS'),'candidate_index'=>'CREATE UNIQUE INDEX uq_grades_school_exam_student ON grades(school_id,exam_id,student_id)','changes_applied'=>false,'canonical_manifest_changed'=>false];
            $db->commit();return $result;
        }finally{if($db->inTransaction())$db->rollBack();}
    }
}
