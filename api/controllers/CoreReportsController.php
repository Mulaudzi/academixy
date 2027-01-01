<?php
require_once __DIR__.'/../middleware/RBACMiddleware.php';require_once __DIR__.'/../services/ApiResponse.php';
require_once __DIR__.'/../services/SchoolAuditAccess.php';
class CoreReportsController {
    public function activity($params=[]) {
        header('Cache-Control: no-store');
        $user=AuthMiddleware::authenticate();
        if (!SchoolAuditAccess::allows($user)) return ApiResponse::error('Only the school owner and appointed audit viewers can open this log.',403);
        $db=getDB();$page=max(1,(int)($params['page']??1));$limit=max(1,min(100,(int)($params['limit']??50)));$offset=($page-1)*$limit;
        $sql="SELECT a.id, COALESCE(NULLIF(TRIM(a.action),''), NULLIF(TRIM(a.action_type),''), 'Action not recorded') AS action,
            a.entity_type,a.entity_id,a.details,a.created_at,CONCAT(u.first_name,' ',u.last_name) AS user_name
            FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id
            WHERE a.school_id=?";$args=[$user['school_id']];
        $q=$db->prepare($sql." ORDER BY a.created_at DESC,a.id DESC LIMIT {$limit} OFFSET {$offset}");$q->execute($args);
        $rows=$q->fetchAll();
        $legacyActions=['student_create'=>'Created','student_update'=>'Updated','student_delete'=>'Deleted'];
        $legacyStudent=null;
        foreach ($rows as &$row) {
            $row['record']=$row['entity_id'];
            $verb=$legacyActions[$row['action']]??null;
            if ($verb && empty($row['entity_type'])) $row['entity_type']='student';
            if ($verb && $row['entity_type']==='student' && $row['record']===null
                && preg_match('/^'.$verb.' student: (STU[0-9]{4}[A-F0-9]{10})$/D', (string)$row['details'], $match)) {
                $legacyStudent ??= $db->prepare('SELECT 1 FROM students WHERE school_id=? AND student_id=? LIMIT 1');
                $legacyStudent->execute([$user['school_id'],$match[1]]);
                if ($legacyStudent->fetchColumn()) $row['record']=$match[1];
            }
            if ($verb) $row['action_label'] = $verb.' learner';
            else $row['action_label'] = ucfirst(str_replace(['_', '.'], ' ', $row['action']));
            $row['user_name'] = trim((string)$row['user_name']) ?: 'Account unavailable';
            $row['entity_label'] = $row['entity_type'] === 'student' ? 'Learner'
                : (empty($row['entity_type']) ? 'Type unavailable' : ucfirst(str_replace('_', ' ', $row['entity_type'])));
            $row['record_label'] = (string)($row['record'] ?? 'Record unavailable');
            unset($row['details']);
        }
        unset($row);
        return ApiResponse::success($rows);
    }
    public function verification() {
        RBACMiddleware::requireRole([ROLE_DEVELOPER]);
        if(getenv('APP_ENV')!=='local')return ApiResponse::error('Local verification evidence is unavailable on this environment',404);
        $suites=[];
        foreach(['smoke-results','core-built-browser','core-contracts','core-baseline','core-workflows','core-security','core-auth','core-advanced','core-documents','core-archive','core-registration','core-browser','core-forms','core-learning-browser','core-role-browser'] as $name){
            $path=dirname(__DIR__,2).'/storage/local/'.$name.'.json';
            if(!is_file($path)){$suites[]=['name'=>$name,'status'=>'NOT_RUN','results'=>[]];continue;}
            $data=json_decode(file_get_contents($path),true);$results=[];
            foreach($data['results']??[] as $row)$results[]=['name'=>$row['name']??$row['route']??$row['path']??'Check','status'=>is_numeric($row['status']??null)?(($row['status']===200&&($row['success']??false))?'PASS':'FAIL'):($row['status']??'UNKNOWN')];
            $suites[]=['name'=>$name,'recorded_at'=>$data['at']??$data['checked_at']??null,'results'=>$results];
        }
        return ApiResponse::success(['environment'=>'local','scope'=>'Recorded synthetic core checks; accounting and communications excluded','suites'=>$suites]);
    }
    public function reportCard($studentId,$termId,$params=[]): array
    {
        $term = filter_var($termId, FILTER_VALIDATE_INT, ['options'=>['min_range'=>1,'max_range'=>4]]);
        $year = filter_var($params['year'] ?? date('Y'), FILTER_VALIDATE_INT,
            ['options'=>['min_range'=>1900,'max_range'=>(int)date('Y')+1]]);
        if ($term===false || $year===false) return ApiResponse::error('Choose a valid term and year.',422);
        return $this->academicPdf($studentId,$term,$year);
    }

    public function transcript($studentId): array
    {
        return $this->academicPdf($studentId,null,null);
    }

    /** Called only by the family planner after it verifies the current person, guardian and learner. */
    public function familyReport(array $family,string $code,?int $term,?int $year): array
    {
        if (($family['role']??null)!=='parent' || !RBACMiddleware::allowsPermission($family,'grades.view',[]))
            return ApiResponse::error('Family reports are unavailable.',403);
        return $this->academicPdf($code,$term,$year,$family);
    }

    private function academicPdf($studentId, ?int $term, ?int $year, ?array $family=null): array
    {
        $actor=$family??RBACMiddleware::requirePermission('grades.view');
        if (SchoolRolePolicy::blocked($actor,'transcript.download')) return ApiResponse::error('Report downloads disabled.',403);
        require_once __DIR__.'/../services/SchoolOperations.php';
        if (!in_array($actor['role'],['parent','student'],true) && (!SchoolOperations::forActor($actor)?->allows('academic.export')
            || !RBACMiddleware::allowsPermission($actor,'students.view'))) return ApiResponse::error('You do not have permission to export academic records.',403);
        $db=getDB();
        $student=CoreScope::record($db,'students','student_code',$studentId);
        $schoolId=(int)$actor['school_id'];
        if (!$student || (int)$student['school_id']!==$schoolId) return ApiResponse::error('Learner not found.',404);
        CoreScope::studentScope($db,$actor,(int)$student['id'],true);
        $q=$db->prepare('SELECT name,school_type FROM schools WHERE id=?');
        $q->execute([$schoolId]);
        $school=$q->fetch(PDO::FETCH_ASSOC);
        if (!$school) return ApiResponse::error('School not found.',404);
        $tertiary=in_array($school['school_type'],['college','university'],true);
        if ($term===null && !$tertiary) return ApiResponse::error('Choose a term to generate a school report.',422);

        $sql='SELECT s.name AS subject,e.name AS exam,g.marks_obtained,e.total_marks,g.percentage,
            g.grade_letter,g.term,g.academic_year,g.remarks FROM (SELECT * FROM grades WHERE pending_review IS NULL) g
            JOIN subjects s ON s.id=g.subject_id AND s.school_id=g.school_id
            LEFT JOIN exams e ON e.id=g.exam_id AND e.school_id=g.school_id
            WHERE g.school_id=? AND g.student_id=?';
        $bind=[$schoolId,$student['id']];
        if ($term!==null) {
            $sql.=' AND g.term=? AND g.academic_year=?';
            array_push($bind,$term,$year);
        }
        if ($actor['role']==='teacher') {
            [$scope, $scopeBindings] = CampusReadScope::teacherMarks($actor);
            $sql .= " AND $scope";
            array_push($bind, ...$scopeBindings);
        }
        $q=$db->prepare($sql.' ORDER BY g.academic_year,g.term,s.name,e.name,g.id');
        $q->execute($bind);
        $rows=$q->fetchAll(PDO::FETCH_ASSOC);
        $esc=static fn($value)=>htmlspecialchars((string)$value,ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
        $title=$term===null ? 'Academic Transcript' : 'Academic Report';
        $subject=$tertiary?'Module':'Subject';
        $html='<h1>'.$title.'</h1><h2>'.$esc($student['first_name'].' '.$student['last_name']).'</h2>';
        if ($term!==null) $html.='<p>Term '.$term.' · '.$year.'</p>';
        if (!$rows) $html.='<p>No recorded marks are available for this selection.</p>';
        else {
            $html.='<table border="1" cellpadding="5"><thead><tr><th>Year / term</th><th>'.$subject.'</th><th>Assessment</th>'
                .'<th>Marks</th><th>Percentage</th><th>Grade</th><th>Teacher comment</th></tr></thead><tbody>';
            foreach ($rows as $row) {
                $period=$row['academic_year'].' / '.$row['term'];
                $marks=$row['total_marks']===null ? $row['marks_obtained'] : $row['marks_obtained'].' / '.$row['total_marks'];
                $percentage=$row['percentage']===null ? '' : $row['percentage'].'%';
                $cells=[$period,$row['subject'],$row['exam'],$marks,$percentage,$row['grade_letter'],$row['remarks']];
                $html.='<tr>'.implode('',array_map(static fn($value)=>'<td>'.$esc($value).'</td>',$cells)).'</tr>';
            }
            $html.='</tbody></table>';
        }

        if ($term!==null && RBACMiddleware::allowsPermission($actor,'attendance.view')) {
            $attendance="SELECT t.status,COUNT(*) n FROM attendance t JOIN academic_periods p ON p.school_id=t.school_id
                AND t.date BETWEEN p.starts AND p.ends WHERE t.school_id=? AND t.student_id=? AND p.term=? AND p.academic_year=?";
            $args=[$schoolId,$student['id'],$term,$year];
            if ($actor['role']==='teacher') {
                $attendance.=' AND t.class_id=?';
                $args[]=$student['class_id'];
            }
            $q=$db->prepare($attendance.' GROUP BY t.status ORDER BY t.status');
            $q->execute($args);
            $entries=$q->fetchAll(PDO::FETCH_ASSOC);
            if ($entries) {
                $html.='<h3>Attendance this term</h3><p>'.implode(' &nbsp; ',array_map(
                    static fn($entry)=>$esc(ucfirst(str_replace('_',' ',$entry['status']))).' '.(int)$entry['n'],$entries)).'</p>';
            }
        }
        require_once __DIR__.'/../services/SchoolReportPdf.php';
        $logo=SchoolReportPdf::logoForSchool($db,$schoolId);
        $pdf=new SchoolReportPdf('P',$school['name'],$logo,SchoolReportPdf::palette($db,$schoolId,$logo));
        $pdf->SetTitle($title);
        $pdf->AddPage();
        $pdf->SetFont('dejavusans','',9);
        $pdf->writeHTML($html);
        $name=$term===null?'academic-transcript.pdf':'academic-report.pdf';
        $bytes=$pdf->Output($name,'S');
        while (ob_get_level()>0) ob_end_clean();
        header('Cache-Control: no-store');
        header('Content-Type: application/pdf');
        header('X-Content-Type-Options: nosniff');
        header('Content-Disposition: attachment; filename="'.$name.'"');
        header('Content-Length: '.strlen($bytes));
        echo $bytes;
        exit;
    }
    public function summary(){
        $user=RBACMiddleware::requirePermission('reports.view');
        $report=$this->schoolSummary(getDB(),$user);
        unset($report['grade_count'],$report['grade_points']);
        return ApiResponse::success($report);
    }

    public function schoolSummary(PDO $db,array $user): array {
        $school=$user['school_id'];$teacher=$user['role']==='teacher';
        $assignedClasses="(SELECT DISTINCT c.id FROM classes c JOIN teachers t ON t.school_id=c.school_id AND t.status='active'
            LEFT JOIN teacher_classes tc ON tc.class_id=c.id AND tc.teacher_id=t.id WHERE (tc.class_id IS NOT NULL OR c.class_teacher_id=t.id)
            AND t.user_id=".(int)$user['user_id'].' AND t.school_id='.(int)$school.')';
        $classScope=$teacher?' AND class_id IN '.$assignedClasses:'';
        $scalar=function($sql,$args=[])use($db){$q=$db->prepare($sql);$q->execute($args);return $q->fetchColumn();};
        $counts=[];
        foreach(['students','teachers','classes','subjects','assignments','exams','events','library_books'] as $table) {
            if ($teacher && !in_array($table,['students','classes','assignments','exams'],true)) continue;
            $condition=$table==='students'?" AND status='active'":'';
            if ($teacher && $table==='classes') $condition.=' AND id IN '.$assignedClasses;
            if ($teacher && in_array($table,['students','assignments','exams'],true)) $condition.=$classScope;
            $counts[$table]=(int)$scalar("SELECT COUNT(*) FROM `{$table}` WHERE school_id=?".$condition,[$school]);
        }
        $q=$db->prepare("SELECT grade,COUNT(*) AS students FROM students WHERE school_id=? AND status='active'".$classScope.' GROUP BY grade ORDER BY grade');$q->execute([$school]);$grades=$q->fetchAll();
        $attendanceScope=$teacher?' AND student_id IN (SELECT id FROM students WHERE school_id='.(int)$school.$classScope.')':'';
        $q=$db->prepare("SELECT date,SUM(status IN ('present','late')) AS present,COUNT(*) AS total FROM attendance WHERE school_id=?".$attendanceScope.' GROUP BY date ORDER BY date DESC LIMIT 30');$q->execute([$school]);$attendance=array_reverse($q->fetchAll());
        require_once __DIR__.'/../services/CampusReadScope.php';
        [$markFilter,$extra]=$teacher?CampusReadScope::teacherMarks($user):['1=1',[]];
        $query=$db->prepare('SELECT COUNT(g.percentage) AS grade_count, COALESCE(SUM(g.percentage),0) AS grade_points
            FROM grades g WHERE g.pending_review IS NULL AND g.school_id=? AND '.$markFilter);
        $query->execute([$school,...$extra]);
        $grade=$query->fetch(PDO::FETCH_ASSOC);
        $gradeCount=(int)$grade['grade_count'];
        $gradePoints=(float)$grade['grade_points'];
        return ['counts'=>$counts,'by_grade'=>$grades,'attendance_by_day'=>$attendance,
            'average_grade'=>$gradeCount ? round($gradePoints/$gradeCount,2) : null,
            'grade_count'=>$gradeCount,'grade_points'=>$gradePoints,
            'scope'=>$teacher?'Assigned classes':'Current school','generated_at'=>date('c')];
    }
}
