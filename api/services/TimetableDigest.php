<?php
declare(strict_types=1);
require_once __DIR__.'/AcademicCalendar.php';
require_once __DIR__.'/AcademicWorkspaceAccess.php';

final class TimetableDigest
{
    // Refresh on inbox sync, including changes to registration and timed releases.
    public static function sync(PDO $db,array $actor): void
    {
        if ($actor['role']!=='student' || !(new AcademicWorkspaceAccess($db))->allows($actor,'timetable.view')) return;
        $scope=[$actor['school_id'],$actor['user_id']];
        $db->beginTransaction();
        try {
            $db->prepare("INSERT INTO timetable_digests(school_id,user_id,fingerprint) VALUES (?,?,'')
                ON DUPLICATE KEY UPDATE user_id=VALUES(user_id)")->execute($scope);
            $q=$db->prepare('SELECT * FROM timetable_digests WHERE school_id=? AND user_id=? FOR UPDATE');
            $q->execute($scope);
            $old=$q->fetch(PDO::FETCH_ASSOC);
            $q=$db->prepare("SELECT DISTINCT t.class_id,t.subject_id,t.teacher_id,t.day_of_week,t.start_time,t.end_time,t.room,
                    t.academic_year,t.term,p.starts,p.ends,t.id,sub.name
                FROM students s JOIN classes c ON c.id=s.class_id AND c.school_id=s.school_id AND c.status='active'
                JOIN timetables t ON t.school_id=s.school_id AND t.class_id=c.id
                JOIN subjects sub ON sub.school_id=t.school_id AND sub.id=t.subject_id LEFT JOIN academic_periods p ON p.school_id=t.school_id AND p.term=t.term AND p.academic_year=t.academic_year
                WHERE s.school_id=? AND s.user_id=? AND s.status='active' AND
                COALESCE(p.ends,MAKEDATE(COALESCE(t.academic_year,YEAR(UTC_DATE()))+1,1)-INTERVAL 1 DAY)>=DATE(UTC_TIMESTAMP()+INTERVAL 2 HOUR)"
                .AcademicCalendar::filter('t')." ORDER BY 8,9,1,2,3,4,5,6,7");
            $q->execute($scope);
            $rows=$q->fetchAll(PDO::FETCH_ASSOC);
            $fingerprint=$rows?hash('sha256',json_encode($rows,JSON_THROW_ON_ERROR)):'';
            $week=[];
            foreach ($rows as $r) {
                $week[$r['id']]=sprintf('%s (%s, period %s) %s %s-%s %s',$r['name'],$r['academic_year'],$r['term'],
                    ucfirst($r['day_of_week']),substr($r['start_time'],0,5),substr($r['end_time'],0,5),$r['room']);
            }
            $snapshot=json_encode($week,JSON_THROW_ON_ERROR);
            if ($old['fingerprint']!==$fingerprint) {
                $id=$old['notification_id'];
                $before=json_decode($old['last_week']??'[]',true);
                $changes=[];
                foreach ($week as $key=>$now) {
                    if (!isset($before[$key])) $changes[]='New: '.$now;
                    elseif ($before[$key]!==$now) $changes[]='Was: '.$before[$key]."\nNow: ".$now;
                }
                foreach (array_diff_key($before,$week) as $was) $changes[]='Removed: '.$was;
                $msg=$changes?implode("\n",array_slice($changes,0,4)):'Your class details have changed.';
                if (count($changes)>4) $msg.="\nOpen your week for all changes.";
                $q=$db->prepare("SELECT id FROM notifications WHERE school_id=? AND user_id=? AND id=? AND type='timetable' AND read_at IS NULL FOR UPDATE");
                $q->execute([...$scope,$id]);
                if ($q->fetchColumn()) {
                    $db->prepare('UPDATE notifications SET message=?,created_at=NOW() WHERE id=?')->execute([$msg,$id]);
                } else {
                    $db->prepare("INSERT INTO notifications(school_id,user_id,type,title,message) VALUES (?,?,'timetable','Your timetable has changed',?)")
                        ->execute([...$scope,$msg]);
                    $id=$db->lastInsertId();
                }
                $db->prepare('UPDATE timetable_digests SET fingerprint=?,notification_id=?,last_week=? WHERE school_id=? AND user_id=?')
                    ->execute([$fingerprint,$id,$snapshot,...$scope]);
            }
            if ($old['last_week']===null)
                $db->prepare('UPDATE timetable_digests SET last_week=? WHERE school_id=? AND user_id=?')->execute([$snapshot,...$scope]);
            $db->commit();
        } catch (Throwable $e) {
            if ($db->inTransaction()) $db->rollBack();
            throw $e;
        }
    }
}
