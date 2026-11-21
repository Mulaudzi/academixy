import {withRevisions} from '../checkpoint8/compat-revisions.mjs';
import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw Error('Isolated realm required');
const base='http://127.0.0.1:8095/api',out=process.env.CHECKPOINT_ARTIFACT_DIR,tag='cp3c'+Date.now();
const accounts=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8')),core=JSON.parse(await readFile('/runtime/test-accounts.json','utf8')),fixture=JSON.parse(await readFile('/runtime/security-fixtures.json','utf8')),schools=JSON.parse(await readFile('/runtime/checkpoint3-schools.json','utf8'));
const tokens={},results=[],ids={},password='SyntheticOnlyAction!42';
const sql=(query,params=[])=>{const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0,'Read-only actual MariaDB required');return JSON.parse(r.stdout).data;};
function unwrap(body){while(body&&!Array.isArray(body)&&typeof body.data==='object'&&body.data!==null)body=body.data;return body;}
async function request(role,method,path,data){data=withRevisions(method,path,data,sql);const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(tokens[role]?{Authorization:'Bearer '+tokens[role]}:{})},body:data===undefined?undefined:JSON.stringify(data)});return{status:r.status,body:await r.json()};}
async function ok(role,method,path,data){const r=await request(role,method,path,data);assert.ok(r.status<400&&r.body.success!==false,method+' '+path+' '+r.status+' '+r.body.message);return unwrap(r.body);}
async function login(credentials){const r=await request(null,'POST','/auth/login',credentials);assert.equal(r.status,200);return r.body.data;}
for(const role of ['admin','developer','teacher','parent','staff','student'])tokens[role]=(await login(accounts[role])).token;
for(const role of ['teacher','student','parent'])tokens['core-'+role]=(await login(core.find(a=>a.role===role))).token;
async function test(area,name,fn){try{await fn();results.push({area,name,status:'PASS'});}catch(error){results.push({area,name,status:'FAIL',message:error.message});}console.log(results.at(-1).status+' '+area+' '+name+(results.at(-1).message?' '+results.at(-1).message:''));await writeFile(out+'/action-results.json',JSON.stringify({scope:'Selected real HTTP actions with read-only MariaDB assertions; no financial/payroll/provider operations',results},null,2));}
await test('school','Signed school contexts isolate records and refuse unlinked or forged selection',async()=>{
 const selected=await ok('developer','POST','/auth/switch-school',{school_id:schools.linked});tokens.linked=selected.token;
 const created=await ok('linked','POST','/classes',{name:tag+' foreign',grade:'8'});ids.foreignClass=Number(created.id);assert.equal(Number(sql('SELECT school_id FROM classes WHERE id=?',[ids.foreignClass])[0].school_id),schools.linked);
 assert.equal((await request('admin','GET','/classes/'+ids.foreignClass)).status,404);
 assert.equal((await request('developer','POST','/auth/switch-school',{school_id:schools.unlinked})).status,403);
 assert.equal((await request('admin','POST','/classes',{name:'Denied',grade:'8',school_id:schools.linked})).status,403);
});
await test('users','Role administration refuses unauthorized and privilege-escalating requests without persistence',async()=>{
 const before=sql('SELECT role_id FROM user_roles WHERE user_id=? ORDER BY role_id',[accounts.target.id]);
 const roleId=sql("SELECT id FROM roles WHERE role_name='master'")[0].id;
 assert.equal((await request('teacher','POST','/users/'+accounts.target.code+'/roles',{role_id:roleId})).status,403);
 assert.equal((await request('admin','POST','/users/'+accounts.target.code+'/roles',{role_id:roleId})).status,403);
 assert.deepEqual(sql('SELECT role_id FROM user_roles WHERE user_id=? ORDER BY role_id',[accounts.target.id]),before);
});
await test('school','Revoked and restored membership cannot revive old access or refresh tokens',async()=>{
 const data={first_name:'CP3C',last_name:'Membership',email:'cp3c-membership-'+Date.now()+'@checkpoint3.test',password,role:'staff'};
 const user=await ok('admin','POST','/users',data);await writeFile('/runtime/checkpoint3c-subject.json',JSON.stringify({id:user.id,code:user.user_code}),{flag:'w'});
 const service=action=>{const r=spawnSync('php',['scripts/checkpoint3c/membership-fixture.php',action],{encoding:'utf8'});assert.equal(r.status,0,'Guarded real membership service');};
 service('grant');tokens.member=(await login(data)).token;
 const switched=await ok('member','POST','/auth/switch-school',{school_id:schools.linked});tokens.stale=switched.token;
 assert.equal((await request('stale','GET','/auth/me')).status,200);
 service('remove');assert.equal(sql('SELECT id FROM user_school_access WHERE user_id=? AND school_id=?',[user.id,schools.linked]).length,0);assert.equal((await request('stale','GET','/auth/me')).status,401);
 service('grant');assert.equal((await request('stale','GET','/auth/me')).status,401);assert.equal((await request(null,'POST','/auth/refresh',{refresh_token:switched.refresh_token})).status,401);
 tokens.member=(await login(data)).token;assert.equal((await request('member','POST','/auth/switch-school',{school_id:schools.linked})).status,200);
});
await test('relationships','Parent and student creation persist their relationship and family visibility',async()=>{
 ids.class=Number((await ok('admin','POST','/classes',{name:tag,grade:'8',capacity:5000,class_teacher_id:fixture.teacher})).id);
 const parentData={first_name:'CP3C',last_name:'Parent',email:tag+'parent@checkpoint3.test',password};ids.parent=Number((await ok('admin','POST','/parents',parentData)).id);tokens.newParent=(await login(parentData)).token;
 ids.student=Number((await ok('admin','POST','/students',{first_name:tag,last_name:'Child',email:tag+'child@checkpoint3.test',password,class_id:ids.class,parent_id:ids.parent,grade:'8'})).id);
 assert.equal(sql('SELECT student_id FROM student_parents WHERE student_id=? AND parent_id=?',[ids.student,ids.parent]).length,1);
 assert.equal((await request('newParent','GET','/students/'+ids.student)).status,200);
 assert.equal((await request('newParent','GET','/students/'+fixture.student)).status,403);
 assert.equal((await request('newParent','GET','/students/'+fixture.foreign)).status,404);
});
await test('relationships','Invalid and foreign parent/class references cannot create records',async()=>{
 const before=sql('SELECT COUNT(*) AS n FROM students')[0].n;
 assert.equal((await request('admin','POST','/students',{first_name:'Denied',last_name:tag,parent_id:99999999})).status,422);
 assert.equal((await request('admin','POST','/students',{first_name:'Denied',last_name:tag,class_id:ids.foreignClass})).status,422);
 assert.equal(sql('SELECT COUNT(*) AS n FROM students')[0].n,before);
});
await test('attendance','Authorized marking/correction persists while invalid, parent and foreign requests fail',async()=>{
 ids.attendance=Number((await ok('admin','POST','/attendance',{student_id:ids.student,date:'2026-10-20',status:'present'})).id);
 await ok('admin','PUT','/attendance/'+ids.attendance,{status:'late',remarks:tag});assert.equal(sql('SELECT status FROM attendance WHERE id=?',[ids.attendance])[0].status,'late');
 assert.equal((await request('newParent','PUT','/attendance/'+ids.attendance,{status:'absent'})).status,403);
 assert.equal((await request('admin','PUT','/attendance/'+ids.attendance,{status:'invalid'})).status,400);
 assert.equal((await request('admin','POST','/attendance',{student_id:fixture.foreign,date:'2026-10-20',status:'present'})).status,422);
 assert.equal(sql('SELECT status FROM attendance WHERE id=?',[ids.attendance])[0].status,'late');
});
await test('attendance','Concurrent duplicate marking yields one row, one success and one controlled conflict',async()=>{
 const body={student_id:ids.student,date:'2026-10-21',status:'present'};
 const responses=await Promise.all([request('admin','POST','/attendance',body),request('admin','POST','/attendance',body)]);assert.deepEqual(responses.map(r=>r.status).sort(),[201,409]);
 assert.equal(sql('SELECT id FROM attendance WHERE student_id=? AND date=?',[ids.student,body.date]).length,1);
});
await test('admissions','Enrollment validates acceptance, persists once under concurrency and denies ordinary roles',async()=>{
 const admission=await ok('admin','POST','/admissions',{first_name:tag,last_name:'Applicant',grade_applying:'8',date_of_birth:'2012-01-01',parent_name:'CP3C Parent',parent_phone:'+27000000001'});ids.admission=Number(admission.id);
 assert.equal((await request('admin','POST',`/admissions/${ids.admission}/enroll`,{})).status,404);
 assert.equal((await request('teacher','PUT',`/admissions/${ids.admission}/status`,{status:'accepted'})).status,403);
 await ok('admin','PUT',`/admissions/${ids.admission}/status`,{status:'accepted'});
 const responses=await Promise.all([request('admin','POST',`/admissions/${ids.admission}/enroll`,{}),request('admin','POST',`/admissions/${ids.admission}/enroll`,{})]);assert.equal(responses.filter(r=>r.status===200).length,1);assert.ok(responses.every(r=>r.status===200||[400,404,422].includes(r.status)));
 assert.equal(sql('SELECT status FROM admissions WHERE id=?',[ids.admission])[0].status,'enrolled');assert.equal(sql('SELECT id FROM students WHERE first_name=? AND last_name=?',[tag,'Applicant']).length,1);
});
await test('exams','Teacher marks persist, student/parent see linked results and invalid batches leave no partial write',async()=>{
 ids.subject=Number((await ok('admin','POST','/subjects',{name:tag,code:tag})).id);
 const subjects=sql('SELECT subject_id FROM teacher_subjects WHERE teacher_id=?',[fixture.teacher]).map(r=>Number(r.subject_id));await ok('admin','PUT','/teachers/'+fixture.teacher,{subject_ids:[...new Set([...subjects,ids.subject])]});
 ids.exam=Number((await ok('admin','POST','/exams',{name:tag,exam_type:'class_test',subject_id:ids.subject,class_id:fixture.class,date:'2026-11-12',total_marks:100,term:4})).id);
 await ok('core-teacher','POST',`/exams/${ids.exam}/marks`,{marks:[{student_id:fixture.student,marks_obtained:83}]});
 assert.equal(Number(sql('SELECT marks_obtained FROM grades WHERE exam_id=? AND student_id=?',[ids.exam,fixture.student])[0].marks_obtained),83);
 for(const role of ['core-student','core-parent']){const visible=await ok(role,'GET','/grades?student_id='+fixture.student);assert.ok(Array.isArray(visible)&&visible.some(row=>Number(row.exam_id)===ids.exam&&Number(row.marks_obtained)===83));}
 const bad=await request('core-teacher','POST',`/exams/${ids.exam}/marks`,{marks:[{student_id:fixture.student,marks_obtained:90},{student_id:fixture.student,marks_obtained:101}]});assert.equal(bad.status,422);assert.equal(Number(sql('SELECT marks_obtained FROM grades WHERE exam_id=? AND student_id=?',[ids.exam,fixture.student])[0].marks_obtained),83);
 assert.equal((await request('core-parent','POST',`/exams/${ids.exam}/marks`,{marks:[{student_id:fixture.student,marks_obtained:1}]})).status,403);
});
await test('timetable','Class teacher assignment and timetable persist; interval and foreign references are rejected',async()=>{
 ids.timetableTeacher=Number((await ok('admin','POST','/teachers',{first_name:'CP3C',last_name:tag,email:tag+'teacher@checkpoint3.test',password})).id);
 assert.equal(Number(sql('SELECT class_teacher_id FROM classes WHERE id=?',[ids.class])[0].class_teacher_id),fixture.teacher);
 const body={class_id:ids.class,subject_id:ids.subject,teacher_id:ids.timetableTeacher,day_of_week:'sunday',start_time:'20:00',end_time:'21:00',room:tag};ids.timetable=Number((await ok('admin','POST','/timetable',body)).id);
 assert.equal(sql('SELECT room FROM timetables WHERE id=?',[ids.timetable])[0].room,tag);
 assert.equal((await request('admin','POST','/timetable',{...body,start_time:'22:00',end_time:'21:00'})).status,422);
 assert.equal((await request('admin','POST','/timetable',{...body,class_id:ids.foreignClass})).status,422);
 assert.equal((await request('parent','POST','/timetable',body)).status,403);
});
await test('timetable','Overlapping concurrent inserts serialize within a school without admitting two bookings',async()=>{
 const body={class_id:ids.class,subject_id:ids.subject,teacher_id:ids.timetableTeacher,day_of_week:'saturday',start_time:'20:00',end_time:'21:00',room:tag};
 const responses=await Promise.all([request('admin','POST','/timetable',body),request('admin','POST','/timetable',body)]);assert.deepEqual(responses.map(r=>r.status).sort(),[200,400]);assert.equal(sql("SELECT id FROM timetables WHERE class_id=? AND day_of_week='saturday'",[ids.class]).length,1);
});
await test('documents','Private document upload/download/delete uses actual bytes and rejects anonymous/foreign reads',async()=>{
 const form=new FormData(),text='Synthetic private CP3C '+tag;form.set('entity_type','student');form.set('entity_id',String(ids.student));form.set('access_level','private');form.set('file',new Blob([text],{type:'text/plain'}),'cp3c.txt');
 const uploaded=await fetch(base+'/uploads/file',{method:'POST',headers:{Authorization:'Bearer '+tokens.admin},body:form});assert.equal(uploaded.status,201);const data=(await uploaded.json()).data;const url='http://127.0.0.1:8095'+data.url;
 assert.equal(await(await fetch(url,{headers:{Authorization:'Bearer '+tokens.admin}})).text(),text);assert.equal((await fetch(url)).status,401);assert.equal((await fetch(url,{headers:{Authorization:'Bearer '+tokens.linked}})).status,404);
 const fileId=Number(data.id??sql('SELECT id FROM uploaded_files WHERE file_name=? ORDER BY id DESC LIMIT 1',['cp3c.txt'])[0].id);assert.equal(sql('SELECT id FROM uploaded_files WHERE id=?',[fileId]).length,1);await ok('admin','DELETE','/uploads/'+fileId);assert.ok(sql('SELECT deleted_at FROM uploaded_files WHERE id=?',[fileId])[0].deleted_at);
});
if(results.some(r=>r.status!=='PASS'))process.exitCode=1;
