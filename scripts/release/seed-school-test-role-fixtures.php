<?php
declare(strict_types=1);

/** Insert-only fixtures for the verified IEOSUIA test school. The caller owns the transaction. */
function seedAcademixyRoleFixtures(PDO $db, int $school, int $owner, array $profiles): array
{
    if (!$db->inTransaction()) throw new LogicException('A scoped transaction is required.');
    $schoolCode = 'cdb8e45382e08';
    $roles = ['owner','master','admin','developer','teacher','staff','driver','student','parent'];
    $query = $db->prepare("SELECT school_type FROM schools WHERE id=? AND BINARY school_code=? AND status='active' FOR UPDATE");
    $query->execute([$school,$schoolCode]);
    $type = $query->fetchColumn();
    if ($type === false || count($profiles) !== count($roles)) throw new RuntimeException('Wrong test-school scope.');
    $account = $db->prepare("SELECT u.id FROM users u JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
        WHERE u.school_id=? AND BINARY u.user_code=? AND BINARY u.email=? AND BINARY r.role_name=?
          AND u.status='active' AND BINARY u.password='!qa-disabled!' AND u.email_verified_at IS NULL
          AND u.identity_issuer IS NULL AND u.identity_subject IS NULL
          AND NOT EXISTS (SELECT 1 FROM user_school_access m WHERE m.user_id=u.id AND m.school_id<>u.school_id) FOR UPDATE");
    $users = [];
    foreach ($roles as $role) {
        $key = $profiles[$role] ?? null;
        if (!is_string($key) || !preg_match('/\A[A-Za-z0-9]{13}\z/', $key)) {
            throw new RuntimeException('Missing verified test-role binding.');
        }
        $account->execute([$school,$key,"qa-$role@academixy.invalid",$role]);
        $ids = $account->fetchAll(PDO::FETCH_COLUMN);
        if (count($ids) !== 1 || (int)$ids[0] === $owner) throw new RuntimeException('Unexpected test-role binding.');
        $users[$role] = (int)$ids[0];
    }
    if (count(array_unique($users)) !== count($roles)) throw new RuntimeException('Test profiles must be distinct.');

    $columns = [];
    $metadata = $db->query('SELECT table_name,column_name FROM information_schema.columns WHERE table_schema=DATABASE()');
    foreach ($metadata->fetchAll(PDO::FETCH_NUM) as [$table,$column]) $columns[$table][$column] = true;
    $code = static fn(string $kind, int $length = 13): string => substr(hash('sha256',"academixy-qa-profiles-v1|$schoolCode|$kind"),0,$length);
    $inserted = [];
    $save = static function (string $table, array $key, array $values, string $identity = 'id') use ($db,$school,$columns,&$inserted): string {
        if (isset($columns[$table]['school_id'])) $key = ['school_id'=>$school] + $key;
        $where = implode(' AND ', array_map(static fn(string $name): string => "$name=?", array_keys($key)));
        $query = $db->prepare("SELECT $identity FROM $table WHERE $where LIMIT 2");
        $query->execute(array_values($key));
        $found = $query->fetchAll(PDO::FETCH_COLUMN);
        if (count($found) > 1) throw new RuntimeException("Duplicate fixture key for $table.");
        if ($found) return (string)$found[0];
        $data = $key + $values;
        $names = implode(',', array_keys($data));
        $parameters = implode(',', array_fill(0,count($data),'?'));
        $db->prepare("INSERT INTO $table ($names) VALUES ($parameters)")->execute(array_values($data));
        $inserted[$table] = ($inserted[$table] ?? 0)+1;
        return $identity === 'id' ? $db->lastInsertId() : (string)$data[$identity];
    };
    $person = static function (string $table,string $role,array $values) use ($db,$school,$users,$save): int {
        $lookup = $db->prepare("SELECT id,school_id FROM $table WHERE user_id=? LIMIT 2");
        $lookup->execute([$users[$role]]);
        $rows = $lookup->fetchAll(PDO::FETCH_ASSOC);
        if (!$rows) return (int)$save($table,['user_id'=>$users[$role]],$values);
        if (count($rows) !== 1 || (int)$rows[0]['school_id'] !== $school) {
            throw new RuntimeException("Unexpected existing $role profile scope.");
        }
        return (int)$rows[0]['id'];
    };
    $today = new DateTimeImmutable('today',new DateTimeZone('Africa/Johannesburg'));
    $grade = match($type) {'high_school'=>'8','college','university'=>'Year 1',default=>'6'};
    $prefix = "QA-ROLE-$schoolCode";
    $teacher = $person('teachers','teacher',['teacher_code'=>$code('teacher'),'employee_id'=>"$prefix-T",
        'first_name'=>'Taylor','last_name'=>'QA Teacher','specialization'=>'Literacy','status'=>'active']);
    $staff = $person('staff','staff',['staff_code'=>$code('staff'),'employee_id'=>"$prefix-F",
        'first_name'=>'Avery','last_name'=>'QA Staff','department'=>'Operations','position'=>'Campus coordinator','status'=>'active']);
    $parent = $person('parents','parent',['parent_code'=>$code('parent'),'parent_id'=>"$prefix-P",
        'first_name'=>'Morgan','last_name'=>'QA Guardian','status'=>'active']);
    $class = (int)$save('classes',['class_code'=>$code('class')],['name'=>'QA Role Test Class',
        'grade'=>$grade,'academic_year'=>$today->format('Y'),'capacity'=>24,'class_teacher_id'=>$teacher,'status'=>'active']);
    $query = $db->prepare('SELECT created_at FROM classes WHERE id=? AND school_id=?');
    $query->execute([$class,$school]);
    $anchor = new DateTimeImmutable((string)$query->fetchColumn(), $today->getTimezone());
    $year = $anchor->format('Y');
    $past = $anchor->modify('last weekday')->format('Y-m-d');
    $future = $anchor->modify('+21 days')->format('Y-m-d');
    $student = $person('students','student',['student_code'=>$code('student'),'student_id'=>"$prefix-S1",
        'first_name'=>'Riley','last_name'=>'QA Learner','class_id'=>$class,'grade'=>$grade,'status'=>'active','admission_date'=>$past]);
    $sibling = (int)$save('students',['student_code'=>$code('sibling')],['student_id'=>"$prefix-S2",
        'first_name'=>'Casey','last_name'=>'QA Learner','class_id'=>$class,'grade'=>$grade,'status'=>'active','admission_date'=>$past]);
    foreach ([$student,$sibling] as $child) {
        $save('student_parents',['student_id'=>$child,'parent_id'=>$parent],['relation'=>'guardian','is_primary'=>1]);
    }
    $subject = (int)$save('subjects',['subject_code'=>$code('subject')],['name'=>'QA Literacy','code'=>$code('subject-short',10),'status'=>'active']);
    $save('teacher_classes',['teacher_id'=>$teacher,'class_id'=>$class,'subject_id'=>$subject],[]);
    $save('teacher_subjects',['teacher_id'=>$teacher,'subject_id'=>$subject],[]);
    $save('timetables',['timetable_code'=>$code('timetable')],['class_id'=>$class,'subject_id'=>$subject,'teacher_id'=>$teacher,
        'day_of_week'=>'monday','start_time'=>'08:30:00','end_time'=>'09:10:00','academic_year'=>$year]);
    $exam = (int)$save('exams',['exam_code'=>$code('exam')],['name'=>'QA Literacy Checkpoint','class_id'=>$class,
        'subject_id'=>$subject,'exam_type'=>'class_test','total_marks'=>100,'date'=>$past,'academic_year'=>$year,'status'=>'completed','created_by'=>$owner]);
    foreach (['draft','published'] as $status) {
        $save('assignments',['assignment_code'=>$code("assignment-$status")],['class_id'=>$class,'subject_id'=>$subject,
            'teacher_id'=>$teacher,'title'=>"QA reading exercise ($status)",'description'=>'Fictional exercise for role testing.',
            'due_date'=>$future,'total_marks'=>20,'academic_year'=>$year,'status'=>$status]);
    }
    foreach ([$student,$sibling] as $index=>$child) {
        $marks = 74 + 8*$index;
        $save('grades',['grade_code'=>$code("grade-$index")],['student_id'=>$child,'exam_id'=>$exam,'class_id'=>$class,
            'subject_id'=>$subject,'marks_obtained'=>$marks,'percentage'=>$marks,'academic_year'=>$year,'graded_by'=>$users['teacher']]);
        foreach (['present','late','absent'] as $day=>$status) {
            $date = (new DateTimeImmutable($past,$today->getTimezone()))->modify("-$day weekdays")->format('Y-m-d');
            $save('attendance',['student_id'=>$child,'date'=>$date],['attendance_code'=>$code("attendance-$index-$day"),
                'class_id'=>$class,'status'=>$status,'marked_by'=>$users['teacher'],'remarks'=>'Fictional role test record']);
        }
    }
    foreach (['pending','in_progress','completed'] as $status) {
        $values=['assignee_id'=>$staff,'status'=>$status,'priority'=>'medium','due_date'=>$future,'created_by'=>$owner,
            'description'=>'Fictional task linked to the staff test profile.'];
        if (isset($columns['tasks']['task_code'])) $values['task_code']=$code("task-$status");
        $save('tasks',['title'=>"QA role checklist ($status)"],$values);
    }
    $route = (int)$save('transport_routes',['route_code'=>$code('route')],['route_name'=>'QA Role Shuttle',
        'description'=>'Fictional shuttle for the driver and learner previews','distance_km'=>'7.20','status'=>'active',
        'pickup_points'=>'["QA North Gate","QA Library Stop"]']);
    $vehicle = (int)$save('transport_vehicles',['vehicle_code'=>$code('vehicle')],['vehicle_number'=>'QA ROLE BUS','route_id'=>$route,
        'vehicle_type'=>'bus','capacity'=>20,'gps_enabled'=>0,'status'=>'active']);
    $driverFields = ['vehicle_id'=>$vehicle,'license_number'=>"$prefix-D",'license_expiry_date'=>$anchor->modify('+1 year')->format('Y-m-d'),
        'emergency_contact_name'=>'Fictional emergency contact','emergency_contact_phone'=>'0000000000','employment_status'=>'active'];
    if (isset($columns['drivers']['driver_code'])) $driverFields['driver_code']=$code('driver');
    $driver = $person('drivers','driver',$driverFields);
    foreach ([$student,$sibling] as $index=>$child) {
        $save('transport_assignments',['student_id'=>$child,'route_id'=>$route],['vehicle_id'=>$vehicle,
            'pickup_point'=>['QA North Gate','QA Library Stop'][$index],'pickup_time'=>'07:15:00','drop_time'=>'15:00:00',
            'start_date'=>$past,'fee_applicable'=>0,'status'=>'active']);
    }
    foreach ([0,1,2] as $offset) {
        $date = $anchor->modify("+$offset days");
        $save('transport_schedules',['route_id'=>$route,'driver_id'=>$driver,'schedule_date'=>$date->format('Y-m-d')],
            ['vehicle_id'=>$vehicle,'day_of_week'=>strtolower($date->format('l')),'is_recurring'=>0,
                'start_time'=>'07:15:00','end_time'=>'08:00:00','status'=>'scheduled','notes'=>'Fictional trip']);
    }
    $book = (int)$save('library_books',['book_code'=>$code('book')],['title'=>'QA Reading Workshop Guide',
        'author'=>'Academixy Test Fixtures','category'=>'Education','total_copies'=>3,'available_copies'=>3]);
    $save('library_issues',['book_id'=>$book,'student_id'=>$student],['borrower_type'=>'student','issue_date'=>$past,
        'due_date'=>$future,'return_date'=>$past,'status'=>'returned','issued_by'=>$owner]);

    $group = (int)$save('contact_groups',['name'=>'QA Role Inbox Recipients','group_type'=>'custom'],
        ['description'=>'Synthetic parent and student profiles only','created_by'=>$owner,'member_count'=>2]);
    foreach (['parent'=>$parent,'student'=>$student] as $role=>$sourceId) {
        $contact = (int)$save('contacts',['source_type'=>$role,'source_id'=>$sourceId],['user_id'=>$users[$role],
            'first_name'=>'QA','last_name'=>ucfirst($role),'contact_type'=>$role,'source_active'=>1,
            'is_opted_out'=>1,'opted_out_reason'=>'Synthetic inbox fixture; no delivery']);
        $save('contact_group_members',['group_id'=>$group,'contact_id'=>$contact],[]);
    }
    $save('school_announcements',['notice_code'=>$code('notice-released',32)],['author_id'=>$owner,'audience'=>'group',
        'group_id'=>$group,'audience_label'=>'QA Role Inbox Recipients','title'=>'QA family reading morning',
        'details'=>'Fictional in-app announcement for the linked parent and learner. No message was sent.'],'notice_code');
    $save('school_announcements',['notice_code'=>$code('notice-scheduled',32)],['author_id'=>$owner,'audience'=>'group',
        'group_id'=>$group,'audience_label'=>'QA Role Inbox Recipients','title'=>'QA scheduled family update',
        'details'=>'Fictional notice testing scheduling.','scheduled_at'=>$anchor->modify('+30 days')->format('Y-m-d H:i:s')],'notice_code');
    $save('guardian_requests',['request_code'=>$code('absence',32)],['student_id'=>$student,'parent_id'=>$parent,'requested_by'=>$users['parent'],
        'kind'=>'absence','absence_date'=>$past,'note'=>'Fictional absence example for the role test.','status'=>'pending'],'request_code');
    $save('guardian_requests',['request_code'=>$code('contact-request',32)],['student_id'=>$sibling,'parent_id'=>$parent,'requested_by'=>$users['parent'],
        'kind'=>'contact','note'=>'Fictional declined contact update; no profile was changed.','proposed_email'=>'qa-contact@example.invalid',
        'status'=>'declined','reviewed_by'=>$owner,'reviewed_at'=>$past.' 10:00:00','review_note'=>'Synthetic review example'],'request_code');
    return ['inserted'=>$inserted,'profiles'=>count($users),'linked'=>['parent'=>1,'student'=>1,'staff'=>1,'teacher'=>1,'driver'=>1],
        'guardian_children'=>2,'transport_schedules'=>3,'school_code'=>$schoolCode];
}

