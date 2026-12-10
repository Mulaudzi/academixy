<?php
if (PHP_SAPI !== 'cli' || getenv('APP_ENV') !== 'local') exit(1);
require __DIR__.'/../../api/config/db.php';
require __DIR__.'/../../api/middleware/AuthMiddleware.php';
require __DIR__.'/../../api/database/CanonicalMigrator.php';
$db = getDB();
if ($db->query('SELECT DATABASE()')->fetchColumn() !== 'academixy_local_learning' || CanonicalMigrator::tables($db)) exit(2);
$priorCount = 0;
if (($argv[1] ?? '') === '--upgrade-last') {
    $prior = CanonicalMigrator::manifest();
    $last = array_pop($prior['migrations']);
    if (!in_array($last['version'] ?? null, ['20261130_learning_classrooms','20261202_school_class_notices','20261202_school_notice_lifecycle','20261202_school_announcement_targeting','20261203_school_announcement_delivery','20261203_guardian_requests','20261204_school_governance'], true)) exit(3);
    $applied = CanonicalMigrator::apply($db,$prior)['migrations'];
    $priorCount = count($prior['migrations']);
    if (array_column($applied,'status') !== array_fill(0,$priorCount,'APPLIED')) exit(3);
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
if (array_column($first,'status') !== $expected
    || array_column($replay,'status') !== array_fill(0,count($first),'ALREADY_APPLIED')) exit(3);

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
foreach ($people as $handle=>[$role,$schoolId,$name]) {
    $email = $handle === 'owner' ? 'admin@academy.test' : $handle.'@learning.test';
    $id = insert($db, "INSERT INTO users (first_name,last_name,email,password,user_code,school_id,status) VALUES (?,?,?,?,?,?,'active')",
        [$name,'Test',$email,password_hash(bin2hex(random_bytes(32)),PASSWORD_DEFAULT),substr(bin2hex(random_bytes(7)),0,13),$schoolId]);
    $db->prepare('INSERT INTO user_roles (user_id,role_id) SELECT ?,id FROM roles WHERE role_name=?')->execute([$id,$role]);
    $ids[$handle] = $id;
    $proof = ['issuer'=>'https://auth.fixture.test','sub'=>bin2hex(random_bytes(16))];
    if (in_array($handle,['owner','facilitator'],true)) {
        $db->prepare('UPDATE users SET identity_issuer=?,identity_subject=?,email_verified_at=NOW() WHERE id=?')
            ->execute([$proof['issuer'],$proof['sub'],$id]);
    }
    $tokens[$handle] = AuthMiddleware::generateToken($id,$email,$role,$schoolId,$proof);
    if ($handle === 'owner' && in_array('--write-test-roles', $argv, true)) {
        $tokens['testRoleRevocationOwner'] = AuthMiddleware::generateToken($id,$email,$role,$schoolId,$proof);
    }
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
echo json_encode(compact('tokens','governance','governanceAdminCode','guardianRequests','testRoleProfiles','writeRoleFixture','profileSchools','class','code','students','teacher','subject','schoolNotices','studentCodes','announcementTargeting','announcementGroups')+['migrations'=>count($first),'prior_migrations'=>$priorCount], JSON_THROW_ON_ERROR);
