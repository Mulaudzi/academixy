<?php
require_once __DIR__.'/../middleware/RBACMiddleware.php';require_once __DIR__.'/../services/ApiResponse.php';require_once __DIR__.'/../services/ActivityLogPresentation.php';
class CoreReportsController {
    public function activity($params=[]) {
        $user=AuthMiddleware::authenticate();$db=getDB();$page=max(1,(int)($params['page']??1));$limit=max(1,min(100,(int)($params['limit']??50)));$offset=($page-1)*$limit;
        $sql="SELECT a.id,a.action,a.action_type,a.details,a.description,a.old_values,a.entity_type,a.entity_id,a.created_at,CONCAT(u.first_name,' ',u.last_name) AS user_name FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id WHERE (a.school_id=? OR (a.school_id IS NULL AND u.school_id=?))";$args=[$user['school_id'],$user['school_id']];
        if(!in_array($user['role'],['admin','master','owner','developer'],true)){$sql.=' AND a.user_id=?';$args[]=$user['user_id'];}
        $q=$db->prepare($sql." ORDER BY a.created_at DESC,a.id DESC LIMIT {$limit} OFFSET {$offset}");$q->execute($args);return ApiResponse::success(array_map('presentActivityLog',$q->fetchAll()));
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
    public function reportCard($studentId,$termId,$params=[]) {
        $user=RBACMiddleware::requirePermission('grades.view');$db=getDB();$student=CoreScope::record($db,'students','student_code',$studentId);
        if(!$student||(int)$student['school_id']!==(int)$user['school_id'])return ApiResponse::error('Student not found',404);CoreScope::studentScope($db,$user,(int)$student['id']);
        if(!in_array((int)$termId,[1,2,3,4],true))return ApiResponse::error('Invalid term',422);
        $year=(int)($params['year']??date('Y'));$q=$db->prepare('SELECT s.name AS subject,e.name AS exam,g.marks_obtained,e.total_marks,g.percentage,g.grade_letter FROM grades g JOIN subjects s ON s.id=g.subject_id LEFT JOIN exams e ON e.id=g.exam_id WHERE g.school_id=? AND g.student_id=? AND g.term=? AND g.academic_year=? ORDER BY s.name,e.name');$q->execute([$user['school_id'],$student['id'],$termId,$year]);$rows=$q->fetchAll();
        $q=$db->prepare('SELECT name FROM schools WHERE id=?');$q->execute([$user['school_id']]);$school=$q->fetchColumn();$esc=fn($v)=>htmlspecialchars((string)$v,ENT_QUOTES,'UTF-8');
        $html='<h1>'.$esc($school).'</h1><h2>Academic report: '.$esc($student['first_name'].' '.$student['last_name']).'</h2><p>Term '.(int)$termId.' · '.$year.'</p><table border="1" cellpadding="5"><tr><th>Subject</th><th>Assessment</th><th>Marks</th><th>Percentage</th><th>Grade</th></tr>';
        foreach($rows as$row)$html.='<tr><td>'.$esc($row['subject']).'</td><td>'.$esc($row['exam']).'</td><td>'.$esc($row['marks_obtained']).' / '.$esc($row['total_marks']).'</td><td>'.$esc($row['percentage']).'%</td><td>'.$esc($row['grade_letter']).'</td></tr>';
        $html.='</table>';if(!$rows)$html.='<p>No recorded marks for this term and year.</p>';
        require_once __DIR__.'/../vendor/tecnickcom/tcpdf/tcpdf.php';$pdf=new TCPDF();$pdf->SetCreator('Academixy');$pdf->SetTitle('Academic report');$pdf->setPrintHeader(false);$pdf->setPrintFooter(false);$pdf->AddPage();$pdf->SetFont('helvetica','',10);$pdf->writeHTML($html);
        while(ob_get_level()>0)ob_end_clean();$pdf->Output('academic-report.pdf','I');exit;
    }
    public function summary(){
        $user=RBACMiddleware::requirePermission('reports.view');
        $report=$this->schoolSummary(getDB(),$user);
        unset($report['grade_count'],$report['grade_points']);
        return ApiResponse::success($report);
    }

    public function schoolSummary(PDO $db,array $user): array {
        $school=$user['school_id'];$teacher=$user['role']==='teacher';
        $assignedClasses='(SELECT tc.class_id FROM teacher_classes tc JOIN teachers t ON t.id=tc.teacher_id WHERE t.user_id='
            .(int)$user['user_id'].' AND t.school_id='.(int)$school.')';
        $classScope=$teacher?' AND class_id IN '.$assignedClasses:'';
        $scalar=function($sql,$args=[])use($db){$q=$db->prepare($sql);$q->execute($args);return $q->fetchColumn();};
        $counts=[];
        foreach(['students','teachers','classes','subjects','assignments','exams','events','library_books'] as $table) {
            $condition=$table==='students'?" AND status='active'":'';
            if ($teacher && $table==='classes') $condition.=' AND id IN '.$assignedClasses;
            if ($teacher && in_array($table,['students','assignments','exams'],true)) $condition.=$classScope;
            $counts[$table]=(int)$scalar("SELECT COUNT(*) FROM `{$table}` WHERE school_id=?".$condition,[$school]);
        }
        $q=$db->prepare("SELECT grade,COUNT(*) AS students FROM students WHERE school_id=? AND status='active'".$classScope.' GROUP BY grade ORDER BY grade');$q->execute([$school]);$grades=$q->fetchAll();
        $attendanceScope=$teacher?' AND student_id IN (SELECT id FROM students WHERE school_id='.(int)$school.$classScope.')':'';
        $q=$db->prepare("SELECT date,SUM(status IN ('present','late')) AS present,COUNT(*) AS total FROM attendance WHERE school_id=?".$attendanceScope.' GROUP BY date ORDER BY date DESC LIMIT 30');$q->execute([$school]);$attendance=array_reverse($q->fetchAll());
        $query=$db->prepare('SELECT COUNT(percentage) AS grade_count, COALESCE(SUM(percentage),0) AS grade_points FROM grades WHERE school_id=?'.$classScope);
        $query->execute([$school]);
        $grade=$query->fetch(PDO::FETCH_ASSOC);
        $gradeCount=(int)$grade['grade_count'];
        $gradePoints=(float)$grade['grade_points'];
        return ['counts'=>$counts,'by_grade'=>$grades,'attendance_by_day'=>$attendance,
            'average_grade'=>$gradeCount ? round($gradePoints/$gradeCount,2) : null,
            'grade_count'=>$gradeCount,'grade_points'=>$gradePoints,
            'scope'=>$teacher?'Assigned classes':'Current school','generated_at'=>date('c')];
    }
}
