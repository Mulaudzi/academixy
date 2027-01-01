<?php
declare(strict_types=1);

require_once __DIR__.'/../services/AcademicCalendar.php';
require_once __DIR__.'/../services/AcademicWorkspaceAccess.php';
require_once __DIR__.'/../services/UploadPathService.php';
require_once __DIR__.'/../services/ApiResponse.php';

final class AcademicWorkspaceController
{
    private const UNSPLASH_KEY_PATH = '/home/sxndfomx/academixy-private-config/unsplash-access-key.txt';
    private AcademicWorkspaceAccess $access;

    public function __construct(private PDO $db)
    {
        $this->access=new AcademicWorkspaceAccess($db);
    }

    public function dispatch(string $uri, string $method, array $input): array
    {
        header('Cache-Control: no-store');
        try {
            $actor=$this->access->actor();
            if ($uri==='academics/courses' && $method==='GET') return ApiResponse::success($this->catalogue($actor));
            if (preg_match('~^academics/recordings/([a-f0-9]{32})$~D',$uri,$record) && $method==='GET') {
                return $this->download($actor,$record[1]);
            }
            if (!preg_match('~^academics/courses/([A-Za-z0-9]{13})(?:/(module|recording|cover|cover-search|guide|materials|time))?$~D',$uri,$route)) {
                return ApiResponse::error('Route not found',404);
            }
            if (($route[2]??'')==='time' && $method==='POST') {
                require_once __DIR__.'/TimetableController.php';
                return (new TimetableController())->teach($route[1],$input);
            }
            $group=$this->access->group($actor,$route[1]);
            if (!isset($route[2]) && $method==='GET' && ($input['format']??'')==='timetable-pdf') {
                $this->access->requirePermission($actor,'timetable.view');
                require_once __DIR__.'/../services/TimetablePdf.php';
                TimetablePdf::output($this->db,$actor,$group,$this->access->modules($actor,$group['id']),$input);
            }
            return match (($route[2]??'').':'.$method) {
                ':GET' => ApiResponse::success($this->workspace($actor,$group,$input)),
                'materials:GET','materials:POST' => $this->materials($actor,$group,$input,$method),
                'guide:GET','guide:PUT' => $this->guide($actor,$group,$input,$method),
                'module:POST' => $this->linkModule($actor,$group,$input),
                'recording:POST' => $this->recording($actor,$group,$input),
                'cover-search:GET' => $this->searchCovers($actor,$group,$input),
                'cover:PUT' => $this->cover($actor,$group,$input),
                default => ApiResponse::error('Route not found',404),
            };
        } catch (DomainException $error) {
            return ApiResponse::error($error->getMessage(),$error->getCode() ?: 422);
        }
    }

    private function materials(array $actor,array $group,array $input,string $method): array
    {
        require_once __DIR__.'/../services/ModuleMaterials.php';
        // group() checks an active guardian link. Reading released materials does not grant live-room access.
        if ($actor['role']==='parent' && $method==='GET') $this->access->requirePermission($actor,'classes.view');
        else $this->access->requirePermission($actor,'rooms.view');
        require_once __DIR__.'/../services/SchoolOperations.php';
        $subject=$this->access->subject($actor,$group['id'],$input['subject_code']??null);
        if (!$subject) throw new DomainException('Choose a module first.',422);
        $manage=$this->access->canManage($actor,$group,$subject)
            && ($actor['school_access_level']??'view')!=='view'
            && in_array($actor['role'],['admin','teacher','owner'],true)
            && SchoolOperations::forActor($actor)?->allows('materials.share');
        $sourceClass=$group['id'];
        if ($manage && ($input['action']??'')==='copy' && isset($input['source_class'])) {
            $source=$this->access->group($actor,$input['source_class']);
            $sourceClass=$source['id'];
            $sourceSubject=$this->access->subject($actor,$sourceClass,$input['subject_code']);
            if ($sourceSubject!==$subject || !$this->access->canManage($actor,$source,$subject))
                throw new DomainException('Previous course unavailable.',403);
        }
        return (new ModuleMaterials($this->db,[$actor['school_id'],$group['id'],$subject],$actor,$manage))->handle($method,$input,$sourceClass);
    }

    private function guide(array $actor,array $group,array $input,string $method): array
    {
        $subject=$this->access->subject($actor,$group['id'],$input['subject_code']??null);
        if (!$subject) throw new DomainException('Choose a subject or module first.',422);
        $scope=[$actor['school_id'],$group['id'],$subject];
        $edit=$this->access->canManage($actor,$group,$subject) && ($actor['school_access_level']??'view')!=='view'
            && in_array($actor['role'],['admin','teacher','owner'],true);
        if ($method==='PUT') {
            if (!$edit) throw new DomainException('Only your assigned educator or administrator can edit the guide.',403);
            $guide=[];
            foreach (['about','outline','help','books'] as $key) {
                $value=$input[$key]??null;
                if (!is_string($value) || mb_strlen($value)>5000 || trim($value)==='') throw new DomainException('Complete the guide fields using up to 5000 characters each.',422);
                $guide[$key]=trim($value);
            }
            foreach (['assignments','tests','exam','pass','examPass'] as $key) {
                $value=$input[$key]??null;
                if (!is_int($value) || $value<0 || $value>100) throw new DomainException('Use whole percentages from 0 to 100.',422);
                $guide[$key]=$value;
            }
            if ($guide['assignments']+$guide['tests']+$guide['exam']!==100) throw new DomainException('Weights must total 100%.',422);
            $this->db->prepare("INSERT INTO academic_module_guides (school_id,class_id,subject_id,guide,updated_by,updated_at)
                VALUES (?,?,?,?,?,UTC_TIMESTAMP()) ON DUPLICATE KEY UPDATE guide=VALUES(guide),updated_by=VALUES(updated_by),updated_at=UTC_TIMESTAMP()")
                ->execute([...$scope,json_encode($guide,JSON_THROW_ON_ERROR),$actor['user_id']]);
        }
        $row=$this->query('SELECT guide FROM academic_module_guides WHERE school_id=? AND class_id=? AND subject_id=?',$scope)[0]??null;
        $guide=$row?json_decode($row['guide'],true,32,JSON_THROW_ON_ERROR):null;
        $educator=$this->query("SELECT DISTINCT t.first_name,t.last_name FROM teachers t JOIN teacher_classes tc ON tc.teacher_id=t.id
            WHERE t.school_id=? AND tc.class_id=? AND tc.subject_id=? AND t.status='active' ORDER BY t.last_name,t.first_name",$scope);
        $names=array_map(fn($t)=>trim($t['first_name'].' '.$t['last_name']),$educator);
        if (($input['format']??'')==='pdf') {
            if (!$guide) throw new DomainException('No guide published.',404);
            require_once __DIR__.'/../services/SchoolReportPdf.php';
            $school=$this->query('SELECT name FROM schools WHERE id=?',[$actor['school_id']])[0];
            $module=$this->query('SELECT name FROM subjects WHERE school_id=? AND id=?',[$actor['school_id'],$subject])[0];
            $logo=SchoolReportPdf::logoForSchool($this->db,$actor['school_id']);
            $pdf=new SchoolReportPdf('P',$school['name'],$logo,SchoolReportPdf::palette($this->db,$actor['school_id'],$logo));
            $pdf->AddPage();
            $pdf->SetFont('dejavusans','B',15);
            $pdf->MultiCell(0,10,$module['name'].' Â· Course guide');
            $pdf->SetFont('dejavusans','',10);
            $pdf->MultiCell(0,7,implode(', ',$names));
            foreach (['about'=>'About','outline'=>'Week-by-week outline','assignments'=>'Assignments (%)','tests'=>'Tests (%)',
                'exam'=>'Exam (%)','pass'=>'Overall pass mark (%)','examPass'=>'Exam minimum (%)','help'=>'Help hours','books'=>'Textbooks'] as $key=>$label) {
                $pdf->SetFont('dejavusans','B',11);
                $pdf->MultiCell(0,8,$label);
                $pdf->SetFont('dejavusans','',10);
                $pdf->MultiCell(0,7,(string)$guide[$key]);
            }
            while (ob_get_level()>0) ob_end_clean();
            $bytes=$pdf->Output('course-guide.pdf','S');
            header('Content-Type: application/pdf');
            header('Content-Disposition: attachment; filename="course-guide.pdf"');
            echo $bytes;
            exit;
        }
        return ApiResponse::success(['guide'=>$guide,'educators'=>$names,'editable'=>$edit]);
    }

    private function query(string $sql, array $args): array
    {
        $q=$this->db->prepare($sql);
        $q->execute($args);
        return $q->fetchAll(PDO::FETCH_ASSOC);
    }

    private function catalogue(array $actor): array
    {
        $available=array_column($this->access->classes($actor),null,'class_code');
        $rows=$this->query("SELECT c.id,c.class_code,c.name,c.grade,c.academic_year,i.cover,c.campus_art,c.capacity,
            (SELECT COUNT(*) FROM students s WHERE s.school_id=c.school_id AND s.class_id=c.id AND s.status='active') AS occupied,
            (SELECT CONCAT(t.first_name,' ',t.last_name) FROM teachers t WHERE t.id=c.class_teacher_id AND t.school_id=c.school_id AND t.status='active') AS coordinator
            FROM classes c
            LEFT JOIN academic_course_covers i ON i.class_id=c.id WHERE c.school_id=? AND c.status='active' ORDER BY c.name,c.id",[$actor['school_id']]);
        $catalogue=[];
        foreach ($rows as $row) {
            if (!isset($available[$row['class_code']])) continue;
            $row['cover']=isset($row['cover']) ? json_decode($row['cover'],true,32,JSON_THROW_ON_ERROR) : null;
            $row['can_manage']=$available[$row['class_code']]['can_manage'];
            $row['modules']=array_map([self::class,'moduleData'],$this->access->modules($actor,(int)$row['id']));
            // Use the register's animal index, never expose a roster to classmates.
            if ($row['can_manage'] && in_array($actor['role'],['admin','teacher','master'],true)
                && RBACMiddleware::allowsPermission($actor,'students.view')) {
                $row['portraits']=array_map('intval',array_column($this->query(
                    "SELECT MOD(id,10) AS animal FROM students WHERE school_id=? AND class_id=? AND status='active'
                     ORDER BY last_name,first_name,id LIMIT 5",[$actor['school_id'],$row['id']]),'animal'));
            }
            unset($row['id']);
            $catalogue[]=$row;
        }
        return $catalogue;
    }

    private static function moduleData(array $row): array
    {
        unset($row['id']);
        return $row;
    }

    private function workspace(array $actor, array $group, array $input): array
    {
        $id=$group['id'];
        $school=$actor['school_id'];
        $subject=$this->access->subject($actor,$id,$input['subject_code']??null);
        $modules=$this->access->modules($actor,$id);
        $params=[$school,$id];
        $filter='';
        if ($subject!==null) {
            $params[]=$subject;
            $filter=' AND x.subject_id=?';
        } elseif ($actor['role']==='teacher') {
            $ids=array_map('intval',array_column($modules,'id'));
            $filter=' AND x.subject_id IN ('.implode(',', $ids ?: [0]).')';
        }
        $family = CampusReadScope::isFamily($actor);
        $studentBindings = [];
        $studentFilter = '';
        if ($family) {
            [$scope, $studentBindings] = CampusReadScope::learner($actor, 'scope_student.id=x.student_id', true);
            $studentFilter = " AND $scope";
        } elseif (!$group['manage']) {
            $studentFilter = ' AND 1=0';
        }
        $gradeArgs = [...$params, ...$studentBindings];
        $available=[];
        if ($this->access->leader($actor)) {
            $available=$this->query('SELECT subject_code,name FROM subjects WHERE school_id=? AND subject_code IS NOT NULL ORDER BY name LIMIT 500',[$school]);
        }
        $canRead=fn(string $name): bool => $this->access->allows($actor,$name.'.view');
        return [
            'modules'=>array_map([self::class,'moduleData'],$modules),
            'available_modules'=>$available,
            'educators'=>array_column($this->query("SELECT DISTINCT CONCAT(t.first_name,' ',t.last_name) name
                FROM teachers t JOIN teacher_classes tc ON tc.teacher_id=t.id
                WHERE t.school_id=? AND tc.class_id=? AND t.status='active' AND (tc.subject_id=? OR tc.subject_id IS NULL)",
                [$school,$id,$subject]),'name'),
            'can_link'=>$this->access->leader($actor) && $this->access->allows($actor,'subjects.update'),
            'can_manage'=>$this->access->canManage($actor,$group,$subject),
            'timetable'=>$canRead('timetable') ? $this->query("SELECT s.name AS subject,x.day_of_week,x.start_time,x.end_time,x.room,x.term,x.academic_year
                FROM timetables x JOIN subjects s ON s.id=x.subject_id AND s.school_id=x.school_id
                WHERE x.school_id=? AND x.class_id=?".$filter.($family?AcademicCalendar::filter('x'):'')." ORDER BY FIELD(x.day_of_week,'monday','tuesday','wednesday','thursday','friday','saturday','sunday'),x.start_time LIMIT 100",$params) : [],
            'assignments'=>$canRead('assignments') ? $this->query("SELECT x.id,x.assignment_code,x.title,s.name AS subject,x.due_date,x.total_marks,x.status
                FROM assignments x JOIN subjects s ON s.id=x.subject_id AND s.school_id=x.school_id
                WHERE x.school_id=? AND x.class_id=?".$filter.($family?" AND x.status IN ('published','closed')":"")." ORDER BY x.due_date DESC LIMIT 100",$params) : [],
            'assessments'=>$canRead('exams') ? $this->query("SELECT x.exam_code,x.name,s.name AS subject,x.date,x.total_marks,x.status
                FROM exams x JOIN subjects s ON s.id=x.subject_id AND s.school_id=x.school_id
                WHERE x.school_id=? AND x.class_id=?".$filter." ORDER BY x.date DESC LIMIT 100",$params) : [],
            'results'=>$canRead('grades') ? $this->query("SELECT CONCAT(p.first_name,' ',p.last_name) AS student,s.name AS subject,
                e.name AS exam,x.marks_obtained,x.percentage,x.term,x.academic_year
                FROM (SELECT * FROM grades WHERE pending_review IS NULL) x JOIN subjects s ON s.id=x.subject_id AND s.school_id=x.school_id
                JOIN students p ON p.id=x.student_id AND p.school_id=x.school_id
                LEFT JOIN exams e ON e.id=x.exam_id AND e.school_id=x.school_id
                WHERE x.school_id=? AND x.class_id=?".$filter.$studentFilter." ORDER BY x.id DESC LIMIT 100",$gradeArgs) : [],
            'online_results'=>$canRead('grades') ? $this->onlineResults($actor,$group,$modules,$subject) : [],
            'attendance'=>$canRead('attendance') ? $this->query("SELECT CONCAT(p.first_name,' ',p.last_name) AS student,x.date,x.status,x.period
                FROM attendance x JOIN students p ON p.id=x.student_id AND p.school_id=x.school_id
                WHERE x.school_id=? AND (x.class_id=? OR (x.class_id IS NULL AND p.class_id=?))".$studentFilter." ORDER BY x.date DESC,x.id DESC LIMIT 100",[$school,$id,$id,...$studentBindings]) : [],
            'recordings'=>$canRead('rooms') ? $this->query("SELECT x.code,x.title,x.byte_count,x.created_at FROM academic_recordings x
                WHERE x.school_id=? AND x.class_id=?".($subject===null && $actor['role']==='teacher'?
                    ' AND (x.subject_id IS NULL OR '.substr($filter,5).')':$filter)." ORDER BY x.created_at DESC LIMIT 100",$params) : [],
            'unsplash'=>self::unsplashKey()!==null,
        ];
    }

    private function onlineResults(array $actor, array $group, array $modules, ?int $subject): array
    {
        $args=[$actor['school_id'],$group['id']];
        $where='';
        if ($subject!==null) {
            $where=' AND q.subject_id=?';
            $args[]=$subject;
        } elseif ($actor['role']==='teacher') {
            $ids=array_map('intval',array_column($modules,'id'));
            $where=' AND (q.subject_id IS NULL OR q.subject_id IN ('.implode(',', $ids ?: [0]).'))';
        }
        if ($actor['role']==='student') {
            $where.=' AND a.student_id=?';
            $args[]=$this->access->student($actor,$group['id']);
        } elseif ($actor['role']==='parent') {
            [$scope, $bindings] = CampusReadScope::learner($actor, 'scope_student.id=a.student_id', true);
            $where .= " AND q.published_at IS NOT NULL AND $scope";
            array_push($args, ...$bindings);
        } elseif (!$group['manage']) {
            return [];
        }
        $rows=$this->query("SELECT q.title,q.max_marks,q.settings,a.grading,a.reviewed_at,a.pending_review,a.focus_changes,
            s.name AS subject, CONCAT(p.first_name,' ',p.last_name) AS student
            FROM academic_quiz_attempts a JOIN academic_quizzes q ON q.code=a.quiz_code
            JOIN students p ON p.id=a.student_id AND p.school_id=q.school_id
            LEFT JOIN subjects s ON s.id=q.subject_id AND s.school_id=q.school_id
            WHERE q.school_id=? AND q.class_id=? AND a.submitted_at IS NOT NULL".$where.'
            ORDER BY a.submitted_at DESC LIMIT 100',$args);
        return array_map(static function (array $row): array {
            $marks=json_decode($row['grading'],true,64,JSON_THROW_ON_ERROR);
            $settings=json_decode($row['settings'],true,64,JSON_THROW_ON_ERROR);
            require_once __DIR__.'/../services/AssessmentQuestions.php';
            $released=AssessmentQuestions::released($row,$settings,$marks);
            return ['title'=>$row['title'],'student'=>$row['student'],'subject'=>$row['subject'],
                'marks'=>$released?array_sum($marks):null,'max_marks'=>$row['max_marks'],'status'=>$released?'Graded':'Staff review'];
        },$rows);
    }

    private function linkModule(array $actor, array $group, array $input): array
    {
        $this->access->requirePermission($actor,'subjects.update');
        if (!$this->access->leader($actor) || !$group['manage']) throw new DomainException('School administrator required',403);
        $code=$input['subject_code']??'';
        if (!is_string($code)||!preg_match('/\A[A-Za-z0-9]{13}\z/',$code)) throw new DomainException('Select a valid module',422);
        $subject=$this->query('SELECT id FROM subjects WHERE school_id=? AND BINARY subject_code=?',[$actor['school_id'],$code]);
        if (!$subject) throw new DomainException('Access denied',403);
        $credits=$input['credits']??null;
        $level=$input['nqf_level']??null;
        $period=$input['study_period']??null;
        if (($credits!==null && (!is_int($credits)||$credits<0||$credits>360))
            || ($level!==null && (!is_int($level)||$level<1||$level>10))
            || ($period!==null && (!is_string($period)||mb_strlen($period)>40))) {
            throw new DomainException('Enter valid credits, NQF level and study period',422);
        }
        $this->db->prepare("INSERT INTO academic_course_subjects (class_id,subject_id,credits,nqf_level,study_period)
            VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE credits=VALUES(credits),nqf_level=VALUES(nqf_level),study_period=VALUES(study_period)")
            ->execute([$group['id'],$subject[0]['id'],$credits,$level,$period]);
        return ApiResponse::success(null,'Module or subject saved');
    }

    private function recordingPath(array $row): string
    {
        $storage=new UploadPathService($this->db);
        $directory=$storage->getUploadPath($row['school_id'],'class',$row['class_id'],'recording');
        $name='recording-'.$row['code'].'.mp4';
        $storage->getRelativePath($directory,$name);
        return $directory.DIRECTORY_SEPARATOR.$name;
    }

    private function recording(array $actor, array $group, array $input): array
    {
        $this->access->requirePermission($actor,'rooms.view');
        $subject=$this->access->subject($actor,$group['id'],$input['subject_code']??null);
        if (!$this->access->canManage($actor,$group,$subject)) throw new DomainException('Facilitator required',403);
        $title=is_string($input['title']??null) ? trim($input['title']) : '';
        if ($title==='' || mb_strlen($title)>120) throw new DomainException('Enter a recording title',422);
        $file=$_FILES['recording']??[];
        $size=$file['size']??0;
        $temporary=$file['tmp_name']??'';
        $error=$file['error']??UPLOAD_ERR_NO_FILE;
        if (in_array($error,[UPLOAD_ERR_INI_SIZE,UPLOAD_ERR_FORM_SIZE],true) || (is_int($size) && $size>100*1024*1024)) {
            throw new DomainException('The recording exceeds the server upload limit',413);
        }
        if ($error!==UPLOAD_ERR_OK || !is_int($size) || $size<16 || !is_string($temporary) || !is_uploaded_file($temporary)) {
            throw new DomainException('Select an MP4 recording to upload',422);
        }
        if (!self::isMp4Recording($temporary,$size)) {
            throw new DomainException('The uploaded recording is not a supported MP4 file',422);
        }
        $record=['school_id'=>$actor['school_id'],'class_id'=>$group['id'],'code'=>bin2hex(random_bytes(16))];
        $path=$this->recordingPath($record);
        $dir=dirname($path);
        if ((!is_dir($dir) && !@mkdir($dir,0700,true) && !is_dir($dir)) || !move_uploaded_file($temporary,$path)) {
            throw new DomainException('Private recording storage is unavailable',503);
        }
        try {
            $this->db->prepare('INSERT INTO academic_recordings (code,school_id,class_id,subject_id,title,uploaded_by,file_path,byte_count) VALUES (?,?,?,?,?,?,?,?)')
                ->execute([$record['code'],$record['school_id'],$record['class_id'],$subject,$title,$actor['user_id'],$path,$size]);
        } catch (Throwable $failure) {
            @unlink($path);
            throw $failure;
        }
        http_response_code(201);
        return ApiResponse::success(['code'=>$record['code']],'Recording published');
    }

    private static function isMp4Recording(string $path,int $size): bool
    {
        $stream=@fopen($path,'rb');
        if (!$stream) return false;
        try {
            $header=fread($stream,16);
            if (!is_string($header) || strlen($header)!==16 || substr($header,4,4)!=='ftyp'
                || (fstat($stream)['size']??0)!==$size) return false;
            if (class_exists('finfo')) return UploadPathService::detectUploadedMime($path)==='video/mp4';

            // Fileinfo is optional on shared hosts. Check a bounded ISO base
            // media container without reading the recording payload into memory.
            $fileTypeSize=unpack('Nlength',$header)['length'];
            $brands=['isom','iso2','iso4','iso5','iso6','iso8','mp41','mp42','avc1','M4V ','hvc1','hev1','vp09','av01','dash','cmfc'];
            if ($fileTypeSize<16 || $fileTypeSize>4096 || $fileTypeSize>$size) return false;
            $brandBytes=$fileTypeSize>16 ? fread($stream,$fileTypeSize-16) : '';
            $supported=in_array(substr($header,8,4),$brands,true);
            if (!$supported && is_string($brandBytes)) {
                $supported=(bool)array_intersect(str_split($brandBytes,4),$brands);
            }
            if (!$supported) return false;

            $position=$fileTypeSize;
            $metadata=false;
            $media=false;
            for ($index=0;$position<$size && $index<4096;$index++) {
                if ($size-$position<8 || fseek($stream,$position)!==0) return false;
                $box=fread($stream,8);
                if (!is_string($box) || strlen($box)!==8) return false;
                $length=unpack('Nlength',$box)['length'];
                $type=substr($box,4,4);
                $headerSize=8;
                if ($length===1) {
                    $extended=fread($stream,8);
                    if (!is_string($extended) || strlen($extended)!==8 || substr($extended,0,4)!=="\0\0\0\0") return false;
                    $length=unpack('Nlength',substr($extended,4))['length'];
                    $headerSize=16;
                } elseif ($length===0) {
                    $length=$size-$position;
                }
                if ($length<$headerSize || $length>$size-$position) return false;
                $metadata=$metadata || ($type==='moov' && $length>$headerSize);
                $media=$media || ($type==='mdat' && $length>$headerSize);
                $position+=$length;
            }
            return $position===$size && $metadata && $media;
        } finally {
            fclose($stream);
        }
    }

    private function download(array $actor, string $code): never
    {
        $this->access->requirePermission($actor,'rooms.view');
        $rows=$this->query('SELECT r.*,c.class_code FROM academic_recordings r JOIN classes c ON c.id=r.class_id AND c.school_id=r.school_id
            WHERE r.code=? AND r.school_id=?',[$code,$actor['school_id']]);
        $row=$rows[0]??null;
        if (!$row) throw new DomainException('Access denied',403);
        $this->access->group($actor,$row['class_code']);
        if ($row['subject_id']!==null && $actor['role']==='teacher'
            && !$this->access->assignedModule($actor,(int)$row['class_id'],(int)$row['subject_id'])) {
            throw new DomainException('Access denied',403);
        }
        $path=(new UploadPathService($this->db))->resolveStoredFile($row['file_path']);
        if (!$path) throw new DomainException('Recording not found',404);
        while (ob_get_level()>0) ob_end_clean();
        header('Content-Type: video/mp4');
        header('Content-Length: '.filesize($path));
        header('Content-Disposition: attachment; filename="lesson-recording.mp4"');
        header('X-Content-Type-Options: nosniff');
        readfile($path);
        exit;
    }

    private static function unsplashKey(): ?string
    {
        $key=trim((string)getenv('ACADEMIXY_UNSPLASH_ACCESS_KEY'));
        if ($key==='' && getenv('APP_ENV')==='production') {
            $key=self::readUnsplashKeyFile(self::UNSPLASH_KEY_PATH);
        }
        return strlen($key)>=20 && strlen($key)<=150 && preg_match('/\A[A-Za-z0-9_-]+\z/',$key) ? $key : null;
    }

    private static function readUnsplashKeyFile(string $path): string
    {
        if (is_link($path) || !is_file($path) || realpath($path)!==$path) return '';
        $permissions=@fileperms($path);
        if ($permissions===false || ($permissions&0077)!==0) return '';
        $contents=@file_get_contents($path,false,null,0,513);
        return is_string($contents) && strlen($contents)<513 ? trim($contents) : '';
    }

    private static function unsplash(string $path): array
    {
        $key=self::unsplashKey();
        if (!$key) throw new DomainException('Image search has not been configured for this environment',503);
        $curl=curl_init('https://api.unsplash.com'.$path);
        $body='';
        try {
            curl_setopt_array($curl,[CURLOPT_HTTPHEADER=>['Authorization: Client-ID '.$key,'Accept-Version: v1'],
                CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROXY=>'',
                CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_TIMEOUT=>8,
                CURLOPT_WRITEFUNCTION=>static function ($curl,string $chunk) use (&$body): int {
                    if (strlen($body)+strlen($chunk)>180000) return 0;
                    $body.=$chunk;
                    return strlen($chunk);
                }]);
            $success=curl_exec($curl);
            $status=curl_getinfo($curl,CURLINFO_HTTP_CODE);
        } finally {
            curl_close($curl);
        }
        if ($status===429) throw new DomainException('Image search limit reached. Try again later or use a built-in cover.',429);
        $data=json_decode($body,true);
        if (!$success || $status!==200 || !is_array($data)) throw new DomainException('Image search is temporarily unavailable',503);
        return $data;
    }

    private static function photo(array $raw): ?array
    {
        $id=$raw['id']??'';
        $image=$raw['urls']['regular']??'';
        $credit=$raw['user']['links']['html']??'';
        $name=$raw['user']['name']??'';
        if (!is_string($id) || !preg_match('/\A[A-Za-z0-9_-]{3,30}\z/',$id)
            || !is_string($image) || !str_starts_with($image,'https://images.unsplash.com/')
            || !is_string($credit) || !preg_match('~\Ahttps://unsplash\.com/@[a-zA-Z0-9_-]+\z~',$credit)
            || !is_string($name) || $name==='') return null;
        return ['id'=>$id,'url'=>$image,'name'=>mb_substr($name,0,100),'credit'=>$credit.'?utm_source=academixy&utm_medium=referral'];
    }

    private function providerBudget(int $school): void
    {
        $this->db->prepare('INSERT INTO school_learning_ai_budget (school_id,usage_day) VALUES (?,UTC_DATE())
            ON DUPLICATE KEY UPDATE school_id=VALUES(school_id)')->execute([$school]);
        $q=$this->db->prepare('UPDATE school_learning_ai_budget SET attempts=attempts+1
            WHERE school_id=? AND usage_day=UTC_DATE() AND attempts<20');
        $q->execute([$school]);
        if ($q->rowCount()!==1) throw new DomainException('The daily school provider limit has been reached',429);
    }

    private function searchCovers(array $actor, array $group, array $input): array
    {
        if (!$group['manage']) throw new DomainException('Facilitator required',403);
        $query=is_string($input['query']??null)?trim($input['query']):'';
        if (mb_strlen($query)<2 || mb_strlen($query)>90) throw new DomainException('Enter a search of 2 to 90 characters',422);
        if (!self::unsplashKey()) throw new DomainException('Image search has not been configured',503);
        $this->providerBudget((int)$actor['school_id']);
        $data=self::unsplash('/search/photos?'.http_build_query(['query'=>$query,'orientation'=>'landscape','per_page'=>8,'content_filter'=>'high']));
        return ApiResponse::success(array_values(array_filter(array_map([self::class,'photo'],$data['results']??[]))));
    }

    private function cover(array $actor, array $group, array $input): array
    {
        if (!$group['manage']) throw new DomainException('Facilitator required',403);
        $id=$input['id']??null;
        if ($id===null) {
            $this->db->prepare('DELETE FROM academic_course_covers WHERE class_id=?')->execute([$group['id']]);
            return ApiResponse::success(null,'Default image applied');
        }
        if (!is_string($id) || !preg_match('/\A[A-Za-z0-9_-]{3,30}\z/',$id)) throw new DomainException('Select a search result',422);
        $this->providerBudget((int)$actor['school_id']);
        $result=self::unsplash('/photos/'.$id);
        $photo=self::photo($result);
        if ($photo===null) throw new DomainException('Image is unavailable',404);
        $download=$result['links']['download_location']??null;
        $target=is_string($download) ? parse_url($download) : false;
        if (!$target || ($target['scheme']??'')!=='https' || ($target['host']??'')!=='api.unsplash.com'
            || ($target['path']??'')!=='/photos/'.$id.'/download'
            || isset($target['user']) || isset($target['pass']) || isset($target['port']) || isset($target['fragment'])) {
            throw new DomainException('This photo has no supported download tracking link',503);
        }
        self::unsplash($target['path'].(isset($target['query']) ? '?'.$target['query'] : ''));
        $this->db->prepare('INSERT INTO academic_course_covers (class_id,cover) VALUES (?,?)
            ON DUPLICATE KEY UPDATE cover=VALUES(cover)')->execute([$group['id'],json_encode($photo,JSON_THROW_ON_ERROR)]);
        return ApiResponse::success($photo,'Cover saved');
    }
}
