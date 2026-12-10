<?php
require_once __DIR__.'/AuthMiddleware.php';
require_once __DIR__.'/RBACMiddleware.php';
require_once __DIR__.'/../config/db.php';
require_once __DIR__.'/../services/PasswordPolicy.php';

/** Shared ownership boundary for the core modules under active verification. */
class CoreScope {
    private const RESOURCES = ['students'=>['students','student_code'],'teachers'=>['teachers','teacher_code'],'parents'=>['parents','parent_code'],'staff'=>['staff','staff_code'],'classes'=>['classes','class_code'],'subjects'=>['subjects','subject_code'],'exams'=>['exams','exam_code'],'assignments'=>['assignments','assignment_code'],'tasks'=>['tasks','task_code'],'timetable'=>['timetables','timetable_code'],'attendance'=>['attendance','attendance_code'],'health-records'=>['health_records','health_code'],'discipline'=>['discipline_records','discipline_code'],'events'=>['events','event_code'],'alumni'=>['alumni','alumni_code'],'admissions'=>['admissions','admission_code'],'drivers'=>['drivers','drivers_code'],'schools'=>['schools','school_code'],'users'=>['users','user_code'],'rooms'=>['rooms','room_code']];
    public static function enforce(string $method,string $uri,array &$params): void {
        $segments=explode('/',$uri);$resource=$segments[0];
        if($resource==='upload')$resource='uploads';
        if($resource==='test'){RBACMiddleware::requireRole([ROLE_DEVELOPER]);if(($segments[1]??'')!=='core-verification')self::deny('Legacy synthetic test reports are retired; use recorded core verification evidence',501);return;}
        if($resource==='export' && ($segments[1]??'')!=='invoices'){
            $user=RBACMiddleware::requireRole([ROLE_ADMIN,ROLE_MASTER,ROLE_DEVELOPER]);
            if(isset($params['school_id'])&&(int)$params['school_id']!==(int)$user['school_id'])self::deny('School access denied',403);
            if (getenv('ROSTER_IMPORT_ENABLED') === '1' && in_array($segments[1] ?? '', ['students','parents'],true)) {
                require_once __DIR__.'/../services/onboarding/RosterDirectoryAudit.php';
                RosterDirectoryAudit::write(getDB(),$user,'directory.export_requested');
            }
            $params['school_id']=$user['school_id'];$GLOBALS['CORE_AUTH']=$user;return;
        }
        if (!isset(self::RESOURCES[$resource]) && !in_array($resource,['library','transport','settings','reports','uploads','dashboard','analytics','grades'],true)) return;
        $user=AuthMiddleware::authenticate();$db=getDB();$school=(int)($user['school_id']??0);
        $GLOBALS['CORE_AUTH']=$user;
        $permissionResource=['health-records'=>'health','timetable'=>'timetable','library'=>'library','transport'=>'transport'][$resource]??$resource;
        $actorRole=$user['role']==='owner'?'master':$user['role'];
        $selfProfile=$resource==='users'&&in_array($segments[2]??'',['profile','avatar'],true)&&(string)($segments[1]??'')===(string)$user['user_id'];
        $operation=['GET'=>'view','POST'=>'create','PUT'=>'update','PATCH'=>'update','DELETE'=>'delete'][$method]??'view';
        if($resource==='users'&&($operation==='update'||($method!=='GET'&&in_array($segments[2]??'',['schools','roles'],true))))$operation='edit';
        if($resource==='assignments' && ($segments[2]??'')==='submit') $operation='submit';
        if($resource==='assignments' && ($segments[1]??'')==='submissions') $operation='grade';
        // Driver self-service subresources create related records/files, not drivers.
        // Their controllers enforce the actor's exact driver identity and the
        // delegated upload service separately enforces uploads.create.
        $driverIncident = $resource==='drivers' && ($segments[2]??'')==='incidents';
        if($driverIncident || ($resource==='drivers' && ($segments[2]??'')==='documents'))$operation='view';
        if($resource==='analytics') RBACMiddleware::requirePermission('analytics.view');
        if($resource==='admissions') {
            RBACMiddleware::requireRole([ROLE_ADMIN,ROLE_MASTER,ROLE_DEVELOPER]);
        } elseif(!$selfProfile&&in_array($resource,['students','teachers','parents','staff','classes','subjects','exams','assignments','tasks','timetable','attendance','health-records','discipline','events','opportunities','alumni','drivers','library','transport','users','rooms'],true)) {
            RBACMiddleware::requirePermission($permissionResource.'.'.$operation);
        }
        if (!$school) self::deny('No active school selected',403);
        if ($method!=='GET' && ($user['school_access_level']??'view')==='view') {
            self::deny('School membership is read only',403);
        }
        // Explicit school selection must be authorized; never trust a request body's tenant.
        if (isset($params['school_id']) && (int)$params['school_id']!==$school) self::deny('School access denied',403);
        $params['school_id']=$school;
        if($resource==='uploads') {
            if(in_array($segments[1]??'',['entity','photo','document','multiple','documents'],true)&&isset($segments[2],$segments[3])){$params['entity_type']=$segments[2];$params['entity_id']=$segments[3];}
            if(isset($params['entity_type'],$params['entity_id']))self::entityAccess($db,$user,$params['entity_type'],$params['entity_id']);
            if(isset($params['access_level'])&&!in_array($params['access_level'],['private','school'],true))self::deny('Only private and school access levels are supported',422);
            if(isset($params['file_category'])&&!preg_match('/^[a-z_]{1,30}$/',$params['file_category']))self::deny('Invalid file category',422);
        }
        foreach(['attendance','marks']as$batch)if(isset($params[$batch])){
            if(!is_array($params[$batch]))self::deny('Invalid batch',422);
            foreach($params[$batch]as$record){$student=self::record($db,'students','student_code',$record['student_id']??0);if(!$student||(int)$student['school_id']!==$school)self::deny('Invalid student in batch',422);self::studentScope($db,$user,(int)$student['id']);}
        }
        if($method==='POST') {
            $required=['subjects'=>['name'],'students'=>['first_name','last_name'],'teachers'=>['first_name','last_name'],'parents'=>['first_name','last_name'],'staff'=>['first_name','last_name'],'classes'=>['name','grade'],'health-records'=>['student_id','record_type'],'discipline'=>['student_id','incident_type','description'],'events'=>['title','start_date'],'alumni'=>['first_name','last_name','graduation_year'],'admissions'=>['first_name','last_name','grade_applying','parent_name','parent_phone']];
            if(count($segments)===1)foreach($required[$resource]??[] as$key)if(!isset($params[$key])||trim((string)$params[$key])==='')self::deny($key.' is required',422);
        }
        foreach($params as$key=>&$value){
            // Numeric module validators must see the original JSON type, not a coerced boolean.
            $preserveNumericBoolean=($resource==='grades'&&in_array($key,['marks_obtained','percentage','expected_revision'],true))||($resource==='assignments'&&in_array($key,['total_marks','marks_obtained'],true))||($resource==='library'&&($segments[1]??'')==='books'&&in_array($key,['total_copies','available_copies'],true));
            if(is_bool($value)&&!$preserveNumericBoolean)$value=(int)$value;
            if($key==='email'&&$value!==''&&$value!==null&&!filter_var($value,FILTER_VALIDATE_EMAIL))self::deny('Invalid email',422);
            if(!($driverIncident && $key==='incident_date') && preg_match('/(?:^date$|_date$)/',$key)&&$value!==''&&$value!==null){$date=DateTimeImmutable::createFromFormat('!Y-m-d',(string)$value);if(!$date||$date->format('Y-m-d')!==$value)self::deny('Invalid '.$key,422);}
        }unset($value);
        if(in_array($resource,['exams','assignments'],true)&&isset($params['total_marks'])&&(!is_numeric($params['total_marks'])||$params['total_marks']<=0))self::deny('Total marks must be positive',422);
        if(isset($params['password'])&&!PasswordPolicy::valid($db,$school,(string)$params['password']))self::deny('Password does not meet the school minimum length',422);
        if(isset($params['start_time'],$params['end_time'])&&$params['end_time']<=$params['start_time'])self::deny('End time must follow start time',422);
        if(isset($params['start_date'],$params['end_date'])&&$params['end_date']!==''&&$params['end_date']<$params['start_date'])self::deny('End date must follow start date',422);

        $nested = null;
        if($resource==='transport' && in_array($segments[1]??'',['routes','vehicles'],true) && isset($segments[2]) && ctype_digit($segments[2])) $nested=[$segments[1]==='vehicles'?'transport_vehicles':'transport_routes',$segments[2]];
        if(in_array($resource,['transport','library'],true)&&in_array($segments[1]??'',['stats','overdue'],true)&&isset($segments[2])&&(int)$segments[2]!==$school)self::deny('School access denied',403);
        if($resource==='library' && isset($segments[2]) && ctype_digit($segments[2]) && in_array($segments[1],['books','return'],true)) $nested=[$segments[1]==='books'?'library_books':'library_issues',$segments[2]];
        if($nested){$q=$db->prepare("SELECT school_id FROM `{$nested[0]}` WHERE id=?");$q->execute([$nested[1]]);if((int)$q->fetchColumn()!==$school)self::deny('Record not found',404);}
        if (isset(self::RESOURCES[$resource]) && isset($segments[1]) && preg_match('/^(?:\d+|[A-Za-z0-9]{13})$/',$segments[1])) {
            [$table,$code]=self::RESOURCES[$resource];$row=self::record($db,$table,$code,$segments[1]);
            if(!$row || (int)($resource==='schools'?$row['id']:$row['school_id'])!==$school) self::deny('Record not found',404);
            if($resource==='staff'&&$user['role']==='staff'&&(int)($row['user_id']??0)!==(int)$user['user_id'])self::deny('Record not found',404);
            if($resource==='drivers'&&$user['role']==='driver'&&(int)($row['user_id']??0)!==(int)$user['user_id'])self::deny('Record not found',404);
            if($resource==='users'&&!$selfProfile&&!in_array($actorRole,['master','developer'],true)){$q=$db->prepare("SELECT ur.id FROM user_roles ur JOIN roles r ON r.id=ur.role_id WHERE ur.user_id=? AND r.role_name IN ('master','developer','owner')");$q->execute([$row['id']]);if($q->fetch())self::deny('Privileged account access denied',403);}
            if (SchoolRoleTest::workspaceMode($user) && in_array($method, ['PUT','DELETE'], true)
                && in_array($resource, ['students','teachers','parents','staff','drivers'], true) && !empty($row['user_id'])) {
                $target = $db->prepare("SELECT 1 FROM users u WHERE u.id=? AND u.school_id=? AND u.identity_issuer IS NULL
                    AND BINARY u.password<>'!qa-disabled!' AND NOT EXISTS (
                        SELECT 1 FROM user_school_access m WHERE m.user_id=u.id AND m.school_id<>u.school_id
                    ) FOR UPDATE");
                $target->execute([$row['user_id'], $school]);
                if (!$target->fetchColumn()) self::deny('Use your own account to change this linked profile.',403);
            }
            if($method==='DELETE'&&in_array($resource,['students','teachers','parents','staff'],true)&&!empty($row['user_id']))$GLOBALS['CORE_DELETE_ACCOUNT']=$row['user_id'];
            self::studentScope($db,$user,$resource==='students'?(int)$row['id']:(int)($row['student_id']??0));
            if(in_array($resource,['classes','exams','assignments','timetable'],true))self::classAccess($db,$user,(int)($resource==='classes'?$row['id']:($row['class_id']??0)));
            if($resource==='parents' && $user['role']==='parent' && (int)($row['user_id']??0)!==(int)$user['user_id']) self::deny('Record not found',404);
            if(in_array($resource,['assignments','exams','timetable'],true)&&isset($row['class_id'])&&in_array($user['role'],['student','parent'],true)){
                $sql=$user['role']==='student'?'SELECT id FROM students WHERE class_id=? AND user_id=?':'SELECT s.id FROM students s JOIN student_parents sp ON sp.student_id=s.id JOIN parents p ON p.id=sp.parent_id WHERE s.class_id=? AND p.user_id=?';$q=$db->prepare($sql);$q->execute([$row['class_id'],$user['user_id']]);if(!$q->fetch())self::deny('Class access denied',403);
            }
        }
        foreach(['user_id'=>['users','user_code'],'student_id'=>['students','student_code'],'parent_id'=>['parents','parent_code'],'teacher_id'=>['teachers','teacher_code'],'class_id'=>['classes','class_code'],'subject_id'=>['subjects','subject_code'],'book_id'=>['library_books','book_code'],'route_id'=>['transport_routes','route_code'],'vehicle_id'=>['transport_vehicles','vehicle_code'],'assignee_id'=>['staff','staff_code']] as $key=>[$table,$code]) {
            if(empty($params[$key]))continue;
            $row=self::record($db,$table,$code,$params[$key]);
            if(!$row || (int)$row['school_id']!==$school) self::deny('Invalid '.$key,422);
            $params[$key]=(int)$row['id'];
            if($key==='student_id')self::studentScope($db,$user,(int)$row['id']);
        }
        foreach(['class_ids'=>['classes','class_code'],'subject_ids'=>['subjects','subject_code'],'teacher_ids'=>['teachers','teacher_code']] as $key=>[$table,$code]) {
            if(!isset($params[$key]))continue;
            if(!is_array($params[$key]))self::deny('Invalid '.$key,422);
            foreach($params[$key] as &$id){$row=self::record($db,$table,$code,$id);if(!$row || (int)$row['school_id']!==$school)self::deny('Invalid '.$key,422);$id=(int)$row['id'];}unset($id);
        }
        if($resource==='grades'&&isset($segments[2])){
            if(($segments[1]??'')==='student'){$row=self::record($db,'students','student_code',$segments[2]);if(!$row||(int)$row['school_id']!==$school)self::deny('Student not found',404);self::studentScope($db,$user,(int)$row['id']);}
            if(($segments[1]??'')==='class'){$row=self::record($db,'classes','class_code',$segments[2]);if(!$row||(int)$row['school_id']!==$school)self::deny('Class not found',404);self::classAccess($db,$user,(int)$row['id']);}
        }
        if(in_array($resource,['health-records','discipline','attendance','grades'],true) && in_array($user['role'],['student','parent'],true) && empty($params['student_id'])) {
            $q=$db->prepare($user['role']==='student'?'SELECT id FROM students WHERE user_id=?':'SELECT sp.student_id FROM student_parents sp JOIN parents p ON p.id=sp.parent_id WHERE p.user_id=?');$q->execute([$user['user_id']]);
            $ids=$q->fetchAll(PDO::FETCH_COLUMN);
            // Controllers use a single student filter. More children can be selected explicitly.
            $params['student_id']=$ids?(int)$ids[0]:-1;
        }
        foreach(['class_teacher_id'] as $key)if(!empty($params[$key])){$row=self::record($db,'teachers','teacher_code',$params[$key]);if(!$row || (int)$row['school_id']!==$school)self::deny('Invalid teacher',422);}
        if($resource==='users'){
            $roles=$params['roles']??[];if(isset($params['role_id']))$roles[]=$params['role_id'];
            foreach($roles as$roleId){$q=$db->prepare('SELECT role_name FROM roles WHERE id=?');$q->execute([$roleId]);$role=$q->fetchColumn();if(!$role||(!in_array($actorRole,['master','developer'],true)&&in_array($role,['master','developer','owner'],true)))self::deny('Role assignment denied',403);}
            if(($segments[2]??'')==='schools'&&isset($segments[3])){$target=self::record($db,'schools','school_code',$segments[3]);if(!$target||(int)$target['id']!==$school)self::deny('School access denied',403);}
        }
        if($user['role']==='teacher'&&$method!=='GET'&&!empty($params['class_id'])){$q=$db->prepare('SELECT tc.class_id FROM teacher_classes tc JOIN teachers t ON t.id=tc.teacher_id WHERE tc.class_id=? AND t.user_id=?');$q->execute([$params['class_id'],$user['user_id']]);if(!$q->fetch())self::deny('Class access denied',403);}
        if ($method !== 'GET' && getenv('ROSTER_IMPORT_ENABLED') === '1' && in_array($resource,['students','parents'],true)) {
            require_once __DIR__.'/../services/onboarding/RosterDirectoryAudit.php';
            RosterDirectoryAudit::write($db,$user,'directory.change_requested');
        }
    }
    public static function record(PDO $db,string $table,string $code,$id) {
        if(in_array($table,['users','rooms'],true)&&strlen((string)$id)===13){$q=$db->prepare("SELECT * FROM `{$table}` WHERE `{$code}`=?");$q->execute([$id]);if($row=$q->fetch())return $row;}
        $key=ctype_digit((string)$id)?'id':$code;$q=$db->prepare("SELECT * FROM `{$table}` WHERE `{$key}`=?");$q->execute([$id]);return $q->fetch();
    }
    public static function entityAccess(PDO $db,array $user,string $type,$id): void {
        $map=['student'=>['students','student_code'],'teacher'=>['teachers','teacher_code'],'parent'=>['parents','parent_code'],'staff'=>['staff','staff_code'],'driver'=>['drivers','drivers_code'],'class'=>['classes','class_code'],'assignment'=>['assignments','assignment_code'],'exam'=>['exams','exam_code'],'school'=>['schools','school_code'],'user'=>['users','user_code']];
        if(!isset($map[$type])||!ctype_digit((string)$id))self::deny('Invalid upload entity',422);
        $row=self::record($db,$map[$type][0],$map[$type][1],$id);
        if(!$row||(int)($type==='school'?$row['id']:$row['school_id'])!==(int)$user['school_id'])self::deny('Upload entity not found',404);
        if(in_array($user['role'],['admin','master','developer'],true))return;
        // Adding uploads.* to the driver role must not accidentally make the
        // role eligible for the student/class fallbacks below.
        if(($user['role']??'')==='driver'&&$type!=='driver')self::deny('Upload entity access denied',403);
        if($type==='student'){self::studentScope($db,$user,(int)$id);return;}
        if(in_array($type,['teacher','parent','staff','driver','user'],true)){if((int)($type==='user'?$row['id']:$row['user_id'])===(int)$user['user_id'])return;self::deny('Upload entity access denied',403);}
        $classId=$type==='class'?$row['id']:($row['class_id']??0);
        $q=$db->prepare($user['role']==='teacher'?'SELECT t.id FROM teachers t JOIN teacher_classes tc ON tc.teacher_id=t.id WHERE t.user_id=? AND tc.class_id=?':'SELECT id FROM students WHERE user_id=? AND class_id=?');$q->execute([$user['user_id'],$classId]);if(!$q->fetch())self::deny('Class upload access denied',403);
    }
    public static function studentScope(PDO $db,array $user,int $id): void {
        if(!$id || !in_array($user['role'],['student','parent','teacher'],true))return;
        if($user['role']==='student'){$sql='SELECT id FROM students WHERE id=? AND user_id=?';}
        elseif($user['role']==='parent'){$sql='SELECT sp.student_id FROM student_parents sp JOIN parents p ON p.id=sp.parent_id WHERE sp.student_id=? AND p.user_id=?';}
        else{$sql='SELECT s.id FROM students s JOIN teacher_classes tc ON tc.class_id=s.class_id JOIN teachers t ON t.id=tc.teacher_id WHERE s.id=? AND t.user_id=?';}
        $q=$db->prepare($sql);$q->execute([$id,$user['user_id']]);if(!$q->fetch())self::deny('Student access denied',403);
    }
    public static function classAccess(PDO $db,array $user,int $id): void {
        if(!$id||!in_array($user['role'],['student','parent','teacher'],true))return;
        $sql=$user['role']==='teacher'?'SELECT t.id FROM teachers t JOIN teacher_classes tc ON tc.teacher_id=t.id WHERE t.user_id=? AND tc.class_id=?':($user['role']==='parent'?'SELECT s.id FROM students s JOIN student_parents sp ON sp.student_id=s.id JOIN parents p ON p.id=sp.parent_id WHERE p.user_id=? AND s.class_id=?':'SELECT id FROM students WHERE user_id=? AND class_id=?');
        $q=$db->prepare($sql);$q->execute([$user['user_id'],$id]);if(!$q->fetch())self::deny('Class access denied',403);
    }
    public static function deny(string $message,int $status): void {http_response_code($status);header('Content-Type: application/json');echo json_encode(['success'=>false,'message'=>$message,'data'=>null]);exit;}
}
