<?php
declare(strict_types=1);
require_once __DIR__.'/SchoolWork.php';
require_once __DIR__.'/CampusReadScope.php';
require_once __DIR__.'/ProviderDisableGuard.php';
require_once __DIR__.'/SchoolOrganisation.php';
require_once __DIR__.'/SchoolAuditAccess.php';
require_once __DIR__.'/WorkspaceReportExport.php';

final class SchoolWorkReports
{
    private array $cards=[];
    private array $tables=[];
    private string $from;
    private string $to;
    private string $title;
    private string $note;
    private string $kind;
    private bool $export=true;

    public function __construct(private SchoolOperations $o) {}

    public function kinds(): array
    {
        $o=$this->o;
        if (!$o->ownSession) return [];
        $out=[];
        $allowed=static fn(string $permission)=>RBACMiddleware::allowsPermission($o->actor,$permission);
        if (CampusReadScope::isFamily($o->actor)) {
            if ($allowed('grades.view')) $out['results']='Academic record';
            if ($allowed('attendance.view')) $out['attendance']='Attendance';
            return array_filter($out,fn($key)=>!SchoolRolePolicy::blocked($o->actor,'report.'.$key.'.view'),ARRAY_FILTER_USE_KEY);
        }
        if (!in_array($o->role,SchoolOperations::EMPLOYEES,true)) return [];
        if ($allowed('reports.financial') && $allowed('invoices.view') && $allowed('payments.view')
            && ProviderDisableGuard::pilotFinanceAvailable($o->actor)) {
            $out['statement']='Invoice and payment statement';
        }
        if ($o->role==='driver' || RBACMiddleware::allowsPermission($o->actor,'tasks.view')) {
            $out['work']='My work';
            if ($o->allows('work.report')) $out['team']='My team';
        }
        if ($o->allows('messages.report')) $out['communication']='Communications';
        if ($o->allows('operations.report')) $out['school']='School operations';
        if (in_array($o->role,['admin','master','owner','teacher'],true)
            && RBACMiddleware::allowsPermission($o->actor,'students.view')
            && RBACMiddleware::allowsPermission($o->actor,'classes.view')
            && RBACMiddleware::allowsPermission($o->actor,'grades.view')) {
            $out['class']='Class and learner reports';
        }
        return array_filter($out,fn($key)=>!SchoolRolePolicy::blocked($o->actor,'report.'.$key.'.view'),ARRAY_FILTER_USE_KEY);
    }

    public function table(string $title,array $columns,array $rows): void
    {
        if (count($rows)>1500) throw new DomainException('More than 1,500 entries. Narrow the filters to generate a complete report.',422);
        $this->tables[]=['title'=>$title,'columns'=>$columns,'rows'=>array_map('array_values',$rows)];
    }

    public function card(string $name,mixed $value): void { $this->cards[]=[$name,$value]; }

    private function dates(array $data): void
    {
        $today=new DateTimeImmutable(SchoolOperations::today());
        $this->from=SchoolOrganisation::date($data['from']??null)??$today->modify('-30 days')->format('Y-m-d');
        $this->to=SchoolOrganisation::date($data['to']??null)??$today->modify('+30 days')->format('Y-m-d');
        if ($this->from>$this->to || (new DateTimeImmutable($this->from))->diff(new DateTimeImmutable($this->to))->days>730) {
            throw new DomainException('Choose an ordered date range of up to two years.',422);
        }
        $this->card('Period',$this->from.' to '.$this->to);
    }

    public function run(array $data): array
    {
        $o=$this->o;
        $kinds=$this->kinds();
        $this->kind=SchoolOperations::text($data,'kind',24);
        if ($this->kind==='audit') {
            if (!SchoolAuditAccess::allows($o->actor)) SchoolOperations::deny();
            $this->export=$o->allows('audit.export');
            $this->title='School audit trail';
        } elseif (isset($kinds[$this->kind])) {
            $this->title=$kinds[$this->kind];
            if ($this->kind==='class') $this->export=$o->allows('academic.export');
        } else SchoolOperations::deny();
        if (SchoolRolePolicy::blocked($o->actor,'report.'.$this->kind.'.view')) SchoolOperations::deny();
        if (SchoolRolePolicy::blocked($o->actor,'report.'.$this->kind.'.download')) $this->export=false;
        $format=$data['format']??'screen';
        if (!in_array($format,['screen','pdf','xlsx','csv'],true)) throw new DomainException('Choose PDF, Excel or CSV.',422);
        if ($format!=='screen' && !$this->export) SchoolOperations::deny();
        $extras=[];
        if (in_array($this->kind,['attendance','results'],true)) {
            $extras=$this->learnerHistory($data,$format);
        } elseif ($this->kind==='class') {
            require_once __DIR__.'/SchoolAcademicReports.php';
            $extras=(new SchoolAcademicReports($o,$this))->make($data);
            $this->note='Only released marks appear in learner reports. Attendance uses the whole class register.';
            if (!empty($extras['evidence'])) {
                $this->tables=array_values(array_filter($this->tables,fn($t)=>str_starts_with($t['title'],'Assessment evidence') || $t['title']==='Assignment evidence'));
                $this->cards=array_values(array_filter($this->cards,fn($r)=>in_array($r[0],['Class','Subject','Learner','Academic year','Term','Activity dates'],true)));
                $this->title='Assessment evidence';
                $this->note='Private staff copy. Includes the submitted work and marking status. Keep this copy inside the school.';
            }
        } else {
            $this->dates($data);
            match ($this->kind) {
                'audit'=>$this->audit(),'communication'=>$this->messages(),'school'=>$this->summary(),
                'statement'=>$this->statement(),'work'=>$this->personal(),'team'=>$this->team(),
            };
        }
        $out=['title'=>$this->title,'note'=>$this->note,'scope'=>$o->rows('SELECT name FROM schools WHERE id=?',[$o->school])[0]['name'],
            'cards'=>$this->cards,'tables'=>$this->tables,'generated_at'=>gmdate('Y-m-d H:i:s')];
        if ($format!=='screen') {
            if ($format==='pdf') {
                require_once __DIR__.'/SchoolReportPdf.php';
                $logo=SchoolReportPdf::logoForSchool($o->db,$o->school);
                $out['school_logo_path']=$logo;
                $out['school_palette']=SchoolReportPdf::palette($o->db,$o->school,$logo);
            }
            $o->event('report.exported',$this->kind,['format'=>$format]);
            WorkspaceReportExport::download($out,$this->kind,$format);
        }
        return $out+['export'=>$this->export,'from'=>$this->from??null,'to'=>$this->to??null]+$extras;
    }

    private function learnerHistory(array $input,string $format): array
    {
        $o=$this->o;
        [$scope,$args]=CampusReadScope::learner($o->actor,'scope_student.id=s.id',true);
        $learners=$o->rows("SELECT s.student_code,CONCAT(s.first_name,' ',s.last_name) name
            FROM students s WHERE s.school_id=? AND s.student_code IS NOT NULL AND $scope
            ORDER BY s.first_name,s.last_name,s.id",[$o->school,...$args]);
        $code=SchoolOperations::text($input,'student_code',13,false);
        $this->note='Only released marks and recorded attendance are available. Dates for results refer to when the mark was recorded.';
        if ($code==='' && $format==='screen') {
            $this->export=false;
            return compact('learners');
        }
        $index=array_search($code,array_column($learners,'student_code'),true);
        if ($code==='' || $index===false) SchoolOperations::deny();
        $this->card('Learner',$learners[$index]['name'].' · '.$code);
        $from=SchoolOrganisation::date($input['from']??null);
        $to=SchoolOrganisation::date($input['to']??null);
        if ($from && $to && $from>$to) throw new DomainException('Choose an end date on or after the start date.',422);
        $this->card('Period',($from??'First record').' to '.($to??'latest record'));
        $results=$this->kind==='results';
        $date=$results?'r.created_at':'r.date';
        [$history,$bindings]=CampusReadScope::learner($o->actor,'scope_student.id=r.student_id AND scope_student.student_code=?',true,[$code]);
        $where="r.school_id=? AND $history";
        $params=[$o->school,...$bindings];
        if ($from) { $where.=" AND $date>=?"; $params[]=$from; }
        if ($to) { $where.=" AND $date<DATE_ADD(?,INTERVAL 1 DAY)"; $params[]=$to; }
        if ($results) {
            $this->table('Released results',['Recorded','Year','Term','Subject','Assessment','Percentage'],
                $o->rows("SELECT DATE(r.created_at),r.academic_year,r.term,m.name,e.name AS assessment,r.percentage
                    FROM grades r JOIN subjects m ON m.school_id=r.school_id AND m.id=r.subject_id
                    LEFT JOIN exams e ON e.id=r.exam_id AND e.school_id=r.school_id AND e.class_id=r.class_id AND e.subject_id=r.subject_id
                    WHERE $where AND r.pending_review IS NULL AND r.percentage IS NOT NULL
                    ORDER BY r.created_at DESC,r.id DESC LIMIT 1501",$params));
        } else {
            $this->table('Attendance register',['Date','Status'],$o->rows("SELECT r.date,r.status FROM attendance r
                WHERE $where AND r.date<=CURRENT_DATE ORDER BY r.date DESC,r.id DESC LIMIT 1501",$params));
        }
        return compact('learners');
    }

    private function statement(): void
    {
        $o=$this->o;
        $args=[$o->school,$this->from,$this->to];
        $this->note='Invoices by issue date and completed payments by payment date. These periods can cover different invoices. Amounts in ZAR.';
        $this->table('Invoice register',['Invoice','Issued','Due','Status','Total (ZAR)'],$o->rows(
            'SELECT invoice_number,issue_date,due_date,status,total_amount FROM invoices
             WHERE school_id=? AND issue_date BETWEEN ? AND ? ORDER BY issue_date,id LIMIT 1501',$args));
        $this->table('Completed payments',['Paid','Invoice','Method','Received (ZAR)'],$o->rows(
            "SELECT DATE(p.payment_date),i.invoice_number,p.payment_method,p.amount FROM payments p
             LEFT JOIN invoices i ON i.school_id=p.school_id AND i.id=p.invoice_id
             WHERE p.school_id=? AND p.payment_date>=? AND p.payment_date<DATE_ADD(?,INTERVAL 1 DAY) AND p.status='completed'
             ORDER BY p.payment_date,p.id LIMIT 1501",$args));
    }

    private function personal(): void
    {
        $o=$this->o;
        $this->note='Work by due date. Personal reminders are listed separately. Archived relationships hide evidence and notes.';
        $items=(new SchoolWork($o))->board()['items'];
        $rows=[];$completed=0;$overdue=0;$mine=0;$personal=0;
        foreach ($items as $row) {
            if ($row['due_date']<$this->from || $row['due_date']>$this->to) continue;
            $received=(int)$row['recipient']===$o->user;
            if ($row['direction']==='personal') $personal++;
            elseif ($received) $mine++;
            if ($row['stage']==='completed') $completed++;
            if ($row['overdue']) $overdue++;
            $direction=$row['direction'];
            $who=$received?'sender':'recipient';
            $rows[]=[$row['title'],$direction,$direction==='personal'?'My reminder':($received?'Received':'Created'),trim($row[$who.'_first'].' '.$row[$who.'_last']),
                $row['due_date'],$row['stage'].($row['overdue']?' (overdue)':''),$row['frozen']?'Archived':implode(', ',array_column($row['files'],'label'))];
        }
        $this->card('Received',$mine);$this->card('Created for others',count($rows)-$mine-$personal);$this->card('Personal reminders',$personal);$this->card('Completed',$completed);$this->card('Overdue',$overdue);
        $this->table('Work by due date',['Task','Kind','Direction','With','Due','Status','Evidence'], $rows);
    }

    private function team(): void
    {
        $o=$this->o;
        $this->note='Current direct reports only. Counts cover assignments due in the period, grouped by person. Personal tasks and private notes stay separate.';
        $rows=[];
        $counts=$o->rows("SELECT w.recipient,COUNT(*) assigned,
            SUM(w.stage='completed') completed,SUM(w.stage='review') awaiting,
            SUM(t.due_date<? AND w.stage NOT IN ('declined','completed','withdrawn')) overdue
            FROM tasks t JOIN school_work_links w ON w.task_id=t.id AND w.school_id=t.school_id
            WHERE t.school_id=? AND t.created_by=? AND w.direction='assignment' AND t.due_date BETWEEN ? AND ?
            GROUP BY w.recipient",[SchoolOperations::today(),$o->school,$o->user,$this->from,$this->to]);
        $counts=array_column($counts,null,'recipient');
        $people=$o->directory(SchoolOperations::EMPLOYEES);
        $o->preload(array_column($people,'id'));
        foreach ($people as $person) {
            $id=(int)$person['id'];
            if ($o->manager($id)!==$o->user || !SchoolRolePolicy::includes($o,'work.report',$o->user,$id)) continue;
            $c=$counts[$id]??[];
            $rows[]=[trim($person['first_name'].' '.$person['last_name']),$c['assigned']??0,$c['completed']??0,$c['awaiting']??0,$c['overdue']??0];
        }
        $this->card('Direct reports',count($rows));
        $this->table('Tasks I assigned',['Person','Assigned','Completed','Awaiting review','Overdue'],$rows);
    }

    private function messages(): void
    {
        $this->note='School communication centre only. Recipient counts exclude duplicates and ineligible contacts. SMS and email delivery are off. Nothing has been charged.';
        $rows=$this->o->rows("SELECT DATE(d.created_at) created,d.channel,d.state,COUNT(*) drafts,
            SUM(CAST(JSON_UNQUOTE(JSON_EXTRACT(d.totals,'$.included')) AS UNSIGNED)) recipients,
            SUM((SELECT COUNT(*) FROM school_dispatch_targets t WHERE t.dispatch_key=d.dispatch_key AND t.school_id=d.school_id AND t.seen_at IS NOT NULL)) seen
            FROM school_dispatches d WHERE d.school_id=? AND d.created_at>=? AND d.created_at<DATE_ADD(?,INTERVAL 1 DAY)
            GROUP BY DATE(d.created_at),d.channel,d.state ORDER BY created DESC,d.channel,d.state LIMIT 1501",
            [$this->o->school,$this->from,$this->to]);
        $this->card('Messages',array_sum(array_column($rows,'drafts')));
        $this->card('External deliveries',0);$this->card('External failures','No attempts');$this->card('Credits used',0);
        $this->table('Messages by date created',['Created (UTC)','Channel','State','Messages','Eligible','Marked read'],$rows);
    }

    private function summary(): void
    {
        $o=$this->o;
        $leadership=in_array($o->role,['owner','admin','master'],true);
        $this->note='School-wide totals by task due date and meeting start date.'.($leadership
            ?' Teaching indicators use submission and attendance dates where authorised.'
            :' Learner information is excluded.');
        $values=[$o->school,$this->from,$this->to];
        $rows=$o->rows("SELECT w.stage,COUNT(*) total FROM tasks t JOIN school_work_links w ON w.task_id=t.id AND w.school_id=t.school_id
            WHERE t.school_id=? AND t.due_date BETWEEN ? AND ? GROUP BY w.stage ORDER BY w.stage",$values);
        $this->card('Completed work',array_sum(array_column(array_filter($rows,fn($r)=>$r['stage']==='completed'),'total')));
        $this->card('Scheduled meetings',$o->rows('SELECT COUNT(*) n FROM school_meetings WHERE school_id=? AND cancelled=0 AND DATE(starts_at) BETWEEN ? AND ?',$values)[0]['n']);
        if ($leadership && RBACMiddleware::allowsPermission($o->actor,'grades.view')) {
            $this->card('Unreleased quiz attempts',$o->rows('SELECT COUNT(*) n FROM academic_quiz_attempts a JOIN academic_quizzes q ON q.code=a.quiz_code
                WHERE q.school_id=? AND DATE(FROM_UNIXTIME(a.submitted_at)) BETWEEN ? AND ? AND a.reviewed_at IS NULL AND a.pending_review IS NOT NULL',$values)[0]['n']);
            $this->card('Assignments awaiting marking',$o->rows('SELECT COUNT(*) n FROM assignment_submissions x JOIN assignments a ON a.id=x.assignment_id
                WHERE a.school_id=? AND DATE(x.submitted_at) BETWEEN ? AND ? AND x.marks_obtained IS NULL',$values)[0]['n']);
        }
        $this->table('Task status',['Status','Count'],$rows);
        if ($leadership && RBACMiddleware::allowsPermission($o->actor,'attendance.view')) {
            $this->table('Attendance captured',['Date','Register entries','Present or late'],$o->rows("SELECT date,COUNT(*),SUM(status IN ('present','late'))
                FROM attendance WHERE school_id=? AND date BETWEEN ? AND ? GROUP BY date ORDER BY date DESC",$values));
        }
    }

    private function audit(): void
    {
        $this->note='Restricted audit copy. School activity and access changes only. Message bodies, contact details and private evidence are excluded.';
        $rows=$this->o->rows("SELECT h.stamp,COALESCE(NULLIF(TRIM(CONCAT(u.first_name,' ',u.last_name)),''),'Account unavailable') person,
            h.action_name,h.record_type,h.record_id FROM (
                SELECT a.created_at stamp,a.user_id uid,
                    CONVERT(COALESCE(NULLIF(TRIM(a.action),''),NULLIF(TRIM(a.action_type),''),'Action not recorded') USING utf8mb4) COLLATE utf8mb4_unicode_ci action_name,
                    CONVERT(a.entity_type USING utf8mb4) COLLATE utf8mb4_unicode_ci record_type,
                    CONVERT(a.entity_id USING utf8mb4) COLLATE utf8mb4_unicode_ci record_id
                FROM audit_logs a WHERE a.school_id=? AND a.created_at>=? AND a.created_at<DATE_ADD(?,INTERVAL 1 DAY)
                UNION ALL
                SELECT e.created_at,e.actor_id,e.event_name COLLATE utf8mb4_unicode_ci,
                    CONVERT('School operations' USING utf8mb4) COLLATE utf8mb4_unicode_ci,e.target COLLATE utf8mb4_unicode_ci
                FROM school_operations_history e WHERE e.school_id=? AND e.created_at>=? AND e.created_at<DATE_ADD(?,INTERVAL 1 DAY)
            ) h LEFT JOIN users u ON u.id=h.uid
            ORDER BY h.stamp DESC,h.action_name,h.record_id LIMIT 1501",
            [$this->o->school,$this->from,$this->to,$this->o->school,$this->from,$this->to]);
        $this->card('Recorded events',count($rows));
        $this->table('Restricted history',['When','Person','Action','Record type','Record'],$rows);
    }
}
