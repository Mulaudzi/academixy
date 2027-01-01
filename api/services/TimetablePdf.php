<?php
declare(strict_types=1);
require_once __DIR__.'/SchoolReportPdf.php';
require_once __DIR__.'/AcademicCalendar.php';

final class TimetablePdf
{
    public static function output(PDO $db,array $actor,array $group,array $modules,array $input): never
    {
        $school=(int)$actor['school_id'];
        $year=(int)($input['year']??0);
        $term=(int)($input['term']??0);
        if ($year<2000 || $year>2100 || $term<1 || $term>4) throw new DomainException('Select a valid period.',422);
        $family=CampusReadScope::isFamily($actor);
        $query=$db->prepare("SELECT s.name,c.name AS course,p.starts,p.ends
            FROM schools s JOIN classes c ON c.school_id=s.id LEFT JOIN academic_periods p
            ON p.school_id=s.id AND p.academic_year=? AND p.term=? WHERE s.id=? AND c.id=?");
        $query->execute([$year,$term,$school,$group['id']]);
        $info=$query->fetch(PDO::FETCH_ASSOC);
        $query=$db->prepare("SELECT x.* FROM timetables x JOIN teachers e ON e.id=x.teacher_id AND e.school_id=x.school_id
            WHERE x.school_id=? AND x.class_id=? AND x.academic_year=? AND x.term=?"
            .($family?AcademicCalendar::filter('x'):'').($actor['role']==='teacher'?' AND e.user_id=?':'')
            ." ORDER BY x.day_of_week,x.start_time");
        $params=[$school,$group['id'],$year,$term];
        if ($actor['role']==='teacher') $params[]=$actor['user_id'];
        $query->execute($params);
        $names=array_column($modules,'name','id');
        $slots=[];
        foreach ($query->fetchAll(PDO::FETCH_ASSOC) as $slot) {
            if (isset($names[$slot['subject_id']])) $slots[$slot['subject_id']][]=$slot;
        }
        if (!$slots) throw new DomainException('No timetable available for this period.',404);
        $logo=SchoolReportPdf::logoForSchool($db,$school);
        $pdf=new SchoolReportPdf('L',$info['name'],$logo,SchoolReportPdf::palette($db,$school,$logo));
        $pdf->SetTitle('Weekly timetable');
        $today=(new DateTimeImmutable('now',new DateTimeZone('Africa/Johannesburg')))->format('d M Y');
        $dates=$info['starts']?$info['starts'].' to '.$info['ends']:'Dates pending';
        $colours=[[211,234,255],[236,223,255],[255,232,194],[201,241,220],[255,222,231],[222,241,247],[255,247,193],[226,233,255],[246,226,205]];
        $row=0;
        $index=0;
        foreach ($names as $id=>$name) {
            foreach ($slots[$id]??[null] as $slot) {
                if ($row%9===0) {
                    $pdf->AddPage();
                    $pdf->SetFont('dejavusans','B',14);
                    $pdf->Cell(270,9,$info['course'].' · Weekly timetable',0,1,'L',false,'',1);
                    $pdf->SetFont('dejavusans','',9);
                    $pdf->Cell(270,7,"Period $term  |  $dates  |  Created $today");
                }
                $y=47+($row%9)*15.5;
                $pdf->SetFillColor(...($family?$colours[$index%9]:[244,245,247]));
                $pdf->Rect(12,$y,273,14,'F');
                if ($family) {
                    $art=match(true){
                        (bool)preg_match('/program|comput|software/i',$name)=>'code',
                        (bool)preg_match('/math|statistic/i',$name)=>'maths',
                        (bool)preg_match('/writ|literature/i',$name)=>'writing',
                        default=>['science','business','geography','sport','art'][$index%5],
                    };
                    foreach (['/academixy-art/','/public/academixy-art/'] as $dir) {
                        $file=dirname(__DIR__,2).$dir.'subject-'.$art.'.svg';
                        if (is_file($file)) {
                            $pdf->ImageSVG($file,14,$y+2,12,10);
                            break;
                        }
                    }
                }
                $pdf->SetXY(29,$y);
                $pdf->SetFont('dejavusans','B',10);
                $pdf->Cell(119,14,$name,0,0,'L',false,'',1);
                $pdf->SetFont('dejavusans','',10);
                $pdf->Cell(75,14,$slot?ucfirst($slot['day_of_week']).'   '.substr($slot['start_time'],0,5).' – '.substr($slot['end_time'],0,5):'Time pending');
                $pdf->Cell(58,14,$slot['room']??'',0,0,'L',false,'',1);
                $row++;
            }
            $index++;
        }
        $bytes=$pdf->Output('timetable.pdf','S');
        while (ob_get_level()) ob_end_clean();
        header('Content-Type: application/pdf');
        header('Content-Disposition: attachment; filename="timetable.pdf"');
        echo $bytes;
        exit;
    }
}
