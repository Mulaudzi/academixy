import fs from 'node:fs';
import crypto from 'node:crypto';
import process from 'node:process';

const read = path => fs.readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const manifest=JSON.parse(read('api/database/canonical-manifest.json'));
const history=JSON.parse(read('api/database/canonical-pre-platform-workflows-manifest.json'));
const migration=read('api/database/migrations/20261121_platform_workflows.php');
const controller=read('api/controllers/OpportunityController.php');
const rbac=read('api/middleware/RBACMiddleware.php');
const routes=read('api/routes/api.php');
const page=read('src/pages/Opportunities.tsx');
const menu=read('src/config/roleMenuConfig.ts');
const resourcePage=read('src/components/core/ResourcePage.tsx');
const student=read('api/controllers/StudentController.php');
const admission=read('api/controllers/AdmissionController.php');
const peopleImport=read('api/controllers/PeopleImportController.php');
const classes=read('api/controllers/ClassController.php');
const notifications=read('api/controllers/NotificationController.php');
const subjects=read('api/controllers/SubjectController.php');
const teachers=read('api/controllers/TeacherController.php');
const parents=read('api/controllers/ParentController.php');
const staff=read('api/controllers/StaffController.php');
const assignments=read('api/controllers/AssignmentController.php');
const exams=read('api/controllers/ExamController.php');
const gradeWriter=read('api/services/ExamGradeWriter.php');
const grades=read('api/controllers/GradeController.php');
const attendance=read('api/controllers/AttendanceController.php');
const timetable=read('api/controllers/TimetableController.php');
const events=read('api/controllers/EventController.php');
const coreScope=read('api/middleware/CoreScope.php');
const drivers=read('api/controllers/DriverController.php');
const rooms=read('api/controllers/RoomController.php');
const health=read('api/controllers/HealthController.php');
const discipline=read('api/controllers/DisciplineController.php');
const alumni=read('api/controllers/AlumniController.php');
const library=read('api/controllers/LibraryController.php');
const transport=read('api/controllers/TransportController.php');
const tasks=read('api/controllers/TasksController.php');
const reports=read('api/controllers/ReportController.php');
const users=read('api/controllers/UserManagementController.php');
const apiRoutes=read('api/routes/api.php');
const sha=value=>crypto.createHash('sha256').update(value).digest('hex');
const workflowEntry=manifest.migrations.find(entry=>entry.version==='20261121_platform_workflows');
const checks=[
  ['history pins sixteen predecessors',history.migrations.length===16&&JSON.stringify(manifest.migrations.slice(0,16))===JSON.stringify(history.migrations)],
  ['migration bytes are pinned',workflowEntry?.sha256===sha(migration)&&workflowEntry.dependencies?.['canonical-pre-platform-workflows-manifest.json']===sha(read('api/database/canonical-pre-platform-workflows-manifest.json'))],
  ['tenant-owned opportunity and outbox tables exist',migration.includes('CREATE TABLE opportunities')&&migration.includes('CREATE TABLE domain_events')&&migration.includes('FOREIGN KEY(school_id) REFERENCES schools(id)')],
  ['audience visibility is server enforced',controller.includes("status='published'")&&controller.includes('JSON_CONTAINS(audience_roles')&&controller.includes("$actor['role']")],
  ['writes and events share transactions',controller.includes('beginTransaction()')&&controller.includes('DomainEventService')&&controller.includes('rollBack()')],
  ['leadership manages and all roles view',rbac.includes("'opportunities.create' => [ROLE_ADMIN, ROLE_MASTER, ROLE_DEVELOPER]")&&rbac.includes("'opportunities.view' => [ROLE_DRIVER")],
  ['routes expose scoped lifecycle',routes.includes("'GET:opportunities'")&&routes.includes("'POST:opportunities'")&&routes.includes("'PUT:opportunities/{id}'")&&routes.includes("'DELETE:opportunities/{id}'")],
  ['UI supports draft publication lifecycle',page.includes("options:['draft','published','archived']")&&page.includes("row?.status==='archived'?['archived']")&&page.includes("row?.status==='published'?['published','archived']")&&resourcePage.includes('field.optionsFor?.(selected)')&&page.includes('Audience roles')&&page.includes('Apply / View details')&&page.includes('rel="noopener noreferrer"')],
  ['opportunity inputs are bounded and role controls match the API',controller.includes('valid http or https URL')&&controller.includes('must be at most 10000 characters')&&controller.includes("['admin','master','developer','owner']")&&controller.includes("$this->date($data['closes_at']??null,true)")&&controller.includes("$endOfDay?'23:59:59':'00:00:00'")&&controller.includes('assertTransition')&&controller.includes("'published'=>['published','archived']")&&controller.includes("'archived'=>['archived']")&&controller.includes("$row['is_open']")&&page.includes("'owner'")&&/label: "Campus Life",\s*roles: \["developer", "owner", "master", "admin", "teacher"\]/.test(menu)&&page.includes('multiple:true')&&resourcePage.includes('toggleOption')&&resourcePage.includes('aria-labelledby')],
  ['authoritative workflows emit durable events',student.includes("'student.created'")&&admission.includes("'admission.enrolled'")&&peopleImport.includes("'people_import.committed'")&&classes.includes("'class.created'")],
  ['class lifecycle is scoped and interoperable',['class.created','class.updated','class.archived'].every(event=>classes.includes(`'${event}'`))&&classes.includes('WHERE id = ? AND school_id = ? FOR UPDATE')&&coreScope.includes("'teacher_ids'=>['teachers','teacher_code']")],
  ['driver lifecycle is scoped and interoperable',['driver.created','driver.updated','driver.archived'].every(event=>drivers.includes(`'${event}'`))&&drivers.includes('WHERE id = ? AND school_id = ? FOR UPDATE')&&!drivers.includes("Error updating driver: ' . $e->getMessage()")],
  ['room lifecycle is scoped and interoperable',['room.created','room.updated','room.archived'].every(event=>rooms.includes(`'${event}'`))&&rooms.includes("$lock?' FOR UPDATE':''")&&rooms.includes('Room code is immutable')],
  ['health lifecycle is scoped, atomic and privacy-minimal',['health_record.created','health_record.updated','health_record.deleted'].every(event=>health.includes(`'${event}'`))&&health.includes('FROM students WHERE id=? AND school_id=?')&&health.includes('WHERE id=? AND school_id=? FOR UPDATE')&&!health.includes("$data['school_id']")&&health.split('\n').filter(line=>line.includes("['health_record_id'")).every(line=>!/(diagnosis|treatment|medication|notes)/.test(line))],
  ['discipline lifecycle is scoped, atomic and privacy-minimal',['discipline.created','discipline.updated','discipline.resolved','discipline.deleted','discipline.parent_notified'].every(event=>discipline.includes(`'${event}'`))&&discipline.includes('FROM students WHERE id=? AND school_id=?')&&discipline.includes('WHERE id=? AND school_id=? FOR UPDATE')&&!discipline.includes("$data['school_id']")&&discipline.split('\n').filter(line=>line.includes("['discipline_record_id'")).every(line=>!/(description|action_taken|resolution_notes)/.test(line))&&apiRoutes.includes("POST:discipline/{id}/mark-parent-notified")],
  ['alumni lifecycle is tenant scoped and interoperable',['alumni.created','alumni.updated','alumni.deleted'].every(event=>alumni.includes(`'${event}'`))&&alumni.includes('WHERE id=? AND school_id=? FOR UPDATE')&&alumni.includes('WHERE school_id=?')&&!alumni.includes("$data['school_id']")&&alumni.split('\n').filter(line=>line.includes("['alumni_id'")).every(line=>!/(first_name|last_name|email|phone|address)/.test(line))],
  ['library circulation is scoped, atomic and interoperable',['library.book_created','library.book_updated','library.book_deleted','library.book_issued','library.book_returned'].every(event=>library.includes(`'${event}'`))&&library.includes("requirePermission('library.update')")&&library.includes('FROM library_books WHERE id=? AND school_id=? FOR UPDATE')&&library.includes("WHERE id = ? AND school_id=? AND status = 'issued' FOR UPDATE")&&!library.includes("$data['school_id']")&&!library.includes("return $this->error($e->getMessage()")],
  ['transport lifecycle is server scoped and interoperable',['transport.route_created','transport.route_updated','transport.route_deleted','transport.vehicle_created','transport.vehicle_updated','transport.vehicle_deleted','transport.student_assigned'].every(event=>transport.includes(`'${event}'`))&&!transport.includes("$data['school_id']")&&transport.includes('WHERE id=? AND school_id=? FOR UPDATE')&&transport.includes("ta.status='active'")&&transport.includes('Duplicate active assignments require review')],
  ['task lifecycle enforces ownership and interoperability',['task.created','task.updated','task.completed','task.deleted'].every(event=>tasks.includes(`'${event}'`))&&tasks.includes('private function accessSql')&&tasks.includes('private function validStaffIds')&&tasks.includes('WHERE id=? AND school_id=? FOR UPDATE')&&tasks.split('\n').filter(line=>line.includes("['task_id'")).every(line=>!/(title|description)/.test(line))],
  ['reports use actor tenancy, reviewed generation and real data',reports.includes("requirePermission('reports.view')")&&reports.includes("requirePermission('reports.financial')")&&!reports.includes("$data['school_id']")&&!reports.includes("$params['school_id']")&&reports.includes("'report.generated'")&&reports.includes('private function dateRange')&&reports.includes('return $this->getDashboardStats($schoolId)')&&!reports.includes("'students_enrolled' => 450")&&!reports.includes('Mock AI predictions')&&apiRoutes.includes("'POST:reports'")&&apiRoutes.includes('Predictive analytics are not implemented')],
  ['user profiles are self or leadership scoped and atomic',users.includes('private function profileActor')&&users.includes('WHERE id = ? AND school_id=?')&&users.includes("'user.profile_updated'")&&users.includes('SELECT id,avatar,updated_at,created_at FROM users')&&!users.includes("return $this->apiResponse->error($e->getMessage())")],
  ['admission lifecycle is actor scoped and interoperable',['admission.created','admission.status_changed','admission.interview_scheduled','admission.enrolled','admission.deleted'].every(event=>admission.includes(`'${event}'`))&&['admissions.view','admissions.create','admissions.update','admissions.delete','admissions.enroll'].every(permission=>admission.includes(`'${permission}'`))&&admission.includes("WHERE a.id = ? AND a.school_id=?")&&admission.includes("DELETE FROM admissions WHERE id=? AND school_id=?")&&!admission.includes("$data['school_id']")&&admission.includes("'source'=>'admission'")&&admission.includes('ContactSyncService')],
  ['assignment lifecycle is scoped and interoperable',['assignment.created','assignment.updated','assignment.published','assignment.archived','assignment.submitted','assignment.graded'].every(event=>assignments.includes(`'${event}'`))&&assignments.includes('validReferences')&&assignments.includes("WHERE id=? AND school_id=? FOR UPDATE")&&!assignments.includes('DELETE FROM assignments')],
  ['assessment lifecycle is scoped and privacy-minimal',['exam.created','exam.updated','exam.completed','exam.archived'].every(event=>exams.includes(`'${event}'`))&&['grade.created','grade.updated'].every(event=>gradeWriter.includes(`'${event}'`))&&['grade.created','grade.updated','grade.archived'].every(event=>grades.includes(`'${event}'`))&&exams.includes('validContext')&&exams.includes('private function validate')&&exams.includes('WHERE id = ? AND school_id=?')&&!exams.includes("$data['school_id']")&&!exams.includes('DELETE FROM exams')&&grades.includes("WHERE id=? AND school_id=? FOR UPDATE")&&`${gradeWriter}\n${grades}`.split('\n').filter(line=>line.includes("['grade_id'")).every(line=>!/(marks_obtained|percentage|remarks)/.test(line))],
  ['attendance is role scoped, atomic and interoperable',['attendance.created','attendance.updated','attendance.deleted'].every(event=>attendance.includes(`'${event}'`))&&attendance.includes('studentForWrite')&&attendance.includes('A student may appear only once')&&attendance.includes('if($owns)$this->db->beginTransaction()')&&attendance.includes('a.school_id=s.school_id')&&attendance.includes("WHERE id = ? AND school_id=?")&&attendance.split('\n').filter(line=>line.includes("['attendance_id'")).every(line=>!/(status|remarks|date)/.test(line))],
  ['timetable lifecycle is actor scoped and interoperable',['timetable.created','timetable.updated','timetable.deleted'].every(event=>timetable.includes(`'${event}'`))&&timetable.includes('validReferences')&&timetable.includes("$data['school_id']=(int)$actor['school_id']")&&timetable.includes('WHERE id=? AND school_id=? FOR UPDATE')&&timetable.includes('DELETE FROM timetables WHERE id = ? AND school_id=?')&&!timetable.includes("['school_id', 'class_id'")],
  ['event lifecycle is recoverable and interoperable',['event.created','event.updated','event.archived'].every(event=>events.includes(`'${event}'`))&&events.includes('private function validate')&&events.includes("UPDATE events SET status = 'cancelled'")&&!events.includes('DELETE FROM events WHERE')&&events.includes('beginTransaction()')&&events.includes("WHERE id = ? AND school_id = ?")],
  ['subject lifecycle is scoped and interoperable',subjects.includes("'subject.created'")&&subjects.includes("'subject.updated'")&&subjects.includes("'subject.archived'")&&subjects.includes("'subject.teacher_assigned'")&&subjects.includes('AND school_id = ?')&&subjects.includes('sameSchoolPair')&&!subjects.includes('DELETE FROM subjects WHERE id = ?')],
  ['people lifecycles publish non-sensitive events',[
    [student,'student'],[teachers,'teacher'],[parents,'parent'],[staff,'staff'],
  ].every(([source,name])=>['created','updated','archived'].every(action=>source.includes(`'${name}.${action}'`)))&&![student,teachers,parents,staff].some(source=>/DomainEventService[\s\S]{0,500}(password|salary|medical_info)/.test(source))],
  ['published opportunities update related user notifications',controller.includes('notifyAudience')&&controller.includes('INSERT INTO notifications')&&notifications.includes('FROM notifications WHERE user_id=? AND school_id=?')&&!notifications.includes('sample notifications')],
];
for(const [name,ok] of checks)console.log(`${ok?'PASS':'FAIL'} ${name}`);
process.exit(checks.every(([,ok])=>ok)?0:1);
