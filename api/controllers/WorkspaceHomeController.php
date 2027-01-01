<?php
declare(strict_types=1);

require_once __DIR__.'/../services/AcademicCalendar.php';
require_once __DIR__.'/CoreReportsController.php';
require_once __DIR__.'/WorkspaceReportsController.php';
require_once __DIR__.'/AcademicWorkspaceController.php';
require_once __DIR__.'/TransportController.php';
require_once __DIR__.'/TasksController.php';
require_once __DIR__.'/../services/SchoolWork.php';
require_once __DIR__.'/../services/SchoolMeetings.php';

final class WorkspaceHomeController
{
    private DateTimeImmutable $now;

    public function __construct(private PDO $db)
    {
        $this->now = new DateTimeImmutable('now', new DateTimeZone('Africa/Johannesburg'));
    }

    public function handle(string $role, array $params): array
    {
        header('Cache-Control: no-store');
        $actor = AuthMiddleware::authenticate();
        if ($actor['role'] !== $role) return ApiResponse::error('This home is restricted to its workspace role.',403);
        $blocks = match ($role) {
            'student' => $this->student($actor),
            'parent' => $this->parent($actor,$params['learner'] ?? null),
            'teacher' => $this->teacher($actor),
            'admin' => $this->admin($actor),
            'staff' => $this->staff($actor),
            'driver' => $this->driver($actor),
            'master' => ['schools'=>$this->block(fn() => $this->master($actor))],
            'owner' => [
                'schools'=>$this->block(fn() => $this->report($actor,'customers')),
                'health'=>$this->block(fn() => $this->report($actor,'health')),
                'messaging'=>$this->block(fn() => ProviderDisableGuard::configuration()['messaging']),
                ...(SchoolAuditAccess::allows($actor) ? ['activity'=>$this->block(fn() => $this->activity())] : []),
            ],
            'developer' => ['status'=>$this->block(fn() => $this->systemStatus())],
        };
        if (!in_array($role,['owner','developer'],true) && !empty($actor['school_id'])
            && SchoolOperations::workspaceEnabled($this->db,(int)$actor['school_id'])) {
            $blocks['agenda']=$this->block(function () use ($actor) {
                $ops=new SchoolOperations($this->db,$actor);
                return ['work'=>(new SchoolWork($ops))->due(),'meetings'=>(new SchoolMeetings($ops))->upcoming()];
            });
        }
        return ApiResponse::success(['role'=>$role,'date'=>$this->now->format('Y-m-d'),'blocks'=>$blocks]);
    }

    private function block(callable $read): array
    {
        try {
            return ['ok'=>true,'data'=>$read()];
        } catch (Throwable $error) {
            error_log('Workspace home section unavailable: '.get_class($error).' code '.$error->getCode().' line '.$error->getLine());
            return ['ok'=>false,'data'=>null];
        }
    }

    private function rows(string $sql, array $bindings): array
    {
        $query = $this->db->prepare($sql);
        $query->execute($bindings);
        return $query->fetchAll(PDO::FETCH_ASSOC);
    }

    private function shouldShow(array $actor, string $permission): bool
    {
        return RBACMiddleware::allowsPermission($actor,$permission);
    }

    private function student(array $actor): array
    {
        $home = $this->block(function () use ($actor) {
            $enrolments = $this->rows("SELECT s.id,s.class_id,c.class_code,c.name,s.grade
                FROM students s JOIN classes c ON c.id=s.class_id AND c.school_id=s.school_id AND c.status='active'
                WHERE s.school_id=? AND s.user_id=? AND s.status='active' ORDER BY s.id LIMIT 2",
                [$actor['school_id'],$actor['user_id']]);
            if (count($enrolments) > 1) throw new DomainException('Multiple active enrolments');
            $student = $enrolments[0] ?? null;
            if (!$student || !$this->shouldShow($actor,'classes.view')) return ['enrolment'=>null,'modules'=>[],'schedule'=>[],'live'=>false];

            $modules = (new AcademicWorkspaceAccess($this->db))->modules($actor,(int)$student['class_id']);
            $schedule = $this->shouldShow($actor,'timetable.view') ? $this->schedule($actor,(int)$student['class_id']) : [];
            $today = $this->now->format('Y-m-d');
            $period = $this->rows("SELECT starts,ends FROM academic_periods WHERE school_id=? AND ? BETWEEN starts AND ends",
                [$actor['school_id'],$today])[0] ?? null;
            $start = $period['starts'] ?? $this->now->format('Y-01-01');
            $end = $period['ends'] ?? $this->now->format('Y-12-31');
            $counts = $this->shouldShow($actor,'assignments.view') ? $this->rows("SELECT a.subject_id,COUNT(*) AS assigned,
                COUNT(answer.id) AS submitted FROM assignments a LEFT JOIN assignment_submissions answer
                ON answer.assignment_id=a.id AND answer.student_id=?
                WHERE a.school_id=? AND a.class_id=? AND a.status IN ('published','closed') AND a.due_date>=? AND a.due_date<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY a.subject_id",
                [$student['id'],$actor['school_id'],$student['class_id'],$start,$end]) : [];
            $materials = $this->shouldShow($actor,'rooms.view') ? $this->rows(
                "SELECT m.subject_id,COUNT(*) AS total,COUNT(v.viewer) AS opened FROM academic_materials m
                 LEFT JOIN academic_material_views v ON v.material=m.id AND v.viewer=?
                 WHERE m.school_id=? AND m.class_id=? AND m.visible_at<=UTC_TIMESTAMP()
                 AND m.visible_at>=DATE_SUB(?,INTERVAL 2 HOUR) AND m.visible_at<DATE_ADD(?,INTERVAL 22 HOUR)
                 GROUP BY m.subject_id",[$actor['user_id'],$actor['school_id'],$student['class_id'],$start,$end]) : [];
            $content = array_column($materials,null,'subject_id');
            $register = $this->shouldShow($actor,'attendance.view') ? $this->rows(
                "SELECT COUNT(*) AS total,SUM(status IN ('present','late','half_day')) AS attended FROM attendance
                 WHERE school_id=? AND student_id=? AND class_id=? AND date BETWEEN ? AND ? AND status<>'excused'",
                [$actor['school_id'],$student['id'],$student['class_id'],$start,$today])[0] : [];
            $total = (int)($register['total'] ?? 0);
            $done = (int)($register['attended'] ?? 0);
            $progress = array_column($counts,null,'subject_id');
            $details = [];
            foreach ($modules as $module) {
                $match = $progress[$module['id']] ?? null;
                $items = $content[$module['id']] ?? [];
                $assigned = (int)($match['assigned'] ?? 0) + (int)($items['total'] ?? 0);
                $completed = (int)($match['submitted'] ?? 0) + (int)($items['opened'] ?? 0);
                $total += $assigned;
                $done += $completed;
                $module['progress'] = $assigned ? (int)floor(100 * $completed / $assigned) : null;
                unset($module['id']);
                $details[] = $module;
            }
            $live = $this->shouldShow($actor,'rooms.view') && (bool)$this->rows(
                'SELECT 1 FROM live_classrooms WHERE school_id=? AND class_id=? AND ends_at>? LIMIT 1',
                [$actor['school_id'],$student['class_id'],$this->now->getTimestamp()]);
            return ['enrolment'=>['code'=>$student['class_code'],'name'=>$student['name']],
                'growth'=>['start'=>$start,'end'=>$end,'completed'=>$done,'total'=>$total,'grade'=>$student['grade']],
                'modules'=>$details,'schedule'=>$schedule,'live'=>$live];
        });

        $due = $this->block(function () use ($actor) {
            if (!$this->shouldShow($actor,'assignments.view')) return [];
            return $this->rows("SELECT DISTINCT a.title,a.due_date,su.name AS subject,c.class_code,su.subject_code
                FROM students s JOIN assignments a ON a.school_id=s.school_id AND a.class_id=s.class_id
                JOIN classes c ON c.id=a.class_id AND c.school_id=a.school_id
                JOIN subjects su ON su.id=a.subject_id AND su.school_id=a.school_id
                LEFT JOIN assignment_submissions answer ON answer.assignment_id=a.id AND answer.student_id=s.id
                WHERE s.school_id=? AND s.user_id=? AND s.status='active' AND a.status='published'
                AND a.due_date>=? AND answer.id IS NULL ORDER BY a.due_date,a.title LIMIT 6",
                [$actor['school_id'],$actor['user_id'],$this->now->format('Y-m-d')]);
        });
        return ['learning'=>$home,'due'=>$due,'messages'=>$this->block(fn() => $this->messages($actor))];
    }

    private function parent(array $actor, mixed $selection): array
    {
        $links = $this->block(function () use ($actor,$selection) {
            [$scope,$bindings] = CampusReadScope::learner($actor,'scope_student.id=s.id');
            $children = $this->rows("SELECT s.id,s.student_code,s.first_name,s.last_name,c.name AS class_name
                FROM students s LEFT JOIN classes c ON c.id=s.class_id AND c.school_id=s.school_id
                WHERE s.school_id=? AND $scope ORDER BY s.first_name,s.last_name,s.id",
                [$actor['school_id'],...$bindings]);
            $ids = array_map('intval',array_column($children,'id'));
            $selected = filter_var($selection,FILTER_VALIDATE_INT,['options'=>['min_range'=>1]]);
            if ($selection!==null && (!$selected || !in_array($selected,$ids,true))) return ['children'=>$children,'selected'=>null,'restricted'=>true];
            $current = $selected ?: ($ids[0] ?? null);
            if ($ids) {
                [$history,$params]=CampusReadScope::learner($actor,'scope_student.id=r.student_id',true);
                $bindings=[$actor['school_id'],...$params];
                $marks=$days=$boarding=[];
                if ($this->shouldShow($actor,'grades.view')) {
                    foreach ($this->rows("SELECT student_id,subject,percentage FROM (
                        SELECT r.student_id,s.name subject,r.percentage,ROW_NUMBER() OVER(
                            PARTITION BY r.student_id,r.subject_id ORDER BY r.created_at DESC,r.id DESC) AS seq
                        FROM (SELECT * FROM grades WHERE pending_review IS NULL) r JOIN subjects s ON s.id=r.subject_id AND s.school_id=r.school_id
                        WHERE r.school_id=? AND r.percentage IS NOT NULL AND $history
                    ) ranked WHERE seq=1 ORDER BY subject",$bindings) as $row) $marks[$row['student_id']][]=$row;
                }
                if ($this->shouldShow($actor,'attendance.view')) {
                    foreach ($this->rows("SELECT student_id,date,status FROM (
                        SELECT r.student_id,r.date,r.status,ROW_NUMBER() OVER(
                            PARTITION BY r.student_id ORDER BY r.date DESC,r.id DESC) AS seq
                        FROM attendance r WHERE r.school_id=? AND r.date<=CURRENT_DATE AND $history
                    ) ranked WHERE seq<=10 ORDER BY seq",$bindings) as $row) $days[$row['student_id']][]=$row;
                }
                if ($this->shouldShow($actor,'transport.view')) {
                    foreach ($this->rows("SELECT r.student_id FROM driver_boardings r
                        JOIN driver_boarding_runs t ON t.id=r.trip_id WHERE t.school_id=? AND t.active_flag=1 AND $history AND t.trip_date=?",
                        [...$bindings,$this->now->format('Y-m-d')]) as $row) $boarding[$row['student_id']]=true;
                }
                foreach ($children as &$child) {
                    $id=$child['id'];
                    $child['marks']=$marks[$id]??[];
                    $child['days']=$days[$id]??[];
                    $child['boarded']=isset($boarding[$id]);
                }
                unset($child);
            }
            $codes = array_column($children,'student_code','id');
            return ['children'=>$children,'selected'=>$current,'selected_code'=>$codes[$current] ?? null,'restricted'=>false];
        });
        $selected = $links['data']['selected'] ?? null;
        [$scope,$bindings] = CampusReadScope::learner($actor,'scope_student.id=?',true,[$selected]);
        $history = $this->block(fn() => $selected !== null && (bool)$this->rows("SELECT 1 WHERE $scope",$bindings));
        $permitted = $history['data'] === true;
        if ($links['ok']) $links['data']['history'] = $permitted;
        $number = [$actor['school_id'],$selected];
        return [
            'children'=>$links,
            'marks'=>$this->block(fn() => $permitted && $this->shouldShow($actor,'grades.view')
                ? $this->rows("SELECT g.id,g.percentage,s.name AS subject,g.created_at FROM (SELECT * FROM grades WHERE pending_review IS NULL) g
                    JOIN subjects s ON s.id=g.subject_id AND s.school_id=g.school_id
                    WHERE g.school_id=? AND g.student_id=? AND g.percentage IS NOT NULL
                    ORDER BY g.created_at DESC,g.id DESC LIMIT 24",$number) : []),
            'attendance'=>$this->block(fn() => $permitted && $this->shouldShow($actor,'attendance.view')
                ? $this->rows("SELECT date,status FROM attendance WHERE school_id=? AND student_id=?
                    AND date<=CURRENT_DATE ORDER BY date DESC,id DESC LIMIT 10",$number) : []),
            'health'=>$this->block(fn() => $permitted && $this->shouldShow($actor,'health.view')
                ? $this->recentHealth($actor,$number) : []),
        ];
    }

    private function recentHealth(array $actor,array $number): array
    {
        require_once __DIR__.'/CareController.php';
        CareController::log($this->db,$actor,(int)$number[1],'home.view');
        return $this->rows("SELECT record_type,record_date FROM health_records WHERE school_id=? AND student_id=?
            AND COALESCE(is_confidential,0)=0 ORDER BY record_date DESC,id DESC LIMIT 5",$number);
    }

    private function schedule(array $actor, ?int $classId = null): array
    {
        $condition = $classId===null ? 't.user_id=? AND t.status=\'active\'' : 'tt.class_id=?';
        return $this->rows("SELECT tt.day_of_week,tt.start_time,tt.end_time,tt.room,
            c.id AS class_id,c.name AS class_name,c.class_code,s.name AS subject,s.subject_code
            FROM timetables tt JOIN classes c ON c.id=tt.class_id AND c.school_id=tt.school_id AND c.status='active'
            JOIN teachers t ON t.id=tt.teacher_id AND t.school_id=tt.school_id
            JOIN subjects s ON s.id=tt.subject_id AND s.school_id=tt.school_id
            WHERE tt.school_id=? AND $condition AND (tt.academic_year IS NULL OR tt.academic_year=?)".AcademicCalendar::filter('tt',true).($classId!==null?AcademicCalendar::filter('tt'):'')."
            ORDER BY FIELD(tt.day_of_week,'monday','tuesday','wednesday','thursday','friday','saturday','sunday'),tt.start_time LIMIT 80",
            [$actor['school_id'],$classId ?? $actor['user_id'],$this->now->format('Y')]);
    }

    private function teacher(array $actor): array
    {
        return [
            'schedule'=>$this->block(fn() => $this->shouldShow($actor,'timetable.view') ? $this->schedule($actor) : []),
            'marking'=>$this->block(fn() => $this->shouldShow($actor,'assignments.view')
                ? $this->rows("SELECT a.title,a.id AS assignment_id,s.submitted_at FROM assignment_submissions s
                    JOIN assignments a ON a.id=s.assignment_id JOIN teachers t ON t.id=a.teacher_id AND t.school_id=a.school_id
                    JOIN students learner ON learner.id=s.student_id AND learner.school_id=a.school_id
                    WHERE a.school_id=? AND t.user_id=? AND t.status='active' AND s.marks_obtained IS NULL
                    ORDER BY s.submitted_at,s.id LIMIT 8",[$actor['school_id'],$actor['user_id']]) : []),
            'averages'=>$this->block(function () use ($actor) {
                if (!$this->shouldShow($actor,'classes.view') || !$this->shouldShow($actor,'grades.view')) return [];
                [$scope,$bindings]=CampusReadScope::teacherMarks($actor);
                return $this->rows("SELECT c.class_code,ROUND(AVG(g.percentage)) AS score FROM (SELECT * FROM grades WHERE pending_review IS NULL) g
                    JOIN classes c ON c.id=g.class_id AND c.school_id=g.school_id AND c.status='active'
                    WHERE g.school_id=? AND g.percentage IS NOT NULL AND $scope GROUP BY c.class_code",
                    [$actor['school_id'],...$bindings]);
            }),
            'courses'=>$this->block(fn() => $this->shouldShow($actor,'classes.view')
                ? (new AcademicWorkspaceAccess($this->db))->classes($actor) : []),
            'checkins'=>$this->block(function () use ($actor) {
                $alerts=[];
                [$scope,$bindings] = CampusReadScope::teacherMarks($actor);
                $settings = $this->rows('SELECT settings FROM schools WHERE id=?',[$actor['school_id']]);
                $config = json_decode($settings[0]['settings'] ?? '{}',true);
                $floor = max(0,min(100,(int)($config['checkins']['low_mark'] ?? 40)));
                $count = max(1,min(30,(int)($config['checkins']['absences'] ?? 3)));
                if ($this->shouldShow($actor,'attendance.view')) {
                    $missed=$this->rows("SELECT recent.student_id,recent.first_name,recent.last_name,COUNT(*) absences FROM (
                        SELECT a.student_id,s.first_name,s.last_name,a.status,
                          ROW_NUMBER() OVER(PARTITION BY a.student_id ORDER BY a.date DESC,a.id DESC) AS seq
                        FROM attendance a JOIN students s ON s.school_id=a.school_id AND s.id=a.student_id AND s.status='active'
                        JOIN classes c ON c.school_id=s.school_id AND c.id=s.class_id
                        WHERE a.school_id=? AND a.date<=? AND (a.class_id IS NULL OR a.class_id=c.id)
                        AND EXISTS (SELECT 1 FROM teachers t WHERE t.school_id=c.school_id AND t.user_id=? AND t.status='active'
                            AND (t.id=c.class_teacher_id OR EXISTS (SELECT 1 FROM teacher_classes tc
                                 WHERE tc.class_id=c.id AND tc.teacher_id=t.id)))
                    ) recent WHERE seq<=? GROUP BY recent.student_id,recent.first_name,recent.last_name
                    HAVING SUM(recent.status='absent')=? ORDER BY recent.last_name,recent.student_id",
                    [$actor['school_id'],$this->now->format('Y-m-d'),$actor['user_id'],$count,$count]);
                    foreach ($missed as $row) $alerts[$row['student_id']]=$row;
                }
                if (!$this->shouldShow($actor,'grades.view')) return array_values($alerts);
                $marks=$this->rows("SELECT grade.student_id,s.first_name,s.last_name,grade.percentage FROM (
                    SELECT g.student_id,g.percentage,ROW_NUMBER() OVER(PARTITION BY g.student_id ORDER BY g.created_at DESC,g.id DESC) AS position
                    FROM (SELECT * FROM grades WHERE pending_review IS NULL) g WHERE g.school_id=? AND g.percentage IS NOT NULL AND $scope
                ) grade JOIN students s ON s.id=grade.student_id AND s.school_id=? AND s.status='active'
                WHERE grade.position=1 AND grade.percentage<? ORDER BY grade.percentage,s.id",
                [$actor['school_id'],...$bindings,$actor['school_id'],$floor]);
                foreach ($marks as $row) $alerts[$row['student_id']]=$row+($alerts[$row['student_id']]??[]);
                if ($alerts && $this->shouldShow($actor,'attendance.view')) {
                    $days=$this->rows("SELECT student_id,date,status FROM (
                      SELECT a.student_id,a.date,a.status,ROW_NUMBER() OVER(PARTITION BY a.student_id ORDER BY a.date DESC,a.id DESC) AS seq
                      FROM attendance a JOIN students s ON s.school_id=a.school_id AND s.id=a.student_id AND s.status='active'
                      JOIN classes c ON c.school_id=s.school_id AND c.id=s.class_id
                      WHERE a.school_id=? AND a.date<=? AND (a.class_id IS NULL OR a.class_id=c.id)
                        AND EXISTS (SELECT 1 FROM teachers t WHERE t.school_id=c.school_id AND t.user_id=? AND t.status='active'
                          AND (t.id=c.class_teacher_id OR EXISTS (SELECT 1 FROM teacher_classes tc WHERE tc.class_id=c.id AND tc.teacher_id=t.id)))
                    ) records WHERE seq<=10 ORDER BY seq",[$actor['school_id'],$this->now->format('Y-m-d'),$actor['user_id']]);
                    foreach ($days as $day) if (isset($alerts[$day['student_id']])) $alerts[$day['student_id']]['days'][]=$day;
                }
                return array_values($alerts);
            }),
            'messages'=>$this->block(fn() => $this->messages($actor)),
        ];
    }

    private function admin(array $actor): array
    {
        return [
            'totals'=>$this->block(fn() => $this->shouldShow($actor,'reports.view')
                ? (new CoreReportsController())->schoolSummary($this->db,$actor)['counts'] : []),
            'attendance'=>$this->block(fn() => $this->shouldShow($actor,'attendance.view')
                ? $this->rows("SELECT status,COUNT(*) AS total FROM attendance
                    WHERE school_id=? AND date=? GROUP BY status ORDER BY status",[$actor['school_id'],$this->now->format('Y-m-d')]) : []),
            'campus'=>$this->block(function () use ($actor) {
                $id=$actor['school_id'];
                $day=$this->now->format('Y-m-d');
                $info=[];
                if ($this->shouldShow($actor,'attendance.view')) {
                    $info['here']=$this->rows("SELECT COUNT(DISTINCT a.student_id) AS n FROM attendance a
                        JOIN students s ON s.id=a.student_id AND s.school_id=a.school_id AND s.status='active'
                        WHERE a.school_id=? AND a.date=? AND a.status IN ('present','late')",[$id,$day])[0]['n'];
                    if ($this->shouldShow($actor,'timetable.view')) {
                        $info['scheduled']=$this->rows("SELECT COUNT(DISTINCT c.id) AS n FROM classes c
                            JOIN timetables t ON t.class_id=c.id AND t.school_id=c.school_id
                            JOIN students s ON s.class_id=c.id AND s.school_id=c.school_id
                            WHERE c.school_id=? AND c.status='active' AND s.status='active' AND t.day_of_week=?
                            AND t.start_time<=? AND (t.academic_year IS NULL OR t.academic_year=?)",
                            [$id,strtolower($this->now->format('l')),$this->now->format('H:i:s'),$this->now->format('Y')])[0]['n'];
                    }
                }
                if ($this->shouldShow($actor,'rooms.view')) {
                    $info['live']=$this->rows('SELECT COUNT(*) AS n FROM live_classrooms WHERE school_id=? AND ends_at>?',
                        [$id,$this->now->getTimestamp()])[0]['n'];
                }
                if ($this->shouldShow($actor,'transport.view')) {
                    $info['punctuality']=$this->rows("SELECT COUNT(*) AS total,
                        COALESCE(SUM(DATE_ADD(started_at,INTERVAL 2 HOUR)<DATE_ADD(TIMESTAMP(trip_date,planned_departure),INTERVAL 1 MINUTE)),0) AS timely
                        FROM driver_boarding_runs WHERE school_id=? AND trip_date=? AND planned_departure IS NOT NULL",[$id,$day])[0];
                    $info['trips']=$this->rows('SELECT COUNT(*) AS n FROM driver_boarding_runs WHERE school_id=? AND trip_date=? AND active_flag=1',[$id,$day])[0]['n'];
                }
                return $info;
            }),
            'needs'=>$this->block(function () use ($actor) {
                $school = [$actor['school_id']];
                return [
                    'registers'=>$this->shouldShow($actor,'attendance.view') && $this->shouldShow($actor,'timetable.view')
                        ? $this->rows("SELECT COUNT(DISTINCT c.id) total FROM classes c JOIN timetables t
                          ON t.class_id=c.id AND t.school_id=c.school_id JOIN students s ON s.class_id=c.id AND s.school_id=c.school_id
                          WHERE c.school_id=? AND c.status='active' AND s.status='active' AND t.day_of_week=?
                          AND t.start_time<=? AND (t.academic_year IS NULL OR t.academic_year=?)
                          AND NOT EXISTS(SELECT 1 FROM attendance a WHERE a.school_id=s.school_id AND a.student_id=s.id AND a.date=?)",
                          [...$school,strtolower($this->now->format('l')),$this->now->format('H:i:s'),$this->now->format('Y'),$this->now->format('Y-m-d')])[0]['total'] : null,
                    'unscheduled'=>$this->shouldShow($actor,'timetable.view')
                        ? $this->rows("SELECT COUNT(*) total FROM classes c WHERE school_id=? AND status='active'
                          AND NOT EXISTS (SELECT 1 FROM timetables t WHERE t.class_id=c.id AND t.school_id=c.school_id
                            AND (t.academic_year IS NULL OR t.academic_year=?))",[...$school,$this->now->format('Y')])[0]['total'] : null,
                    'replies'=>$this->rows("SELECT COUNT(r.decision) replies,COUNT(*) recipients FROM school_class_notices n
                          JOIN classes c ON c.id=n.class_id JOIN school_class_notice_recipients r ON r.notice_code=n.notice_code
                          JOIN students s ON s.id=r.student_id AND s.school_id=c.school_id
                          WHERE c.school_id=? AND n.published_at<=NOW() AND NOT EXISTS
                          (SELECT 1 FROM school_class_notice_cancellations x WHERE x.notice_code=n.notice_code)",$school)[0],
                    'applications'=>$this->shouldShow($actor,'admissions.view')
                        ? ($this->rows("SELECT COUNT(*) AS total FROM admissions WHERE school_id=? AND status IN ('pending','under_review')",$school))[0]['total'] : null,
                    'requests'=>(AuthMiddleware::actorSchoolAuthority($actor)['access_level'] ?? 'view') !== 'view'
                        ? ($this->rows("SELECT COUNT(*) AS total FROM guardian_requests WHERE school_id=? AND status='pending'",$school))[0]['total'] : null,
                ];
            }),
            ...(SchoolAuditAccess::allows($actor) ? ['activity'=>$this->block(fn() => $this->activity())] : []),
        ];
    }

    private function staff(array $actor): array
    {
        return [
            'tasks'=>$this->block(function () use ($actor) {
                if (!$this->shouldShow($actor,'tasks.view')) return [];
                $response = (new TasksController())->index(['limit'=>8]);
                return array_map(static fn(array $task): array => array_intersect_key($task,array_flip(['id','title','due_date','status'])),
                    $this->unpack($response)['tasks'] ?? []);
            }),
            'events'=>$this->block(fn() => $this->shouldShow($actor,'events.view')
                ? $this->rows("SELECT title,start_date FROM events WHERE school_id=? AND is_public=1
                    AND status='scheduled' AND start_date>=? ORDER BY start_date,id LIMIT 5",[$actor['school_id'],$this->now->format('Y-m-d')]) : []),
            'messages'=>$this->block(fn() => $this->messages($actor)),
        ];
    }

    private function driver(array $actor): array
    {
        return [
            'route'=>$this->block(fn() => $this->shouldShow($actor,'transport.view') ? (new TransportController())->today($actor) : null),
            'passengers'=>$this->block(fn() => $this->unpack((new TransportController())->passengers())),
        ];
    }

    private function messages(array $actor): array
    {
        return $this->rows("SELECT id,title,created_at,read_at IS NOT NULL AS seen FROM notifications
            WHERE school_id=? AND user_id=? ORDER BY created_at DESC,id DESC LIMIT 5",[$actor['school_id'],$actor['user_id']]);
    }

    private function master(array $actor): array
    {
        $rows = [];
        $schools = isset($actor['school_role_test'])
            ? [['id'=>(int)$actor['school_id'],'name'=>$actor['school_name'] ?? 'Test school','role'=>'master']]
            : (new WorkspaceReportsController())->schools($this->db,(int)$actor['user_id'],'school');
        foreach ($schools as $school) {
            $scope = array_replace($actor,['school_id'=>$school['id'],'role'=>$school['role']]);
            $report = (new CoreReportsController())->schoolSummary($this->db,$scope);
            $registers = array_sum(array_column($report['attendance_by_day'],'total'));
            $present = array_sum(array_column($report['attendance_by_day'],'present'));
            $issues = $this->shouldShow($scope,'admissions.view') ? $this->rows(
                "SELECT COUNT(*) AS total FROM admissions WHERE school_id=? AND status IN ('pending','under_review')",
                [$school['id']])[0]['total'] : null;
            $rows[] = [$school['name'],$registers ? round($present*100/$registers,1).'%' : null,
                $report['grade_count'] ? round($report['grade_points']/$report['grade_count'],1).'%' : null,$issues];
        }
        return ['tables'=>[['title'=>'All my schools','columns'=>['School','Attendance','Marks','Open applications'],'rows'=>$rows]]];
    }

    private function report(array $actor, string $type): array
    {
        if (isset($actor['school_role_test'])) return ['tables'=>[],'cards'=>[]];
        return $this->unpack((new WorkspaceReportsController())->report(['type'=>$type,'school'=>'all']));
    }

    private function activity(): array
    {
        return $this->unpack((new CoreReportsController())->activity(['limit'=>5]));
    }

    private function systemStatus(): array
    {
        $status=$this->unpack((new SystemHealthController())->detailed());
        $status['integrations']=ProviderDisableGuard::configuration();
        // Only grouped counts. Never expose event data, raw exception text or identities.
        $status['failures']=$this->rows("SELECT DATE(occurred_at) AS `day`,COUNT(*) AS total FROM domain_events
            WHERE state='failed' AND occurred_at>=CURRENT_DATE - INTERVAL 6 DAY
            GROUP BY DATE(occurred_at) ORDER BY DATE(occurred_at) DESC",[]);
        return $status;
    }

    private function unpack(array $response): array
    {
        if (empty($response['success']) || !is_array($response['data'])) throw new DomainException('Section unavailable');
        return $response['data'];
    }
}
