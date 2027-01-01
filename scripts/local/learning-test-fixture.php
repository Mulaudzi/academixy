<?php
if (PHP_SAPI !== 'cli' || getenv('APP_ENV') !== 'local') exit(1);
require __DIR__.'/../../api/config/db.php';
require __DIR__.'/../../api/middleware/AuthMiddleware.php';
require __DIR__.'/../../api/database/CanonicalMigrator.php';
$db = getDB();
if ($db->query('SELECT DATABASE()')->fetchColumn() !== 'academixy_local_learning' || CanonicalMigrator::tables($db)) exit(2);
$priorCount = 0;
if (in_array('--upgrade-ledger',$argv,true)) {
    $ledger = json_decode(getenv('ACADEMIXY_TEST_PRIOR_LEDGER'),true,512,JSON_THROW_ON_ERROR);
    $prior = CanonicalMigrator::manifest();
    $prior['migrations'] = array_values(array_filter($prior['migrations'],
        fn($m) => ($ledger[$m['version']] ?? null) === $m['sha256']));
    $priorCount = count($prior['migrations']);
    if (!$priorCount || $priorCount !== count($ledger)) exit(3);
    $applied = CanonicalMigrator::apply($db,$prior)['migrations'];
    if (array_column($applied,'status') !== array_fill(0,$priorCount,'APPLIED')) exit(3);
} elseif (in_array('--upgrade-last',$argv,true)) {
    $prior = CanonicalMigrator::manifest();
    $last = array_pop($prior['migrations']);
    if (!in_array($last['version'] ?? null, ['20261130_learning_classrooms','20261202_school_class_notices','20261202_school_notice_lifecycle','20261202_school_announcement_targeting','20261203_school_announcement_delivery','20261203_guardian_requests','20261204_school_governance','20261223_guardian_request_categories','20261226_academic_workspace','20261228_driver_trips','20261228_module_guides','20261228_module_materials','20261229_academic_periods','20261229_timetable_digest','20261230_announcement_replies','20261231_school_care_and_messages','20261231_health_vault','20270101_teacher_contact_cards','20270105_teacher_release','20270106_school_operations','20270107_school_join_links','20270108_work_and_meetings','20270109_task_evidence','20270110_school_communications','20270111_school_credit_requests','20270112_material_receipts','20270113_assessment_feedback','20270114_family_planner','20270115_employment_documents','20270116_school_access_pause','20270117_directory_records','20270118_position_permissions','20270119_school_join_appointments','20270120_school_billing_setup','20270121_school_senders_and_invites'], true)) exit(3);
    $applied = CanonicalMigrator::apply($db,$prior)['migrations'];
    $priorCount = count($prior['migrations']);
    if (array_column($applied,'status') !== array_fill(0,$priorCount,'APPLIED')) exit(3);
}
// Rehearse an existing school's prior directory, approval, release and owner choices.
$preserved = isset($ledger['20270105_teacher_release']) && !isset($ledger['20270106_school_operations']) && in_array('--school-onboarding-only',$argv,true);
if ($preserved) {
    $existing=insert($db,'INSERT INTO schools(name,code,school_code,email) VALUES (?,?,?,?)',
        ['Existing synthetic school','PREVIOUS','OldAcademy001','oldschool@fiction.invalid']);
    $existingDriver=insert($db,"INSERT INTO users(first_name,last_name,user_code,email,password,school_id,status) VALUES ('Prior','Driver','OldDriver0001','prior@fiction.invalid','!invalid!',?,'active')",[$existing]);
    $existingLearner=insert($db,"INSERT INTO users(first_name,last_name,user_code,email,password,school_id,status) VALUES ('Prior','Pupil','OldLearner001','pupil@fiction.invalid','!invalid!',?,'active')",[$existing]);
    insert($db,"INSERT INTO drivers(user_id,school_id,license_number,license_class,license_expiry_date,emergency_contact_name,emergency_contact_phone,employment_date,years_experience) VALUES (?,?,'OLD-EXAMPLE-0001','C','2035-01-01','Example','0000000000','2022-01-01',8)",[$existingDriver,$existing]);
    $oldGroup=insert($db,"INSERT INTO classes(school_id,name,class_code) VALUES (?,'Pre-existing','OldClass00001')",[$existing]);
    $oldSubject=insert($db,"INSERT INTO subjects(school_id,name,subject_code) VALUES (?,'Mathematics','OldMaths00001')",[$existing]);
    $oldStudent=insert($db,"INSERT INTO students(user_id,school_id,first_name,last_name,class_id,student_code) VALUES (?,?,'Prior','Pupil',?,'PastPupil0001')",[$existingLearner,$existing,$oldGroup]);
    insert($db,"INSERT INTO grades(grade_code,school_id,class_id,subject_id,student_id,marks_obtained,percentage,graded_by,academic_year) VALUES ('OldGrade00001',?,?,?,?,85,85,?,2026)",[$existing,$oldGroup,$oldSubject,$oldStudent,$existingDriver]);
    $stored=['school_governance'=>['permissions_reviewed_at'=>'2026-12-30','policy_revision'=>str_repeat('b',32),'deletion_approver_role'=>'admin',
        'role_permissions'=>['teacher'=>['people'=>false],'staff'=>['communications'=>false]]],
        'governance_deletion_requests'=>[['id'=>'synthetic-approval','status'=>'approved','approver_role'=>'admin']]];
    foreach ($stored as $key=>$entry) insert($db,"INSERT INTO system_settings(school_id,setting_key,setting_value,setting_type) VALUES (?,?,?,'json')",[$existing,$key,json_encode($entry,JSON_THROW_ON_ERROR)]);
    $before=[];
    $snapshot=static function (string $table) use ($db,$existing):array {
        return $db->query("SELECT * FROM $table WHERE school_id=".(int)$existing." ORDER BY id")->fetchAll(PDO::FETCH_ASSOC);
    };
    foreach (['users','students','drivers','classes','subjects','grades','system_settings'] as $table) $before[$table]=$snapshot($table);
}
try {
    $first = CanonicalMigrator::apply($db)['migrations'];
} catch (RuntimeException $error) {
    if (str_starts_with($error->getMessage(),'Core schema drift')) {
        $tables = json_decode(file_get_contents(__DIR__.'/../../api/database/canonical-baseline.json'),true)['tables'];
        $diff = [];
        foreach (CanonicalMigrator::schema($db) as $name=>$hash) {
            if (($tables[$name]['sha256'] ?? null) === $hash) continue;
            $expected = explode("\n",$tables[$name]['ddl'] ?? '');
            $actual = explode("\n",CanonicalMigrator::definition($db,$name));
            $index = 0;
            while (isset($expected[$index],$actual[$index]) && $expected[$index] === $actual[$index]) $index++;
            $diff[$name] = [$expected[$index] ?? '',$actual[$index] ?? ''];
        }
        fwrite(STDERR,json_encode(array_slice($diff,0,5,true))."\n");
    }
    throw $error;
}
$replay = CanonicalMigrator::apply($db)['migrations'];
$expected = array_merge(array_fill(0,$priorCount,'ALREADY_APPLIED'),array_fill($priorCount ? 0 : count($first),$priorCount ? 1 : count($first),'APPLIED'));
if (isset($ledger)) {
    $expected = array_map(fn($entry) => isset($ledger[$entry['version']]) ? 'ALREADY_APPLIED' : 'APPLIED',
        CanonicalMigrator::manifest()['migrations']);
}
if (array_column($first,'status') !== $expected
    || array_column($replay,'status') !== array_fill(0,count($first),'ALREADY_APPLIED')) exit(3);

if ($preserved) {
    foreach ($before as $table=>$original) {
        $after=$snapshot($table);
        if (!$original || count($after)!==count($original)) throw new RuntimeException("Changed $table records");
        foreach ($original as $i=>$row) if (array_intersect_key($after[$i],$row)!==$row) throw new RuntimeException("Existing $table fields changed");
    }
    require_once __DIR__.'/../../api/services/SchoolGovernanceStore.php';
    $saved=SchoolGovernanceStore::config($existing);
    if ($saved['deletion_approver_role']!=='admin' || $saved['role_permissions']['teacher']['people'] || $saved['role_permissions']['staff']['communications']
        || SchoolGovernanceStore::requests($existing)!==$stored['governance_deletion_requests']) throw new RuntimeException('Owner settings or pending approval changed');
}
function insert(PDO $db, string $sql, array $params): int {
    $db->prepare($sql)->execute($params);
    return (int)$db->lastInsertId();
}
$school = insert($db, 'INSERT INTO schools (name,code,school_code,email) VALUES (?,?,?,?)',
    ['Synthetic IEOSUIA School','FIXTURE','cdb8e45382e08','office@learning.test']);
$outside = insert($db, 'INSERT INTO schools (name,code,school_code,email) VALUES (?,?,?,?)',
    ['Other Synthetic School','FIXTURE2','a0123456789ab','other@learning.test']);
$people = [
    'owner'=>['owner',$school,'Fixture Owner'],
    'facilitator'=>['admin',$school,'Fixture Admin'],
    'learner'=>['student',$school,'First Learner'],
    'peer'=>['student',$school,'Second Learner'],
    'outsider'=>['student',$outside,'Other Learner'],
    'fixtureMaster'=>['master',$school,'Fixture Master'],
    'fixtureDeveloper'=>['developer',$school,'Fixture Developer'],
    'fixtureStaff'=>['staff',$school,'Fixture Staff'],
    'fixtureDriver'=>['driver',$school,'Fixture Driver'],
];
if (in_array('--navigation', $argv, true)) {
    $people += [
        'navigationDeveloper'=>['developer',$school,'Fixture Developer'],
        'navigationStaff'=>['staff',$school,'Fixture Staff'],
        'navigationDriver'=>['driver',$school,'Fixture Driver'],
    ];
}
$schoolNotices = in_array('20261202_school_class_notices', array_column(CanonicalMigrator::manifest()['migrations'], 'version'), true);
$guardianRequests = in_array('20261203_guardian_requests', array_column(CanonicalMigrator::manifest()['migrations'], 'version'), true);

if ($schoolNotices || $guardianRequests) {
    $people += [
        'guardian'=>['parent',$school,'Fixture Guardian'],
        'unlinked'=>['parent',$school,'Unlinked Guardian'],
        'assignedTeacher'=>['teacher',$school,'Assigned Teacher'],
        'otherTeacher'=>['teacher',$school,'Unassigned Teacher'],
        'outsideAdmin'=>['admin',$outside,'Other Admin'],
    ];
}
$announcementTargeting = in_array('20261202_school_announcement_targeting', array_column(CanonicalMigrator::manifest()['migrations'], 'version'), true);
if ($announcementTargeting || $guardianRequests) {
    $people['groupLearner'] = ['student',$school,'Club Learner'];
    $people['groupGuardian'] = ['parent',$school,'Club Guardian'];
}
if ($guardianRequests) $people['outsideGuardian'] = ['parent',$outside,'Other School Guardian'];
$ids = $tokens = [];
$opsTest=in_array('--school-operations',$argv,true);
if ($opsTest) {
    require_once __DIR__.'/../../api/config/email.php';
    if (getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1' || getenv('MAIL_TRANSPORT')!=='disabled'
        || getenv('MESSAGING_MODULE_ENABLED')!=='false' || getenv('EMAIL_ENABLED')!=='false'
        || getenv('SCHOOL_INVITATIONS_EMAIL_ENABLED')!=='false' || academixyMailEnabled() || EmailService::isConfigured()) {
        throw new RuntimeException('The school fixture requires disabled delivery.');
    }
    // Exercise the decision alone without setting an outbound flag or creating a mailer.
    foreach (['disabled','log','',false,'SMTP','smtp'] as $transport) {
        foreach (['true','false',false] as $messaging) foreach (['true','false',false] as $email) {
            $expected=[$transport,$messaging,$email]===['smtp','true','true'];
            if (academixySmtpAllowed($transport,$messaging,$email)!==$expected) {
                throw new RuntimeException('Unexpected outbound mail decision.');
            }
        }
    }
}
$smallSchool=null;
if ($opsTest && in_array('--school-onboarding-only',$argv,true)) {
    $smallSchool=insert($db, "INSERT INTO schools(name,code,school_code,email,school_type) VALUES (?,?,?,?,?)",
        ['Synthetic Valley High','VHIGH','HighSchool001','office@small.invalid','high_school']);
    $people['smallOwner']=['owner',$smallSchool,'Valley Owner'];
    $people['smallTeacher']=['teacher',$smallSchool,'Valley Teacher'];
    $people['smallGuardian']=['parent',$smallSchool,'Valley Guardian'];
    $people['smallHR']=['staff',$smallSchool,'Valley HR'];
}
$schoolSms = $opsTest || in_array('--school-sms-preview', $argv, true);
$sampleAuditVersion = in_array('20261223_guardian_request_categories',
    array_column(CanonicalMigrator::manifest()['migrations'], 'version'), true);

if (in_array('--role-findings',$argv,true)) {
    $people['outsideDriver']=['driver',$outside,'Synthetic Driver'];
    foreach ([5,9] as $n) $people['grid'.$n]=['student',$school,'Schedule '.$n];
}
foreach ($people as $handle=>[$role,$schoolId,$name]) {
    $email = $handle === 'owner' ? 'admin@academy.test' : $handle.'@learning.test';
    $id = insert($db, "INSERT INTO users (first_name,last_name,email,password,user_code,school_id,status) VALUES (?,?,?,?,?,?,'active')",
        [$name,'Test',$email,password_hash(bin2hex(random_bytes(32)),PASSWORD_DEFAULT),substr(bin2hex(random_bytes(7)),0,13),$schoolId]);
    $db->prepare('INSERT INTO user_roles (user_id,role_id) SELECT ?,id FROM roles WHERE role_name=?')->execute([$id,$role]);
    $ids[$handle] = $id;
    if ($opsTest && in_array($handle,['facilitator','guardian','groupGuardian'],true)) {
        $db->prepare('UPDATE users SET phone=?,email_verified_at=NOW() WHERE id=?')->execute(['+12025550112',$id]);
    }
    $proof = ['issuer'=>'https://auth.fixture.test','sub'=>bin2hex(random_bytes(16))];
    if ($schoolSms) {
        $subject = $proof['sub'];
        $proof['sub'] = substr($subject,0,8).'-'.substr($subject,8,4).'-4'.substr($subject,13,3)
            .'-a'.substr($subject,17,3).'-'.substr($subject,20);
    }
    if (in_array($handle,['owner','facilitator'],true) || ($opsTest && in_array($handle,['assignedTeacher','smallOwner'],true))
        || (in_array('--workspace-improvements', $argv, true) && in_array($handle,['guardian','groupGuardian'],true))) {
        $db->prepare('UPDATE users SET identity_issuer=?,identity_subject=?,email_verified_at=NOW() WHERE id=?')
            ->execute([$proof['issuer'],$proof['sub'],$id]);
    }
    $tokens[$handle] = AuthMiddleware::generateToken($id,$email,$role,$schoolId,$proof);
    if ($handle === 'owner' && in_array('--write-test-roles', $argv, true)) {
        $tokens['testRoleRevocationOwner'] = AuthMiddleware::generateToken($id,$email,$role,$schoolId,$proof);
    }
    if ($schoolSms && $handle === 'owner') {
        $tokens['smsLocalOwner'] = AuthMiddleware::generateToken($id,$email,$role,$schoolId);
        $foreign = ['issuer'=>$proof['issuer'],'sub'=>'11be5363-82ce-4866-97e2-bc565dd6b0e8'];
        $tokens['smsForeignSubject'] = AuthMiddleware::generateToken($id,$email,$role,$schoolId,$foreign);
    }
    if ($schoolSms && $handle === 'facilitator') {
        $db->prepare("INSERT INTO user_school_access (user_id,school_id,role_in_school,access_level) VALUES (?,?,'admin','view')")->execute([$id,$outside]);
        $tokens['smsReadOnlyAdmin'] = AuthMiddleware::generateToken($id,$email,$role,$outside,$proof);
    }
}
if ($sampleAuditVersion) {
    foreach ([$school => 'fixture.school.one', $outside => 'fixture.school.two'] as $schoolId => $action) {
        insert($db, 'INSERT INTO audit_logs (school_id,user_id,action,entity_type,entity_id,details,ip_address)
            VALUES (?,?,?,?,?,?,?)',
            [$schoolId,$ids[$schoolId === $school ? 'owner' : 'outsider'],$action,'school',$schoolId,
                'Synthetic fixture audit entry','127.0.0.1']);
    }
}
$sampleDriver = null;
if (in_array('--comprehensive-samples', $argv, true)) {
    $sampleDriver = insert($db, "INSERT INTO drivers (user_id,school_id,license_number,license_class,
        license_expiry_date,emergency_contact_name,emergency_contact_phone,employment_date,years_experience)
        VALUES (?,?,?,'C','2035-01-01',?,?,'2024-01-15',8)",
        [$ids['fixtureDriver'],$school,'FAKE-DRV-0001','Synthetic Contact','+27125550127']);
}
// The owner's primary school is authoritative even without a duplicate membership row.
$db->prepare("INSERT INTO user_school_access (user_id,school_id,role_in_school,access_level) VALUES (?,?,'owner','view')")
    ->execute([$ids['owner'],$outside]);
$tokens['secondaryOwner'] = AuthMiddleware::generateToken($ids['owner'],'admin@academy.test','owner',$outside);
$master = insert($db, "INSERT INTO users(first_name,last_name,email,password,user_code,school_id,status) VALUES (?,?,?,?,?,?,'active')",
    ['Fixture','Master','master@learning.test',password_hash(bin2hex(random_bytes(32)),PASSWORD_DEFAULT),'governmaster1',$school]);
$db->prepare("INSERT INTO user_roles(user_id,role_id) SELECT ?,id FROM roles WHERE role_name='master'")->execute([$master]);
$masterProof=['issuer'=>'https://auth.fixture.test','sub'=>bin2hex(random_bytes(16))];
$db->prepare('UPDATE users SET identity_issuer=?,identity_subject=?,email_verified_at=NOW() WHERE id=?')
    ->execute([$masterProof['issuer'],$masterProof['sub'],$master]);
$db->prepare("INSERT INTO user_school_access(user_id,school_id,role_in_school,access_level) VALUES (?,?,'master','view')")
    ->execute([$master,$outside]);
$tokens['viewOnlyMaster'] = AuthMiddleware::generateToken($master,'master@learning.test','master',$outside);
$tokens['governanceMaster'] = AuthMiddleware::generateToken($master,'master@learning.test','master',$school,$masterProof);
$tokens['governanceStaleMaster'] = AuthMiddleware::generateToken($master,'master@learning.test','master',$school,$masterProof+['at'=>time()-600]);
$getCode=$db->prepare('SELECT user_code FROM users WHERE id=?');
$getCode->execute([$ids['facilitator']]); $governanceAdminCode=$getCode->fetchColumn();
$governance = in_array('20261204_school_governance', array_column(CanonicalMigrator::manifest()['migrations'],'version'),true);
$profileSchools = [$school,$outside];

$testRoleProfiles = [];
$writeRoleFixture = [];
foreach (['owner','master','admin','developer','teacher','staff','driver','student','parent'] as $role) {
    $profileCode = substr(bin2hex(random_bytes(7)),0,13);
    $id = insert($db, "INSERT INTO users (first_name,last_name,email,password,user_code,school_id,status) VALUES (?,?,?,?,?,?,'active')",
        ['QA',ucfirst($role),"qa-$role@academixy.invalid",'!qa-disabled!',$profileCode,$school]);
    $db->prepare('INSERT INTO user_roles (user_id,role_id) SELECT ?,id FROM roles WHERE role_name=?')->execute([$id,$role]);
    $testRoleProfiles[$role] = $profileCode;
}

if (in_array('--navigation', $argv, true)) {
    $db->prepare("UPDATE user_school_access SET role_in_school='parent' WHERE user_id=? AND school_id=?")
        ->execute([$ids['owner'],$outside]);
    $db->prepare("UPDATE schools SET settings=? WHERE id=?")->execute([
        json_encode(['capabilities'=>['transport'=>false]], JSON_THROW_ON_ERROR), $outside,
    ]);
    // Give the owner profile here its own role and tenant context while preview
    // identities remain disabled for ordinary sign-in.
    foreach (['student'=>'students', 'parent'=>'parents', 'teacher'=>'teachers', 'staff'=>'staff'] as $role=>$table) {
        $db->prepare("INSERT INTO $table (school_id,user_id,first_name,last_name)
            SELECT ?,id,'Preview',? FROM users WHERE user_code=?")->execute([$school,$role,$testRoleProfiles[$role]]);
    }
}

$code = 'AB00123456789';
$class = insert($db, 'INSERT INTO classes (school_id,name,class_code) VALUES (?,?,?)', [$school,'Test class',$code]);
$otherClass = insert($db, 'INSERT INTO classes (school_id,name,class_code) VALUES (?,?,?)', [$outside,'Other class','YZ00123456789']);
$students = [];
foreach (['learner','peer','outsider'] as $handle) {
    [$role,$schoolId,$name] = $people[$handle];
    $students[$handle] = insert($db,'INSERT INTO students (school_id,user_id,first_name,last_name,class_id,student_code) VALUES (?,?,?,?,?,?)',
        [$schoolId,$ids[$handle],$name,'Test',$schoolId === $school ? $class : $otherClass,substr(bin2hex(random_bytes(7)),0,13)]);
}
$teacher = insert($db,'INSERT INTO teachers (school_id,first_name,last_name,teacher_code) VALUES (?,?,?,?)',[$school,'Fixture','Teacher','DE00123456789']);
$subject = insert($db,'INSERT INTO subjects (school_id,name,subject_code) VALUES (?,?,?)',[$school,'Test subject','FG00123456789']);
$outsideSubject = insert($db,'INSERT INTO subjects (school_id,name,subject_code) VALUES (?,?,?)',[$outside,'Outside calculation','HI00123456789']);
foreach (['learner'=>62, 'peer'=>68, 'outsider'=>99] as $handle=>$percentage) {
    $other = $handle === 'outsider';
    insert($db, 'INSERT INTO grades (grade_code,student_id,school_id,class_id,subject_id,marks_obtained,percentage,graded_by,academic_year)
        VALUES (?,?,?,?,?,?,?,?,?)', [substr(bin2hex(random_bytes(7)),0,13),$students[$handle],$other?$outside:$school,
        $other?$otherClass:$class,$other?$outsideSubject:$subject,$percentage,$percentage,$other?$ids['outsider']:$ids['facilitator'],2026]);
}
$studentCodes = [];
if ($schoolNotices || $guardianRequests) {
    $guardian = insert($db, 'INSERT INTO parents (school_id,user_id,first_name,last_name) VALUES (?,?,?,?)', [$school,$ids['guardian'],'Fixture','Guardian']);
    $unlinked = insert($db, 'INSERT INTO parents (school_id,user_id,first_name,last_name) VALUES (?,?,?,?)', [$school,$ids['unlinked'],'Unlinked','Guardian']);
    insert($db, "INSERT INTO student_parents (student_id,parent_id,relation) VALUES (?,?,'guardian')", [$students['learner'],$guardian]);
    insert($db, "INSERT INTO student_parents (student_id,parent_id,relation) VALUES (?,?,'grandparent')", [$students['learner'],$unlinked]);
    $db->prepare('UPDATE teachers SET user_id=? WHERE id=?')->execute([$ids['assignedTeacher'],$teacher]);
    $db->prepare('UPDATE classes SET class_teacher_id=? WHERE id=?')->execute([$teacher,$class]);
    $getCode = $db->prepare('SELECT student_code FROM students WHERE id=?');
    foreach ($students as $handle=>$id) { $getCode->execute([$id]); $studentCodes[$handle] = $getCode->fetchColumn(); }
}
if ($guardianRequests) {
    $outsideGuardian = insert($db, 'INSERT INTO parents (school_id,user_id,first_name,last_name) VALUES (?,?,?,?)',
        [$outside,$ids['outsideGuardian'],'Other School','Guardian']);
    insert($db, "INSERT INTO student_parents (student_id,parent_id,relation) VALUES (?,?,'guardian')",
        [$students['outsider'],$outsideGuardian]);
}
$opsRecords=[];
if (in_array('--academic-workspace',$argv,true)) {
    // A class lead still needs their teaching assignment to enter marks.
    if (!$opsTest && !in_array('--workspace-improvements',$argv,true)) {
        insert($db,'INSERT INTO teacher_subjects (teacher_id,subject_id) VALUES (?,?)',[$teacher,$subject]);
        insert($db,'INSERT INTO teacher_classes (teacher_id,class_id,subject_id) VALUES (?,?,?)',[$teacher,$class,$subject]);
    }
    $opsRecords['unassigned_subject']=insert($db,'INSERT INTO subjects (school_id,name,subject_code) VALUES (?,?,?)',[$school,'Another department','FF90987654321']);
}
if ($opsTest) {
    $db->prepare("UPDATE schools SET school_type='primary' WHERE id=?")->execute([$school]);
    $db->prepare("UPDATE schools SET school_type='high_school' WHERE id=?")->execute([$outside]);
    $extraClass=insert($db,"INSERT INTO classes(school_id,name,class_code) VALUES (?,'Foundation class','FirstGrade001')",[$school]);
    $studentCodes['sibling']='JuniorCode001';
    $junior=insert($db,"INSERT INTO students(school_id,first_name,last_name,class_id,student_code)
        VALUES (?,'Junior','Sunbeam',?,?)",[$school,$extraClass,$studentCodes['sibling']]);
    $dual=insert($db,"INSERT INTO parents(school_id,first_name,last_name,email)
        VALUES (?,'Staff','Guardian','assignedTeacher@learning.test')",[$school]);
    foreach ([$guardian,$dual] as $parentId) insert($db,"INSERT INTO student_parents(student_id,parent_id,relation) VALUES (?,?,'guardian')",[$junior,$parentId]);
    insert($db,"INSERT INTO grades (grade_code,student_id,school_id,class_id,subject_id,marks_obtained,percentage,graded_by,academic_year)
        VALUES ('JuniorMark001',?,?,?,?,81,81,?,2026)",[$junior,$school,$extraClass,$subject,$ids['facilitator']]);
    foreach ([[$junior,'late'],[$students['learner'],'present']] as [$pupil,$attendanceStatus]) {
        insert($db,"INSERT INTO attendance (attendance_code,student_id,school_id,date,status,marked_by) VALUES (?,?,?,'2026-12-21',?,?)",
            [substr(bin2hex(random_bytes(7)),0,13),$pupil,$school,$attendanceStatus,$ids['facilitator']]);
    }
    $opsRecords['exam']=insert($db,"INSERT INTO exams(school_id,name,exam_type,subject_id,class_id,date,total_marks,term,academic_year,exam_code,created_by)
        VALUES (?,'Paper practice','class_test',?,?,'2026-12-23',20,4,2026,'sampleexam001',?)",[$school,$subject,$class,$ids['assignedTeacher']]);
    $opsRecords['assignment']=insert($db,"INSERT INTO assignments (school_id,subject_id,class_id,teacher_id,title,due_date,total_marks,status,assignment_code)
        VALUES (?,?,?,?,?,'2035-01-01',12,'published','practiceas001')",[$school,$subject,$class,$teacher,'Teaching exercise']);
    $opsRecords['submission']=insert($db,"INSERT INTO assignment_submissions(assignment_id,student_id,submission_text) VALUES (?,?,?)",
        [$opsRecords['assignment'],$students['learner'],'A fictional sample response']);
    insert($db,'INSERT INTO teacher_subjects (teacher_id,subject_id) VALUES (?,?)',[$teacher,$subject]);
    insert($db,'INSERT INTO teacher_classes (teacher_id,class_id,subject_id) VALUES (?,?,?)',[$teacher,$class,$subject]);
}
$workspaceImprovements = null;
if (in_array('--workspace-improvements', $argv, true)) {
    $application = 'qaapplication';
    insert($db, "INSERT INTO admissions (school_id,first_name,last_name,grade_applying,parent_name,parent_phone,application_number,admission_code)
        VALUES (?,'Example','Applicant','Grade 8','Example Guardian','0000000000','FIXTURE-APP-01',?)",[$school,$application]);
    $db->prepare("UPDATE schools SET school_type='university' WHERE id=?")->execute([$outside]);
    insert($db, 'INSERT INTO teacher_subjects (teacher_id,subject_id) VALUES (?,?)', [$teacher,$subject]);
    insert($db, 'INSERT INTO teacher_classes (teacher_id,class_id,subject_id) VALUES (?,?,?)', [$teacher,$class,$subject]);
    $attendance = $db->prepare("INSERT INTO attendance (attendance_code,student_id,school_id,date,status,marked_by)
        VALUES (?,?,?,?,'present',?)");
    for ($day=1;$day<=30;$day++) {
        $attendance->execute([substr(bin2hex(random_bytes(7)),0,13),$students['learner'],$school,
            sprintf('2026-11-%02d',$day),$ids['facilitator']]);
    }
    $workspaceImprovements = ['application'=>$application,'assignedTeacher'=>$ids['assignedTeacher'],
        'otherTeacher'=>$ids['otherTeacher'],'guardian'=>$ids['guardian'],'otherGuardian'=>$ids['groupGuardian'],
        'outsideGuardian'=>$ids['outsideGuardian']];
}
$roleFindings = null;
if (in_array('--write-test-roles', $argv, true)) {
    $entry = function (string $role, string $table) use ($db, $testRoleProfiles, $school): int {
        $row = $db->prepare("SELECT p.id FROM $table p JOIN users u ON u.id=p.user_id WHERE u.user_code=? AND p.school_id=?");
        $row->execute([$testRoleProfiles[$role],$school]);
        return (int)$row->fetchColumn();
    };
    $previewStudent = $entry('student','students');
    $db->prepare("UPDATE students SET class_id=?,student_code='testlearner01' WHERE id=?")->execute([$class,$previewStudent]);
    $previewTeacher = $entry('teacher','teachers');
    insert($db, 'INSERT INTO teacher_classes(teacher_id,class_id,subject_id) VALUES (?,?,?)', [$previewTeacher,$class,$subject]);
    insert($db, "INSERT INTO student_parents(student_id,parent_id,relation) VALUES (?,?,'guardian')", [$previewStudent,$entry('parent','parents')]);
    $driver = insert($db, "INSERT INTO drivers (user_id,school_id,license_number,license_expiry_date,emergency_contact_name,emergency_contact_phone)
        SELECT id,school_id,'QA1','2035-01-01','Fixture Contact','0000000000' FROM users WHERE user_code=?", [$testRoleProfiles['driver']]);
    $otherDriver = insert($db, 'INSERT INTO drivers (user_id,school_id,license_number,license_expiry_date,emergency_contact_name,emergency_contact_phone)
        VALUES (?,?,?,?,?,?)', [$ids['navigationDriver'],$school,'QA2','2035-01-01','Fixture Contact','0000000000']);
    $assignment = insert($db, "INSERT INTO assignments (school_id,subject_id,class_id,teacher_id,title,due_date,total_marks,status,assignment_code)
        VALUES (?,?,?,?,?,'2035-01-01',100,'published','testassign001')", [$school,$subject,$class,$previewTeacher,'Test-role assignment']);
    $db->prepare("INSERT INTO user_school_access (user_id,school_id,role_in_school,access_level) VALUES (?,?,'student','view')")
        ->execute([$ids['peer'],$outside]);
    $writeRoleFixture = compact('previewStudent','driver','otherDriver','assignment');
    if (in_array('--role-findings', $argv, true)) {
        $shortCode = static fn () => substr(bin2hex(random_bytes(7)),0,13);
        $parent = $entry('parent','parents');
        foreach (['CSC111 Introduction to Programming','MAT111 Mathematics for Computing','INF112 Information Systems',
                  'COM101 Academic Writing','STA110 Statistics 1'] as $title) {
            $unit=insert($db,'INSERT INTO subjects (school_id,name,subject_code) VALUES (?,?,?)',[$school,$title,$shortCode()]);
            insert($db,"INSERT INTO academic_course_subjects (class_id,subject_id,study_period) VALUES (?,?,'Semester 1')",[$class,$unit]);
            if (str_starts_with($title,'CSC111')) {
                $guide=['about'=>'You will learn to break a problem into steps and write those steps as working Python programs. No experience needed.',
                        'outline'=>'Weeks 1 to 3: first programs. Weeks 4 to 6: loops and lists. Weeks 7 to 9: functions. Weeks 10 to 12: files and errors. Weeks 13 to 14: your own app. Four assignments and two tests.',
                        'assignments'=>30,'tests'=>30,'exam'=>40,'pass'=>50,'examPass'=>40,
                        'help'=>'Wednesdays 12:00 to 13:00, Lab 2','books'=>'Programming from Scratch, campus edition'];
                insert($db,'INSERT INTO academic_module_guides (school_id,class_id,subject_id,guide,updated_by,updated_at)
                    VALUES (?,?,?,?,?,UTC_TIMESTAMP())',[$school,$class,$unit,json_encode($guide),$ids['facilitator']]);
            }
        }
        $db->prepare("UPDATE schools SET school_type='university' WHERE id=?")->execute([$outside]);
        $db->prepare("UPDATE students SET date_of_birth='2000-01-01' WHERE id=?")->execute([$students['outsider']]);
        $linked = [$previewStudent, $students['peer']];
        $unlinked = $students['learner'];
        insert($db, "INSERT INTO student_parents(student_id,parent_id,relation) VALUES (?,?,'guardian')", [$linked[1],$parent]);
        $db->prepare('UPDATE grades SET marks_obtained=82,percentage=82 WHERE school_id=? AND student_id=?')->execute([$school,$linked[1]]);
        insert($db, 'INSERT INTO grades (grade_code,student_id,school_id,class_id,subject_id,marks_obtained,percentage,graded_by,academic_year) VALUES (?,?,?,?,?,74,74,?,2026)',
            [$shortCode(),$linked[0],$school,$class,$subject,$ids['facilitator']]);
        foreach ([...$linked,$unlinked] as $student) {
            insert($db, "INSERT INTO attendance (attendance_code,student_id,school_id,date,status,marked_by) VALUES (?,?,?,'2026-12-23','present',?)",
                [$shortCode(),$student,$school,$ids['facilitator']]);
        }
        $db->prepare('UPDATE assignments SET total_marks=20 WHERE id=?')->execute([$assignment]);
        $draft = insert($db, "INSERT INTO assignments (school_id,subject_id,class_id,teacher_id,title,due_date,total_marks,status,assignment_code)
            VALUES (?,?,?,?,'Fixture protected draft','2035-01-01',20,'draft',?)", [$school,$subject,$class,$previewTeacher,$shortCode()]);
        $db->prepare("UPDATE teachers SET qualification='Fixture teaching diploma' WHERE id IN (?,?)")->execute([$previewTeacher,$teacher]);
        foreach ([$previewTeacher,$teacher] as $teacherId) {
            insert($db, 'INSERT INTO teacher_subjects (teacher_id,subject_id) VALUES (?,?)', [$teacherId,$subject]);
        }
        insert($db, 'INSERT INTO teacher_classes (teacher_id,class_id,subject_id) VALUES (?,?,?)', [$teacher,$class,$subject]);
        if (in_array('--material-boundaries',$argv,true) || in_array('--register-class',$argv,true)) {
            $previous=insert($db,"INSERT INTO classes(school_id,name,class_code,academic_year) VALUES (?,'Semester one','PR00123456789',2026)",[$school]);
            insert($db,'INSERT INTO teacher_classes(teacher_id,class_id,subject_id) VALUES (?,?,?)',[$teacher,$previous,$subject]);
            foreach ([$previous=>'Semester 1',$class=>'Semester 2'] as $offering=>$term)
                insert($db,'INSERT INTO academic_course_subjects(class_id,subject_id,study_period) VALUES (?,?,?)',[$offering,$subject,$term]);
        }
        if (in_array('--register-class',$argv,true)) {
            $register=insert($db,"INSERT INTO classes(school_id,name,class_code,capacity,class_teacher_id) VALUES (?,'Sunbirds',?,32,?)",[$school,$shortCode(),$previewTeacher]);
            insert($db,'INSERT INTO teacher_classes(teacher_id,class_id,subject_id) VALUES (?,?,?)',[$previewTeacher,$register,$subject]);
            for ($i=1;$i<=30;$i++) insert($db,"INSERT INTO students(school_id,first_name,last_name,class_id,student_code) VALUES (?,?,'Sunbird',?,?)",[$school,sprintf('Bird %02d',$i),$register,$shortCode()]);
        }
        $unassignedClass = insert($db, "INSERT INTO classes (school_id,name,class_code) VALUES (?,'Fixture unassigned class',?)",[$school,$shortCode()]);
        if (in_array('--material-boundaries',$argv,true)) {
            // Meter-only rows in a separate class. Keep exactly two 50 MiB slots free.
            $meter=$db->prepare("INSERT INTO academic_materials (school_id,class_id,subject_id,folder,title,mime,bytes,author_id)
                    VALUES (?,?,?,'notes','Quota fixture','audio/x-wav',?,?)");
            for ($left=5*1024*1024*1024-2*52428800;$left>0;$left-=52428800)
                $meter->execute([$school,$unassignedClass,$subject,min($left,52428800),$ids['facilitator']]);
        }
        $unassignedSubject = insert($db, "INSERT INTO subjects (school_id,name,subject_code) VALUES (?,'Fixture unsigned subject',?)",[$school,$shortCode()]);
        $exam = static function (string $name, int $examClass, int $examSubject) use ($db,$school,$ids,$shortCode): int {
            return insert($db, "INSERT INTO exams (school_id,name,exam_type,subject_id,class_id,date,total_marks,term,academic_year,exam_code,created_by)
                VALUES (?,?,'class_test',?,?,'2026-12-23',20,4,2026,?,?)", [$school,$name,$examSubject,$examClass,$shortCode(),$ids['facilitator']]);
        };
        $assignedExam = $exam('Fixture assigned exam',$class,$subject);
        $unassignedExam = $exam('Fixture unassigned exam',$unassignedClass,$subject);
        $otherSubjectExam = $exam('Fixture other-subject exam',$class,$unassignedSubject);
        $otherSubjectMark = insert($db, 'INSERT INTO grades
            (grade_code,student_id,school_id,class_id,subject_id,exam_id,marks_obtained,percentage,graded_by,term,academic_year)
            VALUES (?,?,?,?,?,?,12,60,?,4,2026)', [$shortCode(),$unlinked,$school,$class,$unassignedSubject,$otherSubjectExam,$ids['facilitator']]);
        $db->prepare("UPDATE students SET student_id='STU2026ABCDEF0123' WHERE id=?")->execute([$linked[1]]);
        $db->prepare("UPDATE students SET student_id='STU2026ABCDEF0124' WHERE id=?")->execute([$students['outsider']]);
        insert($db, "INSERT INTO audit_logs (school_id,user_id,action_type,details) VALUES (?,?, 'student_update','Updated student: STU2026ABCDEF0123')", [$school,$ids['owner']]);
        insert($db, "INSERT INTO audit_logs (school_id,user_id,action_type,details) VALUES (?,?, 'student_update','Updated student: STU2026ABCDEF0124')", [$school,$ids['owner']]);
        insert($db, "INSERT INTO audit_logs (school_id,user_id,details) VALUES (?,?,'Unstructured legacy row')", [$school,$ids['owner']]);
        $teacherProfiles = [$previewTeacher,$teacher];
        $hiddenSubject = insert($db, "INSERT INTO subjects (school_id,name,subject_code) VALUES (?,'Unlisted fixture module',?)", [$school,$shortCode()]);
        $outOfClassAssignment = insert($db, "INSERT INTO assignments
            (school_id,subject_id,class_id,teacher_id,title,due_date,total_marks,status,assignment_code)
            VALUES (?,?,?,?,'Other course fixture','2035-01-01',20,'published',?)",
            [$school,$subject,$unassignedClass,$teacher,$shortCode()]);
        foreach ([1,2,3] as $days) {
            insert($db, "INSERT INTO attendance (attendance_code,student_id,school_id,date,status,marked_by)
                VALUES (?,?,?,DATE_SUB(CURRENT_DATE,INTERVAL ? DAY),'absent',?)",
                [$shortCode(),$linked[1],$school,$days,$ids['facilitator']]);
        }
        $ownRoute = insert($db, "INSERT INTO transport_routes (school_id,route_name,route_code,pickup_points)
            VALUES (?,'Enrolled route',?,'[\"Private other stop\",\"South gate\"]')", [$school,$shortCode()]);
        $otherRoute = insert($db, "INSERT INTO transport_routes (school_id,route_name,route_code)
            VALUES (?,'Unassigned route',?)", [$school,$shortCode()]);
        $ownVehicle = insert($db, "INSERT INTO transport_vehicles
            (school_id,route_id,vehicle_number,capacity,vehicle_code) VALUES (?,?,'QA-ONE',10,?)", [$school,$ownRoute,$shortCode()]);
        $db->prepare("UPDATE drivers SET vehicle_id=? WHERE id=?")->execute([$ownVehicle,$driver]);
        insert($db, "INSERT INTO transport_assignments (student_id,route_id,vehicle_id,pickup_point) VALUES (?,?,?,'Private other stop')",
            [$linked[0],$ownRoute,$ownVehicle]);
        $health = static function (int $student, int $confidential) use ($db,$school,$shortCode): int {
            return insert($db, "INSERT INTO health_records (health_code,student_id,school_id,record_type,record_date,description,is_confidential)
                VALUES (?,?,?,'allergy','2026-12-23','Fictional health fixture',?)", [$shortCode(),$student,$school,$confidential]);
        };
        $visibleHealth = [$health($linked[0],0), $health($linked[1],0)];
        $hiddenHealth = [$health($linked[0],1), $health($unlinked,0)];
        $book = insert($db, "INSERT INTO library_books (school_id,book_code,title,total_copies,available_copies)
            VALUES (?,?,'Fictional library scope fixture',3,0)", [$school,$shortCode()]);
        foreach ([...$linked,$unlinked] as $learnerId) {
            insert($db, "INSERT INTO library_issues (school_id,book_id,student_id,borrower_type,issue_date,due_date,issued_by)
                VALUES (?,?,?,'student','2026-12-01','2026-12-19',?)", [$school,$book,$learnerId,$ids['facilitator']]);
        }
        foreach ([5,9] as $n) {
            $courseId=insert($db,'INSERT INTO classes(school_id,name,class_code) VALUES (?,?,?)',[$school,'Grid '.$n,'GR'.$n.'0123456789']);
            insert($db,'INSERT INTO students (school_id,user_id,first_name,last_name,class_id,student_code) VALUES (?,?,?,?,?,?)',
                [$school,$ids['grid'.$n],'Grid','Student',$courseId,$shortCode()]);
            for ($i=1;$i<=$n;$i++) {
                $unit=insert($db,'INSERT INTO subjects(school_id,name,subject_code) VALUES (?,?,?)',[$school,'Sample '.$n.' unit '.$i,$shortCode()]);
                insert($db,'INSERT INTO academic_course_subjects(class_id,subject_id) VALUES (?,?)',[$courseId,$unit]);
                $start=7+$i;
                insert($db,"INSERT INTO timetables (school_id,class_id,subject_id,teacher_id,day_of_week,start_time,end_time,room,term,academic_year,timetable_code)
                    VALUES (?,?,?,?,?,?,?,?,1,2027,?)",[$school,$courseId,$unit,$teacher,$n===5?'monday':'friday',$start.':00:00',($start+1).':00:00','Lab '.$n,$shortCode()]);
            }
        }
        // A custom grant may never defeat the section 10 role boundary.
        require_once __DIR__.'/../../api/middleware/RBACMiddleware.php';
        $grantChecks = 0;
        foreach (['student','parent','teacher','admin','master','driver','staff'] as $role) {
            foreach ([
                'staff.view'=>['staff','admin','master'],
                'teachers.view'=>['teacher','admin','master'],
                'drivers.view'=>['driver','admin','master'],
                'users.view'=>['admin','master'],
                'settings.update'=>['admin','master'],
                'schools.view'=>['master'],
                'health.view'=>['student','parent','admin'],
                'grades.update'=>['teacher','admin'],
                'assignments.grade'=>['teacher','admin'],
                'assignments.submit'=>['student'],
                'subjects.view'=>['student','parent','teacher','admin','master'],
                'attendance.update'=>['teacher','admin','master'],
            ] as $permission=>$eligible) {
                $actual=RBACMiddleware::allowsPermission(['role'=>$role,'school_id'=>$school],$permission,[$permission=>true]);
                if ($actual!==in_array($role,$eligible,true)) throw new RuntimeException("Unexpected custom access: $role $permission");
                $grantChecks++;
            }
        }
        foreach ([$school=>'Assigned', $outside=>'Unrelated'] as $groupSchool=>$label) {
            $groupId=insert($db,'INSERT INTO school_groups(name,group_code,code) VALUES (?,?,?)',[$label,$shortCode(),$shortCode()]);
            $db->prepare('UPDATE schools SET school_group_id=? WHERE id=?')->execute([$groupId,$groupSchool]);
        }
        $foreignLearner = $students['outsider'];
        $foreignGrade = (int)$db->query('SELECT id FROM grades WHERE student_id='.(int)$foreignLearner)->fetchColumn();
        $peerSubmission=insert($db,"INSERT INTO assignment_submissions(assignment_id,student_id,submission_text) VALUES (?,?,?)",[$assignment,$students['learner'],'Private synthetic submission']);
        $db->prepare('INSERT INTO assignment_submission_documents(submission_id,pdf) VALUES (?,?)')->execute([$peerSubmission,"%PDF-1.4\n% Synthetic ownership fixture\n%%EOF\n"]);
        $ownNotification=insert($db,"INSERT INTO notifications(school_id,user_id,type,title) VALUES (?,?,'fixture','Only for this learner')",[$school,$ids['learner']]);
        $blob="%PDF-1.4\n% Synthetic ownership fixture\n%%EOF\n";
        $lessonFile=bin2hex(random_bytes(16));
        $noticeFile=bin2hex(random_bytes(16));
        $db->prepare("INSERT INTO class_learning_resources(resource_code,school_id,class_id,title,file_name,file_bytes,created_by) VALUES (?,?,?,'Private exercise','exercise.pdf',?,?)")
            ->execute([$lessonFile,$school,$class,$blob,$ids['assignedTeacher']]);
        $db->prepare("INSERT INTO school_announcements(notice_code,school_id,author_id,audience,audience_label,title,details) VALUES (?,?,?,'school','School','Synthetic PDF','Fixture only')")
            ->execute([$noticeFile,$school,$ids['facilitator']]);
        $db->prepare("INSERT INTO school_announcement_files(notice_code,file_name,file_sha256,file_data) VALUES (?,'fixture.pdf',?,?)")
            ->execute([$noticeFile,hash('sha256',$blob),$blob]);
        $foreignUserCode=$db->query("SELECT user_code FROM users WHERE id=".(int)$ids['outsider'])->fetchColumn();
        $targets=[];
        $targets['templates']=insert($db,"INSERT INTO message_templates(school_id,name,type,content) VALUES (?,'Outside','push','Synthetic')",[$outside]);
        $targets['settings/custom-fields']=insert($db,"INSERT INTO custom_fields(school_id,entity_type,field_name,field_label,field_type) VALUES (?,'student','fixture','Fixture','text')",[$outside]);
        $targets['invoices']=insert($db,"INSERT INTO invoices(invoice_number,school_id,student_id,issue_date,due_date,subtotal,discount,vat_rate,vat_amount,total_amount,balance,invoice_code,status,created_by)
            VALUES('SYNTHETIC',?,?,CURDATE(),CURDATE(),10,0,0,0,10,10,'QA00123456789','draft',?)",[$outside,$foreignLearner,$ids['outsider']]);
        $targets['payments']=insert($db,"INSERT INTO payments(school_id,student_id,amount,payment_date) VALUES (?,?,10,CURDATE())",[$outside,$foreignLearner]);
        $targets['contacts']=insert($db,"INSERT INTO contacts(school_id,first_name,contact_type,source_type) VALUES (?,'Synthetic','student','manual')",[$outside]);
        $targets['group']=insert($db,"INSERT INTO contact_groups(school_id,name,created_by) VALUES (?,'Outside QA',?)",[$outside,$ids['outsider']]);
        $targets['campaigns']=insert($db,"INSERT INTO campaigns(school_id,campaign_type,name,message,status,created_by) VALUES (?,'email','Fixture','Synthetic','draft',?)",[$outside,$ids['outsider']]);
        insert($db,"INSERT INTO school_custom_roles(role_code,school_id,name,person_type,created_by) VALUES ('QA00123456789',?,'Outside role','student',?)",[$outside,$ids['outsider']]);
        $targets['role-management/roles']='QA00123456789';
        // Real, unrelated targets for the role-by-record matrix. Keep links in the second school.
        $foreignRows=['parents'=>$outsideGuardian];
        $foreignRows['opportunities']=insert($db,"INSERT INTO opportunities(opportunity_code,school_id,title,description,audience_roles,created_by) VALUES (?,?,'Outside','Synthetic','[]',?)",[$shortCode(),$outside,$ids['outsider']]);
        $actor=$ids['outsider'];
        $ft=$foreignRows['teachers']=insert($db,"INSERT INTO teachers(school_id,first_name,last_name,teacher_code) VALUES (?,'Fixture','Outside',?)",[$outside,$shortCode()]);
        $foreignRows['staff']=insert($db,"INSERT INTO staff(school_id,first_name,last_name,staff_code) VALUES (?,'Fixture','Outside',?)",[$outside,$shortCode()]);
        $foreignRows['drivers']=insert($db,"INSERT INTO drivers(user_id,school_id,license_number,license_expiry_date,emergency_contact_name,emergency_contact_phone) VALUES (?,?,'OUTSIDE','2035-01-01','Synthetic','0000000000')",[$ids['outsideDriver'],$outside]);
        $foreignRows['rooms']=insert($db,"INSERT INTO rooms(school_id,name,room_code) VALUES (?,'Outside',?)",[$outside,$shortCode()]);
        $foreignRows['tasks']=insert($db,"INSERT INTO tasks(school_id,title,created_by,task_code) VALUES (?,'Synthetic',?,?)",[$outside,$actor,$shortCode()]);
        // A separate class keeps the outsider's empty timetable a meaningful assertion.
        $outsideEmpty=insert($db,"INSERT INTO classes(school_id,name,class_code) VALUES (?,'Unenrolled',?)",[$outside,$shortCode()]);
        $foreignRows['timetable']=insert($db,"INSERT INTO timetables(school_id,class_id,subject_id,teacher_id,day_of_week,start_time,end_time,timetable_code) VALUES (?,?,?,?,'monday','09:00','10:00',?)",[$outside,$outsideEmpty,$outsideSubject,$ft,$shortCode()]);
        $foreignRows['assignments']=insert($db,"INSERT INTO assignments(school_id,subject_id,class_id,teacher_id,title,due_date,assignment_code) VALUES (?,?,?,?,'Outside','2035-01-01',?)",[$outside,$outsideSubject,$otherClass,$ft,$shortCode()]);
        $foreignRows['exams']=insert($db,"INSERT INTO exams(school_id,name,exam_type,subject_id,class_id,date,total_marks,term,academic_year,exam_code,created_by) VALUES (?,'Outside','class_test',?,?,'2026-12-23',20,4,2026,?,?)",[$outside,$outsideSubject,$otherClass,$shortCode(),$actor]);
        $foreignRows['events']=insert($db,"INSERT INTO events(school_id,title,start_date,event_code) VALUES (?,'Outside','2026-12-23',?)",[$outside,$shortCode()]);
        $foreignRows['attendance']=insert($db,"INSERT INTO attendance(school_id,student_id,date,status,marked_by,attendance_code) VALUES (?,?,'2026-12-11','present',?,?)",[$outside,$foreignLearner,$actor,$shortCode()]);
        $foreignRows['health-records']=insert($db,"INSERT INTO health_records(school_id,student_id,record_type,record_date,description,health_code) VALUES (?,?,'allergy','2026-12-23','Synthetic',?)",[$outside,$foreignLearner,$shortCode()]);
        $foreignRows['discipline']=insert($db,"INSERT INTO discipline_records(school_id,student_id,incident_date,incident_type,description,discipline_code) VALUES (?,?,'2026-12-23','minor','Synthetic',?)",[$outside,$foreignLearner,$shortCode()]);
        if (in_array('--campus-collections',$argv,true)) {
            foreach (['Jo','River','Drew'] as $alumniFirst) insert($db,"INSERT INTO alumni(school_id,first_name,last_name,graduation_year,alumni_code) VALUES (?,?,'Fiction',2025,?)",[$school,$alumniFirst,$shortCode()]);
            insert($db,"INSERT INTO admissions(school_id,first_name,last_name,grade_applying,parent_name,parent_phone,application_number,admission_code) VALUES (?,'Ari','Applicant','Grade 8','Example Guardian','0000000000','SYNTHETIC-07',?)",[$school,$shortCode()]);
            insert($db,"INSERT INTO discipline_records(school_id,student_id,incident_date,incident_type,description,discipline_code,status) VALUES (?,?,CURDATE(),'positive','Organised the reading corner',?,'resolved')",[$school,$linked[0],$shortCode()]);
            insert($db,"INSERT INTO opportunities(opportunity_code,school_id,title,description,audience_roles,created_by,status,published_at,closes_at,application_url)
                VALUES (?,?,'Science fair','Bring an experiment',?,?,'published',NOW(),DATE_ADD(NOW(),INTERVAL 10 DAY),'https://example.invalid/fair')",[$shortCode(),$school,json_encode(['admin','student']),$ids['facilitator']]);
        }
        $foreignRows['alumni']=insert($db,"INSERT INTO alumni(school_id,first_name,last_name,graduation_year,alumni_code) VALUES (?,'Synthetic','Outside',2025,?)",[$outside,$shortCode()]);
        $foreignRows['admissions']=insert($db,"INSERT INTO admissions(school_id,first_name,last_name,grade_applying,parent_name,parent_phone,application_number,admission_code) VALUES (?,'Synthetic','Outside','Grade 8','Guardian','0000000000','SYNTHETIC-02',?)",[$outside,$shortCode()]);
        $foreignRows['transport/routes']=insert($db,"INSERT INTO transport_routes(school_id,route_name,route_code) VALUES (?,'Outside',?)",[$outside,$shortCode()]);
        $foreignRows['transport/vehicles']=insert($db,"INSERT INTO transport_vehicles(school_id,vehicle_number,capacity,vehicle_code) VALUES (?,'Outside',10,?)",[$outside,$shortCode()]);
        $fb=$foreignRows['library/books']=insert($db,"INSERT INTO library_books(school_id,title,book_code) VALUES (?,'Outside',?)",[$outside,$shortCode()]);
        $foreignRows['library/return']=insert($db,"INSERT INTO library_issues(school_id,book_id,student_id,borrower_type,issue_date,due_date,issued_by) VALUES (?,?,?,'student','2026-12-01','2026-12-19',?)",[$outside,$fb,$foreignLearner,$actor]);
        $roleFindings = compact('foreignRows','targets','foreignUserCode','guardian','outsideGuardian','lessonFile','noticeFile','peerSubmission','ownNotification','grantChecks','foreignLearner','foreignGrade','otherClass','outsideSubject','unassignedClass','otherSubjectMark','driver','visibleHealth','hiddenHealth','linked','unlinked','draft','assignment','assignedExam','unassignedExam','otherSubjectExam',
            'teacherProfiles','hiddenSubject','outOfClassAssignment','ownRoute','otherRoute','ownVehicle','otherDriver');
    }
}
$announcementGroups = [];
if ($announcementTargeting || $guardianRequests) {
    $db->prepare("UPDATE students SET grade='Grade 6' WHERE id IN (?,?)")->execute([$students['learner'],$students['outsider']]);
    $groupStudent = insert($db,'INSERT INTO students (school_id,user_id,first_name,last_name,grade,student_code) VALUES (?,?,?,?,?,?)',
        [$school,$ids['groupLearner'],'Club Learner','Test','Grade 7',substr(bin2hex(random_bytes(7)),0,13)]);
    $getCode->execute([$groupStudent]);
    $studentCodes['groupLearner'] = $getCode->fetchColumn();
    $parent = insert($db, 'INSERT INTO parents (school_id,user_id,first_name,last_name) VALUES (?,?,?,?)', [$school,$ids['groupGuardian'],'Club','Guardian']);
    insert($db, "INSERT INTO student_parents (student_id,parent_id,relation) VALUES (?,?,'guardian')", [$groupStudent,$parent]);
    if ($announcementTargeting) {
        $group = insert($db, 'INSERT INTO contact_groups(school_id,name,created_by) VALUES (?,?,?)', [$school,'Robotics Club',$ids['facilitator']]);
        $outsideGroup = insert($db, 'INSERT INTO contact_groups(school_id,name,created_by) VALUES (?,?,?)', [$outside,'Robotics Club',$ids['outsideAdmin']]);
        $clubContact = insert($db, "INSERT INTO contacts(school_id,first_name,contact_type,source_type,source_id)
            VALUES (?,?,'student','student',?)", [$school,'Club Learner',$groupStudent]);
        $manual = insert($db, "INSERT INTO contacts(school_id,user_id,first_name,email,contact_type,source_type)
            VALUES (?,?,?,?,'student','manual')", [$school,$ids['learner'],'First Learner','learner@learning.test']);
        foreach ([$clubContact,$manual] as $contact) {
            insert($db, 'INSERT INTO contact_group_members(group_id,contact_id) VALUES (?,?)', [$group,$contact]);
        }
        $announcementGroups = ['local'=>$group,'outside'=>$outsideGroup];
    }
}
if ($smallSchool) {
    $educator=insert($db,"INSERT INTO teachers(school_id,user_id,first_name,last_name,teacher_code) VALUES (?,?,'Valley','Teacher','ValleyProf001')",[$smallSchool,$ids['smallTeacher']]);
    $groupId=insert($db,"INSERT INTO classes(school_id,name,class_code,class_teacher_id) VALUES (?, 'Grade 10A','ValleyRoom001',?)",[$smallSchool,$educator]);
    foreach (['Mathematics','Natural sciences'] as $i=>$label) {
        $unit=insert($db,'INSERT INTO subjects(school_id,name,subject_code) VALUES (?,?,?)',[$smallSchool,$label,'ValleyArea00'.$i]);
        insert($db,'INSERT INTO teacher_classes (teacher_id,class_id,subject_id) VALUES (?,?,?)',[$educator,$groupId,$unit]);
        insert($db,'INSERT INTO teacher_subjects (teacher_id,subject_id) VALUES (?,?)',[$educator,$unit]);
    }
    $guardianId=insert($db,"INSERT INTO parents(school_id,user_id,first_name,last_name) VALUES (?,?,'Valley','Guardian')",[$smallSchool,$ids['smallGuardian']]);
    $pupil=insert($db,"INSERT INTO students(school_id,class_id,first_name,last_name,student_code) VALUES (?,?,'River','Fiction','ValleyPupil01')",[$smallSchool,$groupId]);
    insert($db,"INSERT INTO student_parents(student_id,parent_id,relation) VALUES (?,?,'guardian')",[$pupil,$guardianId]);
}
echo json_encode(compact('tokens','preserved','smallSchool','opsRecords','governance','governanceAdminCode','guardianRequests','testRoleProfiles','writeRoleFixture','profileSchools','class','code','students','teacher','subject','schoolNotices','studentCodes','announcementTargeting','announcementGroups','roleFindings','sampleAuditVersion','sampleDriver','workspaceImprovements')+['migrations'=>count($first),'prior_migrations'=>$priorCount], JSON_THROW_ON_ERROR);
