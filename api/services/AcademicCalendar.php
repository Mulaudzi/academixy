<?php
declare(strict_types=1);

final class AcademicCalendar
{
    public static function filter(string $alias,bool $today=false): string
    {
        // Legacy years stay accessible until the school publishes its dates.
        $date="DATE(UTC_TIMESTAMP()+INTERVAL 2 HOUR)";
        $match="p.school_id=$alias.school_id AND p.academic_year=COALESCE($alias.academic_year,YEAR($date))";
        $when=$today?"$date BETWEEN p.starts AND p.ends":"$date>=p.opens";
        return " AND (NOT EXISTS(SELECT 1 FROM academic_periods p WHERE $match)
            OR EXISTS(SELECT 1 FROM academic_periods p WHERE $match AND p.term=$alias.term AND $when))";
    }

    public static function handle(PDO $db,string $method,array $input): array
    {
        $save=$method==='PUT';
        $actor=RBACMiddleware::requirePermission($save?'settings.update':'settings.view');
        if (!in_array($actor['role'],['admin','owner'],true) || ($save && ($actor['school_access_level']??'view')==='view'))
            return ApiResponse::error('School administrator access required.',403);
        $school=(int)$actor['school_id'];
        $year=filter_var($input['year']??null,FILTER_VALIDATE_INT);
        if ($year<2000 || $year>2100) return ApiResponse::error('Choose a year from 2000 to 2100.',422);
        if ($save) $db->beginTransaction();
        try {
            $q=$db->prepare('SELECT school_type FROM schools WHERE id=?'.($save?' FOR UPDATE':''));
            $q->execute([$school]);
            $semester=in_array($q->fetchColumn(),['university','college'],true);
            $defaults=$semester?[['01-01','06-30'],['07-01','11-30']]:
                ($year===2027?[['01-13','03-19'],['04-06','06-25'],['07-20','09-22'],['10-05','12-08']]:
                [['01-01','04-01'],['04-02','06-30'],['07-01','09-30'],['10-01','11-30']]);
            if ($save) {
                $periods=$input['periods']??null;
                if (!is_array($periods) || !array_is_list($periods) || count($periods)!==count($defaults))
                    throw new DomainException('Check the number of periods for this school.');
                $last='';
                foreach ($periods as $row) {
                    foreach (['starts','ends','opens'] as $field) {
                        $value=$row[$field]??null;
                        if (!is_string($value) || !preg_match('/^\d{4}-\d{2}-\d{2}$/D',$value)
                            || !checkdate((int)substr($value,5,2),(int)substr($value,8,2),(int)$value)
                            || ($field!=='opens' && (int)$value!==$year))
                            throw new DomainException('Enter valid dates for the selected year.');
                    }
                    if ($row['starts']<=$last || $row['ends']<$row['starts'] || $row['opens']>$row['ends'])
                        throw new DomainException('Periods must be in order without overlapping. Open the timetable by the end of its period.');
                    $last=$row['ends'];
                }
                $db->prepare('DELETE FROM academic_periods WHERE school_id=? AND academic_year=?')->execute([$school,$year]);
                $insert=$db->prepare('INSERT INTO academic_periods (school_id,academic_year,term,starts,ends,opens) VALUES(?,?,?,?,?,?)');
                foreach ($periods as $i=>$row) $insert->execute([$school,$year,$i+1,$row['starts'],$row['ends'],$row['opens']]);
                $db->commit();
            }
            $q=$db->prepare('SELECT starts,ends,opens FROM academic_periods WHERE school_id=? AND academic_year=? ORDER BY term');
            $q->execute([$school,$year]);
            $rows=$q->fetchAll(PDO::FETCH_ASSOC);
            return ApiResponse::success(['label'=>$semester?'Semester':'Term','saved'=>(bool)$rows,
                'periods'=>$rows?:array_map(fn($pair)=>['starts'=>$year.'-'.$pair[0],'ends'=>$year.'-'.$pair[1],'opens'=>$year.'-'.$pair[0]],$defaults)]);
        } catch (Throwable $e) {
            if ($db->inTransaction()) $db->rollBack();
            if ($e instanceof DomainException) return ApiResponse::error($e->getMessage(),422);
            throw $e;
        }
    }
}
