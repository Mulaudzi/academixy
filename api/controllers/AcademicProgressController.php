<?php
declare(strict_types=1);

require_once __DIR__.'/../middleware/RBACMiddleware.php';
require_once __DIR__.'/../services/ApiResponse.php';

final class AcademicProgressController
{
    private const DEFAULT_RULE = ['failing_below'=>50,'attention_below'=>65,'minimum_results'=>2];

    private static function validateRule(array $body): ?array
    {
        $rule=[];
        foreach (self::DEFAULT_RULE as $key=>$default) {
            $limit=$key==='minimum_results'?50:100;
            $value=filter_var($body[$key]??null,FILTER_VALIDATE_INT,
                ['options'=>['min_range'=>1,'max_range'=>$limit]]);
            if ($value===false) return null;
            $rule[$key]=$value;
        }
        return $rule['failing_below'] <= $rule['attention_below'] ? $rule : null;
    }

    public static function status(?float $average, int $marked, array $rule): string
    {
        return match (true) {
            $average===null || $marked<$rule['minimum_results'] => 'insufficient_evidence',
            $average<$rule['failing_below'] => 'failing',
            $average<$rule['attention_below'] => 'falling_behind',
            default => 'on_track',
        };
    }

    public function handle(int $subject, string $method, array $input): array
    {
        header('Cache-Control: no-store');
        $actor=RBACMiddleware::requirePermission($method==='PUT'?'grades.update':'grades.view');
        if (!in_array($actor['role'],['owner','admin','master','developer','teacher'],true)) {
            return ApiResponse::error('Only school leadership and assigned educators can use learner progress.',403);
        }
        if ($method==='PUT' && (($actor['school_access_level']??'view')==='view' || isset($actor['school_role_test']))) {
            return ApiResponse::error('You do not have permission to change progress rules.',403);
        }
        $school=(int)$actor['school_id'];
        $db=getDB();
        $q=$db->prepare('SELECT name FROM subjects WHERE id=? AND school_id=?');
        $q->execute([$subject,$school]);
        $name=$q->fetchColumn();
        if (!$name) return ApiResponse::error('Access denied',403);
        $teacher=$actor['role']==='teacher';
        if ($teacher) {
            $q=$db->prepare("SELECT 1 FROM teachers t JOIN teacher_subjects ts ON ts.teacher_id=t.id
                WHERE t.school_id=? AND t.user_id=? AND t.status='active' AND ts.subject_id=? LIMIT 1");
            $q->execute([$school,$actor['user_id'],$subject]);
            if (!$q->fetchColumn()) return ApiResponse::error('You are not assigned to this subject or module.',403);
        }
        $key='academic_progress:'.$subject;
        if ($method==='PUT') {
            $rule=self::validateRule($input);
            if (!$rule) return ApiResponse::error('Use valid thresholds and set the failing threshold at or below the attention threshold.',422);
            $q=$db->prepare("INSERT INTO system_settings(school_id,setting_key,setting_value,setting_type,is_public)
                VALUES(?,?,?,'json',FALSE) ON DUPLICATE KEY UPDATE setting_value=VALUES(setting_value),setting_type='json',is_public=FALSE");
            $q->execute([$school,$key,json_encode($rule,JSON_THROW_ON_ERROR)]);
            return ApiResponse::success(['rule'=>$rule]);
        }
        $year=filter_var($input['year']??date('Y'),FILTER_VALIDATE_INT,['options'=>['min_range'=>1900,'max_range'=>(int)date('Y')+1]]);
        $term=filter_var($input['term']??1,FILTER_VALIDATE_INT,['options'=>['min_range'=>1,'max_range'=>4]]);
        if ($year===false || $term===false) return ApiResponse::error('Choose a valid year and term.',422);
        $q=$db->prepare('SELECT setting_value FROM system_settings WHERE school_id=? AND setting_key=?');
        $q->execute([$school,$key]);
        $raw=json_decode((string)$q->fetchColumn(),true);
        $rule=is_array($raw)?self::validateRule($raw):null;
        $rule??=self::DEFAULT_RULE;
        $sql="SELECT s.id,s.first_name,s.last_name,COUNT(g.percentage) AS marked,AVG(g.percentage) AS average
            FROM (SELECT * FROM grades WHERE pending_review IS NULL) g JOIN students s ON s.id=g.student_id AND s.school_id=g.school_id
            WHERE g.school_id=? AND g.subject_id=? AND g.academic_year=? AND g.term=? AND g.percentage IS NOT NULL AND s.status='active'";
        $bind=[$school,$subject,$year,$term];
        if ($teacher) {
            $sql.=" AND EXISTS (SELECT 1 FROM teachers t JOIN teacher_classes tc ON tc.teacher_id=t.id
                JOIN teacher_subjects ts ON ts.teacher_id=t.id WHERE t.school_id=g.school_id AND t.user_id=? AND t.status='active'
                AND tc.class_id=g.class_id AND ts.subject_id=g.subject_id)";
            $bind[]=$actor['user_id'];
        }
        $sql.=' GROUP BY s.id,s.first_name,s.last_name ORDER BY average,s.id';
        $q=$db->prepare($sql);
        $q->execute($bind);
        $rows=[];
        foreach ($q->fetchAll(PDO::FETCH_ASSOC) as $row) {
            $marked=(int)$row['marked'];
            $average=$row['average']===null?null:(float)$row['average'];
            $rows[]=['id'=>(int)$row['id'],'name'=>$row['first_name'].' '.$row['last_name'],
                'marked'=>$marked,'average'=>$average===null?null:round($average,2),'status'=>self::status($average,$marked,$rule)];
        }
        return ApiResponse::success(['subject'=>$name,'rule'=>$rule,'learners'=>$rows]);
    }
}

