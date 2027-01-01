<?php
declare(strict_types=1);
require_once __DIR__.'/AcademicWorkspaceAccess.php';
require_once __DIR__.'/AssessmentQuestions.php';

/** One class at a time. Filters only narrow the actor's current teaching allocation. */
final class SchoolAcademicReports
{
    public function __construct(private SchoolOperations $o,private SchoolWorkReports $report) {}

    public function make(array $params): array
    {
        $o=$this->o;
        $a=$o->actor;
        $r=$this->report;
        $access=new AcademicWorkspaceAccess($o->db);
        $classes=array_values(array_filter($access->classes($a),fn($c)=>$c['can_manage']));
        if (SchoolRolePolicy::mode($a,'report.class.view')==='assigned'
            || (($params['format']??'screen')!=='screen' && SchoolRolePolicy::mode($a,'report.class.download')==='assigned')) {
            $assigned=$o->rows("SELECT DISTINCT c.class_code FROM classes c JOIN teachers t ON t.school_id=c.school_id
                WHERE c.school_id=? AND t.user_id=? AND t.status='active' AND (c.class_teacher_id=t.id OR
                EXISTS(SELECT 1 FROM teacher_classes tc WHERE tc.teacher_id=t.id AND tc.class_id=c.id))",[$o->school,$o->user]);
            $codes=array_column($assigned,'class_code');
            $classes=array_values(array_filter($classes,fn($c)=>in_array($c['class_code'],$codes,true)));
        }
        $classCode=SchoolOperations::text($params,'class_code',13,false);
        $subjectCode=SchoolOperations::text($params,'subject_code',13,false);
        $studentCode=SchoolOperations::text($params,'student_code',13,false);
        $paper=SchoolOperations::text($params,'paper',48,false);
        $keys=($params['keys']??'')==='1';
        $filters=['classes'=>array_map(fn($c)=>['class_code'=>$c['class_code'],'name'=>$c['name']],$classes),'modules'=>[],'learners'=>[],'papers'=>[],'can_keys'=>false];
        if (!$classCode) {
            if ($subjectCode||$studentCode||$paper||$keys||($params['format']??'screen')!=='screen') throw new DomainException('Select a class.',422);
            return $filters;
        }
        $group=$access->group($a,$classCode);
        $class=$group['id'];
        $subject=$access->subject($a,$class,$subjectCode);
        if (!$access->canManage($a,$group,$subject)) SchoolOperations::deny();
        $className=array_column($classes,'name','class_code')[$classCode]??null;
        if ($className===null) SchoolOperations::deny();
        $r->card('Class',$className);
        $modules=$access->modules($a,$class);
        $filters['modules']=array_map(fn($m)=>['subject_code'=>$m['subject_code'],'name'=>$m['name']],$modules);
        if ($subject) $r->card('Subject',array_column($modules,'name','id')[$subject]);
        $filters['learners']=$o->rows("SELECT student_code,CONCAT(first_name,' ',last_name) name FROM students
            WHERE school_id=? AND class_id=? AND status='active' AND student_code IS NOT NULL ORDER BY last_name,first_name,id",[$o->school,$class]);
        if ($studentCode) {
            $name=array_column($filters['learners'],'name','student_code')[$studentCode]??null;
            if ($name===null) SchoolOperations::deny();
            $r->card('Learner',$name);
        }
        $term=$this->number($params,'term',1,4);
        $year=$this->number($params,'year',1900,(int)date('Y')+1);
        $start=SchoolOrganisation::date($params['from']??null);
        $end=SchoolOrganisation::date($params['to']??null);
        if (($start&&!$end)||($end&&!$start)||($start&&$start>$end)) throw new DomainException('Use both dates in order.',422);
        if ($term && !$year) throw new DomainException('Select a year with the term.',422);
        if ($year) {
            $r->card('Academic year',$year);
            $period=$term?($o->rows('SELECT starts,ends FROM academic_periods WHERE school_id=? AND academic_year=? AND term=?',
                [$o->school,$year,$term])[0]??null):['starts'=>$year.'-01-01','ends'=>$year.'-12-31'];
            if ($term) $r->card('Term',$term);
            if ($period) {
                $start=max($start??$period['starts'],$period['starts']);
                $end=min($end??$period['ends'],$period['ends']);
                if ($start>$end) throw new DomainException('The dates fall outside this academic period.',422);
            } else {
                $r->card('Term dates','Set school term dates to include quizzes and attendance');
                $start=$end=null;
            }
        }
        if ($start) $r->card('Activity dates',$start.' to '.$end);
        $scope=" AND s.school_id=? AND s.class_id=? AND s.status='active'";
        $base=[$o->school,$class];
        if ($studentCode) { $scope.=' AND BINARY s.student_code=?'; $base[]=$studentCode; }
        $subjectSql='';
        $args=$base;
        if ($subject!==null) {
            $subjectSql=' AND x.subject_id=?';$args[]=$subject;
        } elseif ($o->role==='teacher') {
            $ids=array_map('intval',array_column($modules,'id'));
            $subjectSql=' AND (x.subject_id IS NULL OR x.subject_id IN ('.implode(',',$ids?:[0]).'))';
        }
        $periodSql='';
        $periodArgs=[];
        if ($year) { $periodSql.=' AND x.academic_year=?';$periodArgs[]=$year; }
        if ($term) { $periodSql.=' AND x.term=?';$periodArgs[]=$term; }
        $dateSql=$start?' BETWEEN ? AND ?':'';
        $dateArgs=$start?[$start,$end]:[];
        $dateOK=!$term||$start;
        $teacher=$o->role==='teacher';
        $gradesSql=$scope.$subjectSql.$periodSql;
        $gradesArgs=[...$args,...$periodArgs];
        if ($teacher) {
            [$extra,$bindings]=CampusReadScope::teacherMarks($a,'x');
            $gradesSql.=' AND '.$extra;
            array_push($gradesArgs,...$bindings);
        }
        if (isset($params['from']) && $params['from']!=='' && $start) {
            $gradesSql.=' AND COALESCE(e.date,DATE(x.created_at))'.$dateSql;
            array_push($gradesArgs,...$dateArgs);
        }
        $rows=$o->rows("SELECT CONCAT(s.first_name,' ',s.last_name) student,m.name,COALESCE(e.name,'Recorded mark') title,
            x.academic_year, x.term,x.marks_obtained,x.percentage,x.remarks,x.pending_review
            FROM grades x JOIN students s ON s.id=x.student_id AND s.school_id=x.school_id AND s.class_id=x.class_id
            JOIN subjects m ON m.school_id=x.school_id AND m.id=x.subject_id
            LEFT JOIN exams e ON e.id=x.exam_id AND e.school_id=x.school_id AND e.class_id=x.class_id AND e.subject_id=x.subject_id
            WHERE 1=1 $gradesSql ORDER BY x.academic_year,x.term,s.last_name,m.name,x.id LIMIT 1501",$gradesArgs);
        $released=[];$pending=0;
        if (count($rows)>1500) throw new DomainException('Narrow the class, subject or year.',422);
        foreach ($rows as $row) {
            if ($row['pending_review']!==null) { $pending++;continue; }
            unset($row['pending_review']);
            $released[]=$row;
        }
        $r->card('Recorded marks released',count($released));
        if ($teacher) $r->card('Recorded marks awaiting release',$pending);
        $r->table('Released marks',['Learner','Subject','Assessment','Year','Term','Mark','Percentage','Comment'],$released);
        if ($dateOK && $access->allows($a,'attendance.view')) {
            $dates=$start?' AND t.date'.$dateSql:'';
            $r->table('Attendance',['Learner','Present','Late','Absent','Excused','Half day'],$o->rows("SELECT CONCAT(s.first_name,' ',s.last_name),
                SUM(t.status='present'),SUM(t.status='late'),SUM(t.status='absent'),SUM(t.status='excused'),SUM(t.status='half_day')
                FROM attendance t JOIN students s ON s.id=t.student_id AND s.school_id=t.school_id AND (t.class_id=s.class_id OR t.class_id IS NULL)
                WHERE 1=1 $scope $dates GROUP BY s.id,s.first_name,s.last_name ORDER BY s.last_name,s.first_name LIMIT 1501",[...$base,...$dateArgs]));
        }
        $maySee=$studentCode!=='' && $o->allows('assessment.evidence');
        $filters['can_keys']=$maySee && $o->allows('assessment.keys');
        if ($keys && (!$filters['can_keys'] || !$paper)) SchoolOperations::deny();
        $found=false;
        $allowed=$scope.$subjectSql;
        if ($dateOK && $access->allows($a,'exams.view')) {
            $dates=$start?' AND DATE(FROM_UNIXTIME(t.submitted_at)+INTERVAL 2 HOUR)'.$dateSql:'';
            $from=" FROM academic_quizzes x JOIN academic_quiz_attempts t ON x.code=t.quiz_code
                JOIN students s ON s.school_id=x.school_id AND s.class_id=x.class_id AND s.id=t.student_id
                LEFT JOIN subjects m ON m.school_id=x.school_id AND m.id=x.subject_id
                LEFT JOIN school_assessment_reviews f ON f.school_id=x.school_id AND f.quiz_code=x.code AND f.student_id=s.id AND f.released_at IS NOT NULL
                WHERE x.published_at IS NOT NULL AND t.submitted_at IS NOT NULL $allowed $dates";
            $bind=[...$args,...$dateArgs];
            $tests=$o->rows("SELECT CONCAT(s.first_name,' ',s.last_name) student,m.name,x.title,x.code,t.grading,x.max_marks,t.reviewed_at,t.pending_review,t.focus_changes,x.settings,f.feedback
                $from ORDER BY t.submitted_at DESC,s.id LIMIT 1501",$bind);
            if (count($tests)>1500) throw new DomainException('Narrow the class, subject or dates.',422);
            $released=[];$pending=0;
            foreach ($tests as $t) {
                $marks=json_decode($t['grading'],true,16,JSON_THROW_ON_ERROR);
                if (!AssessmentQuestions::released($t,json_decode($t['settings'],true,16,JSON_THROW_ON_ERROR),$marks)) { $pending++;continue; }
                $total=array_sum($marks);
                $released[]=[$t['student'],$t['name'],$t['title'],$total,$t['max_marks'],$t['feedback']];
                if ($maySee) $filters['papers'][]=['code'=>'quiz-'.$t['code'],'name'=>'Quiz · '.$t['title']];
            }
            if ($teacher) $r->card('Quiz attempts awaiting review',$pending);
            $r->table('Released online assessments',['Learner','Subject','Assessment','Awarded','Maximum','Feedback'],$released);
            if ($maySee && str_starts_with($paper,'quiz-')) {
                $quiz=$o->rows("SELECT x.title,x.questions,x.settings,t.answers,t.grading,t.reviewed_at,
                    t.pending_review,t.focus_changes,f.feedback $from AND x.code=? AND t.pending_review IS NULL",
                    [...$bind,substr($paper,5)])[0]??null;
                if (!$quiz || !AssessmentQuestions::released($quiz,json_decode($quiz['settings'],true,16,JSON_THROW_ON_ERROR),
                    json_decode($quiz['grading'],true,16,JSON_THROW_ON_ERROR))) SchoolOperations::deny();
                $this->questions($quiz,$keys);
                $found=true;
            }
        }
        if ($access->allows($a,'assignments.view')) {
            $dates=isset($params['from'])&&$params['from']!==''&&$start?' AND DATE(t.submitted_at)'.$dateSql:'';
            $from=" FROM assignments x JOIN assignment_submissions t ON t.assignment_id=x.id
                JOIN students s ON s.school_id=x.school_id AND s.class_id=x.class_id AND s.id=t.student_id
                LEFT JOIN subjects m ON m.id=x.subject_id AND m.school_id=x.school_id
                WHERE x.status IN ('published','closed') AND t.pending_review IS NULL AND t.marks_obtained IS NOT NULL $allowed $periodSql $dates";
            $bind=[...$args,...$periodArgs,...($dates?$dateArgs:[])];
            $assignments=$o->rows("SELECT CONCAT(s.first_name,' ',s.last_name) student,m.name,x.title,t.marks_obtained,x.total_marks,t.feedback,t.id
                $from ORDER BY t.submitted_at DESC,t.id LIMIT 1501",$bind);
            foreach ($assignments as &$entry) {
                if ($maySee) $filters['papers'][]=['code'=>'assignment-'.$entry['id'],'name'=>'Assignment · '.$entry['title']];
                unset($entry['id']);
            }
            unset($entry);
            $r->table('Released assignments',['Learner','Subject','Assignment','Awarded','Maximum','Feedback'],$assignments);
            if ($maySee && preg_match('/^assignment-([0-9]+)$/D',$paper,$match)) {
                if ($keys) throw new DomainException('Select a quiz to request its marking guide.',422);
                $work=$o->rows("SELECT x.title,x.description,t.submission_text,t.marks_obtained,x.total_marks,t.feedback
                    $from AND t.id=?",[...$bind,$match[1]])[0]??null;
                if (!$work) SchoolOperations::deny();
                $r->table('Assignment evidence',['Assignment','Instructions','Response','Awarded','Maximum','Feedback'],[
                    [$work['title'],$work['description'],trim((string)$work['submission_text'])!==''?$work['submission_text']:'See the original submission for attachments.',$work['marks_obtained'],$work['total_marks'],$work['feedback']]]);
                $found=true;
            }
        }
        if ($paper && !$found) SchoolOperations::deny();
        $filters['evidence']=$found;
        return $filters;
    }

    private function questions(array $quiz,bool $keys): void
    {
        $questions=json_decode($quiz['questions'],true,64,JSON_THROW_ON_ERROR);
        $grade=json_decode($quiz['grading'],true,64,JSON_THROW_ON_ERROR);
        $answers=json_decode($quiz['answers'],true,64,JSON_THROW_ON_ERROR);
        $rows=[];
        $cols=['No.','Question','Response','Awarded','Maximum'];
        if ($keys) $cols[]='Restricted marking guide';
        foreach ($questions as $i=>$q) {
            $read=static function(mixed $answer) use ($q): string {
                if ($answer===null) return 'Unanswered';
                if ($q['type']==='choice') return $q['options'][$answer]??'Unanswered';
                if ($q['type']==='boolean') return $answer?'True':'False';
                if ($q['type']==='matching') {
                    $lines=[];
                    foreach ($q['left'] as $j=>$entry) $lines[]=$entry.' → '.($q['options'][$answer[$j]??-1]??'Unanswered');
                    return implode(' • ',$lines);
                }
                return (string)$answer;
            };
            $prompt=$q['prompt'].($q['type']==='choice'?" · ".implode(' / ',$q['options']):'');
            $row=[$i+1,$prompt,$read($answers[$i]??null),$grade[$i]??'Review',$q['marks']];
            if ($keys) $row[]=isset($q['key'])?$read($q['key']):trim(implode(' | ',$q['accepted']??[]).' '.($q['rubric']??''));
            $rows[]=$row;
        }
        $this->report->table('Assessment evidence · '.$quiz['title'],$cols,$rows);
        $this->report->table('Assessment evidence summary',['Awarded','Maximum','Teacher feedback'],[
            [array_sum($grade),array_sum(array_column($questions,'marks')),$quiz['feedback']]]);
    }

    private function number(array $input,string $key,int $min,int $max): ?int
    {
        if (($input[$key]??'')==='') return null;
        $number=filter_var($input[$key],FILTER_VALIDATE_INT,['options'=>['min_range'=>$min,'max_range'=>$max]]);
        if (!$number) throw new DomainException('Check the '.$key.' filter.',422);
        return $number;
    }
}
