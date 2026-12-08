<?php
declare(strict_types=1);

/** Add only synthetic records to one verified school. Never reset or update existing data. */
function seedAcademixySchool(PDO $db, string $email, string $schoolCode, bool $expanded = false): array
{
    $db->beginTransaction();
    try {
        $query = $db->prepare("SELECT s.id, s.school_type, DATE(s.created_at) AS started, u.id AS actor_id FROM schools s
            JOIN users u ON u.school_id=s.id WHERE BINARY s.school_code=? AND s.status='active'
            AND BINARY LOWER(u.email)=? AND u.status='active' AND u.email_verified_at IS NOT NULL
            AND u.identity_issuer='https://auth.ieosuia.com' AND COALESCE(u.identity_subject,'')<>''
            AND EXISTS (SELECT 1 FROM user_roles ur JOIN roles r ON r.id=ur.role_id
                WHERE ur.user_id=u.id AND r.role_name IN ('owner','admin'))
            FOR UPDATE");
        $query->execute([$schoolCode,$email]);
        $school = $query->fetch(PDO::FETCH_ASSOC);
        if (!$school || $query->fetch()) throw new RuntimeException('school_admin_binding_unverified');
        $schoolId = (int)$school['id'];
        $actorId = (int)$school['actor_id'];
        $metadata = $db->query("SELECT table_name,column_name FROM information_schema.columns WHERE table_schema=DATABASE()");
        $columns = [];
        foreach ($metadata->fetchAll(PDO::FETCH_NUM) as [$table,$column]) $columns[$table][$column] = true;
        $code = static fn(string $label): string => substr(hash('sha256','academixy-school-demo-v1|'.$schoolCode.'|'.$label),0,13);
        $counts = [];
        $add = static function (string $table,array $key,array $fields) use ($db,$schoolId,$columns,$code,&$counts): int {
            if (isset($columns[$table]['school_id'])) $key = ['school_id'=>$schoolId] + $key;
            $where = implode(' AND ',array_map(static fn(string $name): string => $name.'=?',array_keys($key)));
            $find = $db->prepare("SELECT id FROM $table WHERE $where LIMIT 2");
            $find->execute(array_values($key));
            $match = $find->fetchAll(PDO::FETCH_COLUMN);
            if (count($match)>1) throw new RuntimeException('ambiguous_seed_key');
            if ($match) return (int)$match[0];
            $fields = $key + $fields;
            $legacyCode = ['classes'=>'class_code','subjects'=>'subject_code','teachers'=>'teacher_code',
                'students'=>'student_code','attendance'=>'attendance_code','message_templates'=>'template_code',
                'parents'=>'parent_code','staff'=>'staff_code','tasks'=>'task_code','exams'=>'exam_code','grades'=>'grade_code',
                'assignments'=>'assignment_code','timetables'=>'timetable_code','events'=>'event_code','alumni'=>'alumni_code',
                'library_books'=>'book_code','admissions'=>'admission_code','health_records'=>'health_code',
                'discipline_records'=>'discipline_code'][$table] ?? null;
            if ($legacyCode && isset($columns[$table][$legacyCode])) $fields[$legacyCode]=$code($table.'|'.json_encode($key,JSON_THROW_ON_ERROR));
            $names = implode(',',array_keys($fields));
            $values = implode(',',array_fill(0,count($fields),'?'));
            $db->prepare("INSERT INTO $table ($names) VALUES ($values)")->execute(array_values($fields));
            $counts[$table] = ($counts[$table] ?? 0)+1;
            return (int)$db->lastInsertId();
        };
        $grade = match($school['school_type']) {'high_school'=>'8','college','university'=>'Year 1',default=>'6'};
        $today = new DateTimeImmutable($school['started'],new DateTimeZone('Africa/Johannesburg'));
        $start = $today->format('Y').'-01-01';
        $attended = $today->modify('last weekday')->format('Y-m-d');
        foreach (['Literacy','Mathematics'] as $index=>$subject) {
            $add('subjects',['code'=>'DEMO-'.($index+1).'-'.substr($schoolCode,0,8)],
                ['name'=>'Demo '.$subject,'description'=>'Synthetic sample subject','status'=>'active']);
            $teacher = $add('teachers',['employee_id'=>"DEMO-$schoolCode-T$index"],
                ['first_name'=>['Ari','Tessa'][$index],'last_name'=>'Demo','specialization'=>$subject,'hire_date'=>$start,'status'=>'active']);
            $class = $add('classes',['name'=>'Demo Class '.($index+1),'academic_year'=>$today->format('Y')],
                ['grade'=>$grade,'section'=>['A','B'][$index],'capacity'=>24,'class_teacher_id'=>$teacher,'status'=>'active']);
            foreach (['Alex','Sam','Jordan'] as $number=>$firstName) {
                $student=$add('students',['student_id'=>"DEMO-$schoolCode-S$index$number"],['first_name'=>$firstName,
                    'last_name'=>'Demo '.($index+1),'grade'=>$grade,'class_id'=>$class,'admission_date'=>$start,'status'=>'active']);
                $add('attendance',['student_id'=>$student,'date'=>$attended],['class_id'=>$class,
                    'status'=>['present','present','late'][$number],'marked_by'=>$actorId,'remarks'=>'Synthetic demo record']);
            }
        }
        $add('opportunities',['opportunity_code'=>$code('workshop')],['title'=>'Demo study skills workshop','category'=>'workshop',
            'description'=>'Synthetic example. This draft can be edited to try the Opportunities workflow.',
            'audience_roles'=>'["student","parent"]','status'=>'draft','created_by'=>$actorId]);
        foreach (['sms','email'] as $type) {
            $add('message_templates',['name'=>'Demo '.strtoupper($type).' reminder'],['type'=>$type,'category'=>'General',
                'subject'=>$type==='email'?'Demo school reminder':null,'content'=>'Hello {student_name}, this is a sample reminder.',
                'variables'=>'["student_name"]','is_active'=>0,'created_by'=>$actorId]);
        }
        if ($expanded) {
            $year = $today->format('Y');
            $future = $today->modify('+30 days')->format('Y-m-d');
            $add('rooms',['name'=>'Demo Learning Lab'],['building'=>'Demo Campus','room_type'=>'lab','capacity'=>24]);
            $add('fee_structures',['name'=>'Demo classroom materials'],[
                'description'=>'Fictional, inactive fee for testing','amount'=>'25.00','frequency'=>'once',
                'is_mandatory'=>0,'status'=>'inactive']);
            foreach (['email','sms'] as $channel) {
                $add('campaigns',['name'=>'Demo '.strtoupper($channel).' draft'],[
                    'campaign_type'=>$channel,'subject'=>'Demo school update',
                    'message'=>'Synthetic preview. This draft has no recipients.','status'=>'draft','created_by'=>$actorId]);
            }
            $add('contacts',['email'=>"contact-$schoolCode@example.invalid"],[
                'first_name'=>'Demo','last_name'=>'Contact','contact_type'=>'external',
                'is_opted_out'=>1,'opted_out_reason'=>'Synthetic test contact','created_by'=>$actorId]);
            $add('notifications',['user_id'=>$actorId,'title'=>'Demo school data is ready'],[
                'type'=>'info','message'=>'Use the fictional Demo records to try school workflows.']);
            $staff = $add('staff',['employee_id'=>"DEMO-$schoolCode-OPS"],[
                'first_name'=>'Demo','last_name'=>'Coordinator','department'=>'Operations','position'=>'Campus coordinator']);
            $route = $add('transport_routes',['route_code'=>$code('demo-route')],[
                'route_name'=>'Demo Campus Loop','description'=>'Fictional route for testing','distance_km'=>'8.50']);
            $vehicle = $add('transport_vehicles',['vehicle_code'=>$code('demo-vehicle')],[
                'route_id'=>$route,'vehicle_number'=>'DEMO BUS 01','vehicle_type'=>'bus','capacity'=>30]);
            foreach (['pending','in_progress','completed'] as $status) {
                $add('tasks',['title'=>"Demo campus checklist ($status)"],[
                    'assignee_id'=>$staff,'status'=>$status,'created_by'=>$actorId,'due_date'=>$future]);
            }
            foreach (['academic','sports','meeting'] as $type) {
                $add('events',['title'=>'Demo '.ucfirst($type).' Day'],[
                    'event_type'=>$type,'start_date'=>$future,'is_public'=>0,'created_by'=>$actorId]);
            }
            foreach (['pending','under_review','interview_scheduled','accepted','rejected','waitlisted'] as $index=>$status) {
                $add('admissions',['application_number'=>"DEMO-$schoolCode-A$index"],[
                    'first_name'=>'Demo Applicant '.($index+1),'last_name'=>'Fixture','grade_applying'=>$grade,
                    'academic_year'=>$year,'status'=>$status]);
            }
            $books = [];
            foreach (['Science','Fiction','History','Technology'] as $index=>$category) {
                $books[] = $add('library_books',['title'=>"Demo $category Reader"],[
                    'author'=>'Academixy Fixtures','category'=>$category,'location'=>'Demo Shelf '.($index+1),
                    'total_copies'=>5,'available_copies'=>5]);
            }
            $add('alumni',['email'=>"alumni-$schoolCode@example.invalid"],[
                'first_name'=>'Demo','last_name'=>'Graduate','graduation_year'=>(int)$year-1,'newsletter_subscribed'=>0]);
            foreach (['Literacy','Mathematics','Science','Technology'] as $index=>$name) {
                $teacher = $add('teachers',['employee_id'=>"DEMO-$schoolCode-T$index"],[
                    'first_name'=>'Demo','last_name'=>$name,'specialization'=>$name,'hire_date'=>$start]);
                $class = $add('classes',['name'=>'Demo Class '.($index+1),'academic_year'=>$year],[
                    'grade'=>$grade,'section'=>chr(65+$index),'capacity'=>24,'class_teacher_id'=>$teacher]);
                $subject = $add('subjects',['code'=>'DEMO-'.($index+1).'-'.substr($schoolCode,0,8)],['name'=>"Demo $name"]);
                $add('teacher_classes',['teacher_id'=>$teacher,'class_id'=>$class,'subject_id'=>$subject],[]);
                $add('teacher_subjects',['teacher_id'=>$teacher,'subject_id'=>$subject],[]);
                $add('timetables',['class_id'=>$class,'subject_id'=>$subject,'day_of_week'=>'monday','start_time'=>'09:00:00'],[
                    'teacher_id'=>$teacher,'end_time'=>'09:45:00','room'=>'Demo '.($index+1),'academic_year'=>$year]);
                $exam = $add('exams',['class_id'=>$class,'subject_id'=>$subject,'name'=>"Demo $name Checkpoint"],[
                    'exam_type'=>'class_test','date'=>$attended,'total_marks'=>100,'academic_year'=>$year,'status'=>'completed',
                    'created_by'=>$actorId]);
                foreach (['draft','published'] as $status) {
                    $add('assignments',['class_id'=>$class,'title'=>"Demo $name worksheet ($status)"],[
                        'subject_id'=>$subject,'teacher_id'=>$teacher,'due_date'=>$future,'total_marks'=>100,
                        'academic_year'=>$year,'status'=>$status]);
                }
                $guardian = $add('parents',['parent_id'=>"DEMO-$schoolCode-P$index"],[
                    'first_name'=>'Demo Guardian '.($index+1),'last_name'=>'Fixture']);
                for ($i=0;$i<12;$i++) {
                    $student = $add('students',['student_id'=>"DEMO-$schoolCode-S$index$i"],[
                        'first_name'=>'Demo Learner '.($i+1),'last_name'=>'Fixture','class_id'=>$class,'grade'=>$grade,
                        'admission_date'=>$start]);
                    $marks = 62 + ($i*3)%36;
                    $add('grades',['student_id'=>$student,'exam_id'=>$exam],[
                        'class_id'=>$class,'subject_id'=>$subject,'marks_obtained'=>$marks,'percentage'=>$marks,
                        'academic_year'=>$year,'graded_by'=>$actorId]);
                    for ($offset=0;$offset<5;$offset++) {
                        $add('attendance',['student_id'=>$student,'date'=>(new DateTimeImmutable($attended))->modify("-$offset weekdays")->format('Y-m-d')],[
                            'class_id'=>$class,'status'=>['present','present','late','absent'][($offset+$i)%4],'marked_by'=>$actorId]);
                    }
                    if ($i<3) {
                        $add('student_parents',['student_id'=>$student,'parent_id'=>$guardian],[
                            'relation'=>'guardian','is_primary'=>1,'financial_responsible'=>1]);
                        $add('transport_assignments',['student_id'=>$student,'route_id'=>$route],[
                            'vehicle_id'=>$vehicle,'pickup_point'=>'Demo Main Gate','start_date'=>$start,'fee_applicable'=>0]);
                    }
                    if ($i===0) {
                        $add('library_issues',['book_id'=>$books[$index],'student_id'=>$student],[
                            'borrower_type'=>'student','issue_date'=>$attended,'due_date'=>$future,
                            'return_date'=>$attended,'status'=>'returned','issued_by'=>$actorId]);
                        $add('health_records',['student_id'=>$student,'record_date'=>$attended,'record_type'=>'checkup'],[
                            'description'=>'Synthetic routine checkup','recorded_by'=>$actorId,'is_confidential'=>1]);
                        $add('discipline_records',['student_id'=>$student,'incident_date'=>$attended,'category'=>'Demo follow-up'],[
                            'incident_type'=>'minor','description'=>'Synthetic example for review','reported_by'=>$actorId,'status'=>'open']);
                        $invoice = $add('invoices',['invoice_number'=>"DEMO-$schoolCode-I$index"],[
                            'student_id'=>$student,'parent_id'=>$guardian,'due_date'=>$future,'subtotal'=>'25.00',
                            'vat_rate'=>'0.00','total_amount'=>'25.00','balance'=>'25.00','status'=>'draft','created_by'=>$actorId]);
                        $add('invoice_items',['invoice_id'=>$invoice,'description'=>'Demo classroom materials'],[
                            'quantity'=>1,'unit_price'=>'25.00','amount'=>'25.00']);
                    }
                }
            }
        }
        $db->commit();
        return ['status'=>'SCHOOL_DEMO_SEED_VERIFIED','school_code'=>$schoolCode,'inserted'=>$counts];
    } catch (Throwable $error) {
        if ($db->inTransaction()) $db->rollBack();
        throw $error;
    }
}

if (PHP_SAPI === 'cli' && realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    $private = '/home/sxndfomx/academixy-private-config';
    $api = '/home/sxndfomx/public_html/api';
    try {
        if (realpath(__DIR__)!==$private || (fileperms($private)&0077)!==0 || realpath($api)!==$api
            || realpath($private.'/api.env')!==$private.'/api.env' || (fileperms($private.'/api.env')&0077)!==0
            || ($argv[1]??'')!=='cdb8e45382e08') throw new RuntimeException('wrong_scope');
        $pointer=$api.'/config/environment.path';
        if (is_link($pointer) || (is_file($pointer) && trim((string)file_get_contents($pointer))!==$private.'/api.env')) {
            throw new RuntimeException('invalid_environment_pointer');
        }
        foreach (array_keys(getenv()) as $key) {
            if (preg_match('/\A(?:APP_|ACADEMIXY_|DB_|AUTH_)/',$key)) putenv($key);
        }
        putenv('APP_ENV=production');
        require $api.'/config/db.php';
        if (getenv('APP_ENV')!=='production' || getenv('AUTH_ISSUER')!=='https://auth.ieosuia.com' ||
            !in_array(getenv('DB_HOST'),['localhost','127.0.0.1'],true)) throw new RuntimeException('not_production_loopback');
        echo json_encode(seedAcademixySchool(getDB(),'vendaboy.lm@gmail.com',$argv[1],true),JSON_THROW_ON_ERROR).PHP_EOL;
    } catch (Throwable $error) {
        echo json_encode(['status'=>'SCHOOL_DEMO_SEED_STOPPED','error_type'=>get_class($error),
            'error_code'=>(string)$error->getCode()],JSON_THROW_ON_ERROR).PHP_EOL;
        exit(1);
    }
}
