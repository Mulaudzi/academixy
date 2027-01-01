<?php
declare(strict_types=1);
require_once __DIR__.'/SchoolFamilyLinks.php';
require_once __DIR__.'/SchoolMeetings.php';
require_once __DIR__.'/AcademicWorkspaceAccess.php';
require_once __DIR__.'/AcademicCalendar.php';
require_once __DIR__.'/AssessmentQuestions.php';

final class SchoolFamily
{
    public function __construct(private SchoolOperations $o) {}

    private function children(array $a): array
    {
        [$where,$args]=CampusReadScope::learner($a,'scope_student.id=s.id');
        [$history,$private]=CampusReadScope::learner($a,'scope_student.id=s.id',true);
        return $this->o->rows("SELECT s.id,s.student_code,CONCAT(s.first_name,' ',s.last_name) name,
            c.id class_id,c.name class_name,c.class_code,($history) shared,
            (sc.school_type IN ('college','university')) tertiary
            FROM students s JOIN schools sc ON s.school_id=sc.id
            LEFT JOIN classes c ON c.id=s.class_id AND c.school_id=s.school_id AND c.status='active'
            WHERE s.school_id=? AND s.student_code IS NOT NULL AND $where ORDER BY s.first_name,s.last_name,s.id",
            [...$private,$this->o->school,...$args]);
    }

    private function selected(array $children,string $code): array
    {
        foreach ($children as $child) if ($child['student_code']===$code) return $child;
        SchoolOperations::deny('Choose a learner currently linked to your family.');
    }

    public function report(array $input): array
    {
        [, $actor]=(new SchoolFamilyLinks($this->o))->view();
        if (!$actor) SchoolOperations::deny();
        $child=$this->selected($this->children($actor),SchoolOperations::text($input,'child',13));
        if (!$child['shared']) SchoolOperations::deny();
        $term=$year=null;
        if (!$child['tertiary']) {
            $term=filter_var($input['term']??null,FILTER_VALIDATE_INT);
            $year=filter_var($input['year']??null,FILTER_VALIDATE_INT);
            if ($term<1 || $term>4 || $year<1900 || $year>(int)date('Y')+1) throw new DomainException('Choose an academic year and term.',422);
        }
        require_once __DIR__.'/../middleware/CoreScope.php';
        require_once __DIR__.'/../controllers/CoreReportsController.php';
        return (new CoreReportsController())->familyReport($actor,$child['student_code'],$term,$year);
    }

    public function books(string $code,array $input): array
    {
        [, $actor]=(new SchoolFamilyLinks($this->o))->view();
        if (!$actor || !RBACMiddleware::allowsPermission($actor,'classes.view',[])) SchoolOperations::deny();
        $child=$this->selected($this->children($actor),$code);
        if (!$child['class_id'] || !$child['shared']) SchoolOperations::deny();
        $access=new AcademicWorkspaceAccess($this->o->db);
        $subject=$access->subject($actor,(int)$child['class_id'],$input['subject_code']??null);
        if (!$subject) SchoolOperations::deny();
        require_once __DIR__.'/ModuleMaterials.php';
        return (new ModuleMaterials($this->o->db,[$this->o->school,(int)$child['class_id'],$subject],$actor,false))->handle('GET',$input,0);
    }

    public function planner(array $input): array
    {
        $o=$this->o;
        [$link,$a]=(new SchoolFamilyLinks($o))->view();
        $data=['link'=>$link,'children'=>[],'selection'=>null];
        if (!$a) return $data;
        $children=$this->children($a);
        $data['children']=array_map(static fn($s)=>['code'=>$s['student_code'],'name'=>$s['name'],'group'=>$s['class_name']],$children);
        $code=SchoolOperations::text($input,'child',13,false);
        if (!$children && !$code) return $data;
        $child=$this->selected($children,$code!==''?$code:$children[0]['student_code']);
        $data['selection']=$child['student_code'];
        $data['tertiary']=(bool)$child['tertiary'];
        $data['shared']=(bool)$child['shared'];
        if (!$data['shared']) return $data;
        $allowed=static fn(string $key)=>RBACMiddleware::allowsPermission($a,$key,[]);
        $today=SchoolOperations::today();
        $args=[$o->school,$child['id']];
        $class=[$o->school,$child['class_id']];
        if ($allowed('grades.view')) {
            $data['marks']=$o->rows("SELECT m.name subject,g.academic_year,g.term,g.percentage,g.remarks,e.name assessment
                FROM grades g JOIN subjects m ON m.id=g.subject_id AND m.school_id=g.school_id
                LEFT JOIN exams e ON e.id=g.exam_id AND e.school_id=g.school_id AND e.subject_id=g.subject_id AND e.class_id=g.class_id
                WHERE g.school_id=? AND g.student_id=? AND g.pending_review IS NULL AND g.percentage IS NOT NULL
                ORDER BY g.academic_year DESC,g.term DESC,g.created_at DESC,g.id DESC LIMIT 40",$args);
            $data['results']=[];
            if ($allowed('assignments.view')) {
                $data['results']=$o->rows("SELECT x.title, t.marks_obtained score,x.total_marks maximum,t.feedback
                    FROM assignments x JOIN assignment_submissions t ON t.assignment_id=x.id
                    WHERE x.school_id=? AND t.student_id=? AND x.status IN ('published','closed')
                    AND t.pending_review IS NULL AND t.marks_obtained IS NOT NULL ORDER BY t.submitted_at DESC,t.id DESC LIMIT 20",$args);
            }
            if ($allowed('exams.view')) {
                $attempts=$o->rows("SELECT x.title,x.settings,x.max_marks,t.grading,t.pending_review,t.reviewed_at,t.focus_changes,f.feedback
                    FROM academic_quizzes x JOIN academic_quiz_attempts t ON t.quiz_code=x.code
                    LEFT JOIN school_assessment_reviews f ON f.quiz_code=x.code AND f.student_id=t.student_id
                        AND f.school_id=x.school_id AND f.released_at IS NOT NULL
                    WHERE x.school_id=? AND t.student_id=? AND x.published_at IS NOT NULL AND t.submitted_at IS NOT NULL
                    AND t.pending_review IS NULL ORDER BY t.submitted_at DESC LIMIT 20",$args);
                foreach ($attempts as $t) {
                    $marks=json_decode($t['grading'],true,16,JSON_THROW_ON_ERROR);
                    if (!AssessmentQuestions::released($t,json_decode($t['settings'],true,16,JSON_THROW_ON_ERROR),$marks)) continue;
                    $data['results'][]=['title'=>$t['title'],'score'=>array_sum($marks),'maximum'=>$t['max_marks'],'feedback'=>$t['feedback']];
                }
            }
        }
        if ($allowed('attendance.view')) $data['days']=$o->rows('SELECT date,status FROM attendance
            WHERE school_id=? AND student_id=? AND date<=? ORDER BY date DESC,id DESC LIMIT 20',[...$args,$today]);
        $dates=[];
        if ($allowed('events.view')) $dates=$o->rows("SELECT title,start_date AS day,'School event' kind FROM events
            WHERE school_id=? AND status='scheduled' AND is_public=1 AND start_date>=? ORDER BY start_date,id LIMIT 15",[$o->school,$today]);
        if ($child['class_id']) {
            if ($allowed('classes.view')) {
                $access=new AcademicWorkspaceAccess($o->db);
                $data['subjects']=array_map(static fn($m)=>['name'=>$m['name'],'code'=>$m['subject_code']],$access->modules($a,(int)$child['class_id']));
            }
            if ($allowed('assignments.view')) array_push($dates,...$o->rows("SELECT title,due_date AS day,'Assignment' kind FROM assignments
                WHERE school_id=? AND class_id=? AND status='published' AND due_date>=? ORDER BY due_date,id LIMIT 15",[...$class,$today]));
            if ($allowed('exams.view')) array_push($dates,...$o->rows("SELECT name title,date AS day,'Assessment' kind FROM exams
                WHERE school_id=? AND class_id=? AND status IN ('scheduled','ongoing') AND date>=? ORDER BY date,id LIMIT 15",[...$class,$today]));
            if ($allowed('timetable.view')) $data['schedule']=$o->rows("SELECT t.day_of_week,t.start_time,t.end_time,t.room,m.name subject
                FROM timetables t JOIN subjects m ON m.school_id=t.school_id AND m.id=t.subject_id
                WHERE t.school_id=? AND t.class_id=? AND (t.academic_year IS NULL OR t.academic_year=?)".AcademicCalendar::filter('t',true).AcademicCalendar::filter('t')."
                ORDER BY FIELD(t.day_of_week,'monday','tuesday','wednesday','thursday','friday','saturday','sunday'),t.start_time",
                [...$class,substr($today,0,4)]);
            $meetings=new SchoolMeetings($o);
            $upcoming=$o->rows("SELECT m.meeting_key,m.creator,m.title,m.starts_at day,'Meeting' kind
                FROM school_meetings m JOIN school_family_meetings f ON f.school_id=m.school_id AND f.meeting_key=m.meeting_key
                JOIN school_attendees a ON a.school_id=m.school_id AND a.meeting_key=m.meeting_key
                WHERE m.school_id=? AND f.student_id=? AND a.user_id=? AND a.response<>'decline'
                AND m.cancelled=0 AND m.starts_at>=? ORDER BY m.starts_at LIMIT 20",
                [...$args,$o->user,(new DateTimeImmutable('now',new DateTimeZone('Africa/Johannesburg')))->format('Y-m-d H:i:s')]);
            foreach ($upcoming as $m) if ($meetings->eligible($m)) $dates[]=['title'=>$m['title'],'day'=>$m['day'],'kind'=>$m['kind']];
        }
        usort($dates,static fn($a,$b)=>strcmp($a['day'],$b['day']));
        $data['dates']=$dates;
        return $data;
    }
}
