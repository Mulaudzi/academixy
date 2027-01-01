<?php
declare(strict_types=1);
require_once __DIR__.'/SchoolOperations.php';
require_once __DIR__.'/AcademicWorkspaceAccess.php';
require_once __DIR__.'/AcademicAssessmentImport.php';

/** Teachers choose a de-identified excerpt. No automated release and no school record in the provider request. */
final class SchoolMarkingAssistant
{
    public function __construct(private SchoolOperations $o) {}

    private function maximum(array $data): float
    {
        $o=$this->o;
        if (!$o->ownSession || $o->role!=='teacher') SchoolOperations::deny();
        $o->requireWrite();
        $o->need('assessment.mark');
        $access=new AcademicWorkspaceAccess($o->db);
        $a=$o->actor;
        $kind=$data['kind']??'';
        $id=$data['record']??null;
        if ($kind==='quiz') {
            $access->requirePermission($a,'exams.view');
            $access->requirePermission($a,'grades.view');
            $access->requirePermission($a,'grades.update');
            $code=$data['student_code']??null;
            $number=$data['item']??null;
            if (!is_string($id)||!is_string($code)||!is_int($number)) SchoolOperations::deny();
            $row=$o->rows("SELECT q.class_id,q.subject_id,c.class_code,q.settings,q.questions
                FROM academic_quizzes q JOIN academic_quiz_attempts t ON t.quiz_code=q.code
                JOIN classes c ON c.id=q.class_id AND c.school_id=q.school_id AND c.status='active'
                JOIN students s ON s.id=t.student_id AND s.school_id=q.school_id AND s.class_id=c.id AND s.status='active'
                WHERE q.school_id=? AND q.code=? AND BINARY s.student_code=? AND q.published_at IS NOT NULL
                AND t.submitted_at IS NOT NULL AND t.reviewed_at IS NULL",[$o->school,$id,$code])[0]??null;
            if (!$row || empty(json_decode($row['settings'],true,8,JSON_THROW_ON_ERROR)['ai'])) SchoolOperations::deny();
            $question=json_decode($row['questions'],true,64,JSON_THROW_ON_ERROR)[$number]??null;
            if (!$question || !in_array($question['type'],['short','long'],true)) SchoolOperations::deny();
            $maximum=$question['marks'];
        } elseif ($kind==='assignment' && is_int($id)) {
            $access->requirePermission($a,'assignments.view');
            $access->requirePermission($a,'assignments.grade');
            [$scope,$args]=CampusReadScope::assignment($a);
            $row=$o->rows("SELECT a.class_id,a.subject_id,c.class_code,a.total_marks
                FROM assignments a JOIN assignment_submissions sub ON a.id=sub.assignment_id
                JOIN classes c ON c.id=a.class_id AND c.school_id=a.school_id AND c.status='active'
                JOIN students s ON s.id=sub.student_id AND s.school_id=a.school_id AND s.class_id=c.id AND s.status='active'
                WHERE a.school_id=? AND sub.id=? AND a.status<>'draft' $scope",[$o->school,$id,...$args])[0]??null;
            $maximum=$row['total_marks']??0;
        } elseif ($kind==='exam' && is_int($id)) {
            $access->requirePermission($a,'exams.view');
            $access->requirePermission($a,'exams.create');
            $access->requirePermission($a,'grades.create');
            $row=$o->rows("SELECT e.class_id,e.subject_id,c.class_code,e.total_marks
                FROM exams e JOIN classes c ON c.id=e.class_id AND c.school_id=e.school_id AND c.status='active'
                JOIN teacher_subjects ts ON ts.subject_id=e.subject_id JOIN teachers t ON t.id=ts.teacher_id
                    AND t.school_id=e.school_id AND t.user_id=? AND t.status='active'
                WHERE e.school_id=? AND e.id=? AND (c.class_teacher_id=t.id OR EXISTS (
                    SELECT 1 FROM teacher_classes tc WHERE tc.class_id=c.id AND tc.teacher_id=t.id
                        AND (tc.subject_id IS NULL OR tc.subject_id=e.subject_id)))",[$o->user,$o->school,$id])[0]??null;
            $maximum=$row['total_marks']??0;
        } else SchoolOperations::deny();
        if (!$row || !$row['class_code'] || (float)$maximum<=0 ||
            !$access->canManage($a,$access->group($a,$row['class_code']),$row['subject_id']===null?null:(int)$row['subject_id'])) SchoolOperations::deny();
        return (float)$maximum;
    }

    public static function anonymous(string $text): string
    {
        if (preg_match('~@|https?://|www\.|\b(?:\d[ ().+-]*){7,}|\b(?:ID number|password|student number|learner number|phone number)\b~iu',$text))
            throw new DomainException('Remove contact details, identifiers and links from the example.',422);
        return $text;
    }

    public function suggest(array $data): array
    {
        $maximum=$this->maximum($data);
        if (($data['reviewed']??false)!==true) throw new DomainException('Review the anonymous example first.',422);
        $example=['index'=>0,'question'=>self::anonymous(SchoolOperations::text($data,'question',1500)),
            'answer'=>self::anonymous(SchoolOperations::text($data,'answer',3000)),
            'rubric'=>self::anonymous(SchoolOperations::text($data,'rubric',1500)),'maximum'=>$maximum];
        $answer=AcademicAssessmentImport::suggest($this->o->actor,[$example]);
        // The provider call can take time. Recheck scope and mark ceiling before returning a suggestion.
        $fresh=new self(new SchoolOperations($this->o->db,$this->o->actor));
        if ($fresh->maximum($data)!==$maximum) throw new DomainException('The marking total changed. Review the work again.',409);
        $this->o->event('assessment.suggestion',(string)$data['record'],['kind'=>$data['kind']]);
        return ['maximum'=>$maximum,'provisional'=>true,'requires_review'=>true,
            'marks'=>$answer[0]['marks']??null,'feedback'=>$answer[0]['feedback']??'Review this response against your rubric.'];
    }
}
