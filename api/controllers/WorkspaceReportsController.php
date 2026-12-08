<?php
declare(strict_types=1);

require_once __DIR__.'/CoreReportsController.php';
require_once __DIR__.'/../services/WorkspaceReportExport.php';

final class WorkspaceReportsController
{
    private const BUSINESS_ROLES = ['owner', 'master', 'developer'];
    private const TITLES = [
        'school' => 'School Reports',
        'plans' => 'Active Plans',
        'customers' => 'Customer Management',
        'revenue' => 'Revenue & Plans',
        'growth' => 'Growth Metrics',
        'health' => 'Platform Health',
    ];

    public function report(array $params): array
    {
        header('Cache-Control: no-store');
        $actor = AuthMiddleware::authenticate();
        $kind = $params['type'] ?? 'school';
        $selected = $params['school'] ?? (string)($actor['school_id'] ?? '');
        $format = $params['format'] ?? '';
        if (!is_string($kind) || !isset(self::TITLES[$kind]) || !is_string($selected)
            || !preg_match('/\A(?:all|[1-9][0-9]{0,9})\z/', $selected)
            || !is_string($format) || !in_array($format, ['', 'csv', 'xlsx', 'pdf'], true)) {
            return ApiResponse::error('Choose a valid report, school and format.', 422);
        }
        if (array_key_exists('school_role_test', $actor) || isset($actor['impersonated_by']) || isset($actor['impersonation'])) {
            return ApiResponse::error('Open reports with your own school role.', 403);
        }

        $db = getDB();
        $allowed = $this->schools($db, (int)$actor['user_id'], $kind);
        $selection = $selected === 'all' ? $allowed : array_filter($allowed, fn(array $school) => (string)$school['id'] === $selected);
        if (!$selection) return ApiResponse::error('You do not have access to the selected report and school.', 403);

        $scope = $selected === 'all' ? 'All accessible schools' : reset($selection)['name'];
        $report = match ($kind) {
            'school' => $this->schoolReport($db, $selection, (int)$actor['user_id']),
            'growth' => $this->growth($db, $selection),
            'health' => $this->health($db, $selection),
            default => $this->subscriptions($db, $selection, $kind),
        };
        $report += ['title'=>self::TITLES[$kind], 'scope'=>$scope, 'generated_at'=>gmdate('c')];
        if ($format !== '') {
            try {
                WorkspaceReportExport::download($report, $kind, $format);
            } catch (RuntimeException $error) {
                return ApiResponse::error('The report could not be exported in this format.', 503);
            }
        }
        $report['schools'] = array_values(array_map(fn(array $school) => ['id'=>$school['id'], 'name'=>$school['name']], $allowed));
        return ApiResponse::success($report);
    }

    public static function allowsReportRole(string $role, string $kind): bool
    {
        return $kind === 'school'
            ? RBACMiddleware::hasPermission($role, 'reports.view')
            : isset(self::TITLES[$kind]) && in_array($role, self::BUSINESS_ROLES, true);
    }

    public function schools(PDO $db, int $userId, string $kind): array
    {
        $query = $db->prepare("SELECT s.id,s.name,s.created_at FROM schools s
            WHERE s.status='active' AND (s.id=(SELECT school_id FROM users WHERE id=?) OR s.id IN
                (SELECT school_id FROM user_school_access WHERE user_id=? AND (access_expires_at IS NULL OR access_expires_at>NOW())))
            ORDER BY s.name,s.id");
        $query->execute([$userId,$userId]);
        $schools = [];
        foreach ($query->fetchAll(PDO::FETCH_ASSOC) as $school) {
            $authority = AuthMiddleware::schoolAuthority($userId, (int)$school['id']);
            if (!$authority) continue;
            $role = $authority['role'];
            $permitted = self::allowsReportRole($role, $kind);
            if ($permitted) $schools[] = ['id'=>(int)$school['id'], 'name'=>$school['name'], 'created_at'=>$school['created_at'], 'role'=>$role];
        }
        return $schools;
    }

    private function schoolReport(PDO $db, array $schools, int $userId): array
    {
        $counts = [];
        $grades = [];
        $attendance = [];
        $totals = ['grades'=>0, 'points'=>0.0];
        foreach ($schools as $school) {
            $report = (new CoreReportsController())->schoolSummary($db, [
                'user_id'=>$userId, 'school_id'=>$school['id'], 'role'=>$school['role'],
            ]);
            foreach ($report['counts'] as $name=>$count) $counts[$name] = ($counts[$name] ?? 0) + $count;
            foreach ($report['by_grade'] as $row) {
                $grade = $row['grade'] ?: 'Unassigned';
                $grades[$grade] = ($grades[$grade] ?? 0) + (int)$row['students'];
            }
            foreach ($report['attendance_by_day'] as $row) {
                $day = $row['date'];
                $attendance[$day] ??= [0,0];
                $attendance[$day][0] += (int)$row['present'];
                $attendance[$day][1] += (int)$row['total'];
            }
            $totals['grades'] += $report['grade_count'];
            $totals['points'] += $report['grade_points'];
        }
        ksort($attendance);
        uksort($grades, 'strnatcasecmp');
        $cards = [];
        foreach ($counts as $name=>$count) $cards[] = [ucwords(str_replace('_',' ',$name)),$count];
        $cards[] = ['Average recorded grade', $totals['grades'] ? round($totals['points']/$totals['grades'],2).'%' : 'No marks recorded'];
        return [
            'cards'=>$cards,
            'note'=>'Teachers see assessment, enrolment and attendance figures for their assigned classes.',
            'tables'=>[
                ['title'=>'Active learners by grade','columns'=>['Grade','Learners'],'rows'=>array_map(null,array_keys($grades),array_values($grades))],
                ['title'=>'Attendance by date','columns'=>['Date','Present or late','Records'],
                 'rows'=>array_map(fn($day,$row)=>[$day,...$row],array_keys($attendance),array_values($attendance))],
            ],
        ];
    }

    private function subscriptions(PDO $db, array $schools, string $kind): array
    {
        $plans = $db->prepare('SELECT tier,status,trial_ends_at,subscription_starts_at FROM subscriptions WHERE school_id=?');
        $users = $db->prepare("SELECT COUNT(*) FROM users u WHERE u.status='active' AND (u.school_id=? OR EXISTS
            (SELECT 1 FROM user_school_access m JOIN roles r ON BINARY r.role_name=BINARY m.role_in_school
                WHERE m.user_id=u.id AND m.school_id=? AND m.access_level IN ('view','edit','full')
                AND (m.access_expires_at IS NULL OR m.access_expires_at>NOW())))");
        $active = $trial = 0;
        $rows = [];
        foreach ($schools as $school) {
            $plans->execute([$school['id']]);
            $plan = $plans->fetch(PDO::FETCH_ASSOC) ?: [];
            $status = strtolower((string)($plan['status'] ?? ''));
            $active += (int)($status === 'active');
            $trial += (int)($status === 'trial');
            if ($kind === 'plans' && !in_array($status,['active','trial'],true)) continue;
            $row = [$school['name'],ucfirst($plan['tier'] ?? 'No plan'),$status === '' ? 'No subscription' : ucfirst($status),
                !empty($plan['subscription_starts_at']) ? substr((string)$plan['subscription_starts_at'],0,10) : '—', $plan['trial_ends_at'] ?? '—'];
            if ($kind === 'customers') {
                $users->execute([$school['id'],$school['id']]);
                $row[] = (int)$users->fetchColumn();
            }
            $rows[] = $row;
        }
        $columns = ['School','Plan','Status','Subscription started','Trial ends'];
        if ($kind === 'customers') $columns[] = 'Active accounts';
        return ['cards'=>[['Schools',count($schools)],['Active subscriptions',$active],['Trials',$trial]],
            'note'=>$kind === 'revenue' ? 'Recognised revenue is unavailable. The subscription records provide plan and status information; they contain no verified revenue totals.' : null,
            'tables'=>[['title'=>$kind === 'customers' ? 'School customers' : 'School subscriptions','columns'=>$columns,'rows'=>$rows]]];
    }

    private function growth(PDO $db, array $schools): array
    {
        $start = gmdate('Y-m-01', strtotime('-11 months', strtotime(gmdate('Y-m-01').' UTC')));
        $learners = $db->prepare("SELECT DATE_FORMAT(created_at,'%Y-%m') AS month,COUNT(*) AS total FROM students
            WHERE school_id=? AND created_at>=? GROUP BY month");
        $months = [];
        for ($i=0; $i<12; $i++) $months[gmdate('Y-m', strtotime("+{$i} months", strtotime($start.' UTC')))] = [0,0];
        foreach ($schools as $school) {
            $registered = substr((string)$school['created_at'],0,7);
            if (isset($months[$registered])) $months[$registered][0]++;
            $learners->execute([$school['id'],$start]);
            foreach ($learners->fetchAll(PDO::FETCH_ASSOC) as $row) {
                if (isset($months[$row['month']])) $months[$row['month']][1] += (int)$row['total'];
            }
        }
        return ['cards'=>[['Schools in scope',count($schools)],['School registrations in period',array_sum(array_column($months,0))],
                ['Learner records added in period',array_sum(array_column($months,1))]],
            'note'=>'The latest 12 calendar months use creation dates for schools and learner records.',
            'tables'=>[['title'=>'Monthly growth','columns'=>['Month','School registrations','Learner records added'],
                'rows'=>array_map(fn($month,$values)=>[$month,...$values],array_keys($months),array_values($months))]]];
    }

    private function health(PDO $db, array $schools): array
    {
        $activity = $db->prepare('SELECT (SELECT COUNT(*) FROM classes WHERE school_id=? AND status=\'active\') AS classes,
            (SELECT COUNT(*) FROM teachers WHERE school_id=? AND status=\'active\') AS teachers,
            (SELECT MAX(date) FROM attendance WHERE school_id=?) AS latest_attendance');
        $rows = [];
        $ready = 0;
        foreach ($schools as $school) {
            $activity->execute(array_fill(0,3,$school['id']));
            $row = $activity->fetch(PDO::FETCH_ASSOC);
            $configured = (int)$row['classes'] > 0 && (int)$row['teachers'] > 0;
            $ready += (int)$configured;
            $rows[] = [$school['name'], (int)$row['classes'], (int)$row['teachers'], $row['latest_attendance'] ?? 'None recorded',
                $configured ? 'Classes and teachers configured' : 'Setup incomplete'];
        }
        return ['cards'=>[['Academixy API & database','Responding'],['Schools in scope',count($schools)],['Classes and teachers configured',$ready]],
            'note'=>'The service check reflects this request. School readiness is based on active classes and teachers.',
            'tables'=>[['title'=>'School readiness','columns'=>['School','Active classes','Active teachers','Last attendance date','Readiness'],'rows'=>$rows]]];
    }
}
