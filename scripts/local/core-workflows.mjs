import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const base=(process.env.ACADEMIXY_TEST_BASE||'http://127.0.0.1:8090')+'/api';
const accounts=JSON.parse(await readFile(root+'storage/local/test-accounts.json','utf8'));
const run='T'+Date.now().toString(36);const results=[];const ids={};
const admin=accounts.find(a=>a.role==='admin');
const login=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(admin)});
const token=(await login.json()).data.token;
async function call(method,path,body){const r=await fetch(base+path,{method,headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(10000)});let j;try{j=await r.json();}catch{throw Error(`${method} ${path}: non-JSON HTTP ${r.status}`);}if(!r.ok||j.success===false)throw Error(`${method} ${path}: HTTP ${r.status} ${j.message}`);return j;}
function unwrap(j){let d=j;while(d && !Array.isArray(d)&&Object.hasOwn(d,'data'))d=d.data;return d;}
async function test(name,fn){try{await fn();results.push({name,status:'PASS'});console.log('PASS '+name);}catch(e){results.push({name,status:'FAIL',message:e.message});console.log('FAIL '+name+': '+e.message);}}
async function create(key,path,payload){const j=unwrap(await call('POST',path,payload));assert.ok(j?.id,`No created id for ${key}`);ids[key]=Number(j.id);return j;}
async function updateRead(key,path,fields){assert.ok(ids[key],`${key} creation required`);await call('PUT',path+'/'+ids[key],fields);const d=unwrap(await call('GET',path+'/'+ids[key]));for(const[k,v]of Object.entries(fields))assert.equal(String(d[k]),String(v),`${key}.${k} persisted`);}
await test('Create parent',()=>create('parent','/parents',{first_name:'Parent'+run,last_name:'Test',email:run+'parent@example.test',phone:'+27820000000'}));
await test('Create teacher',()=>create('teacher','/teachers',{first_name:'Teacher'+run,last_name:'Test',email:run+'teacher@example.test',password:'LocalTestOnly!42'}));
await test('Create class',()=>create('class','/classes',{name:'Class '+run,grade:'8',academic_year:2026}));
await test('Create subject',()=>create('subject','/subjects',{name:'Subject '+run,code:run}));
await test('Create student and parent relation',()=>create('student','/students',{first_name:'Student'+run,last_name:'Test',email:run+'student@example.test',password:'LocalTestOnly!42',class_id:ids.class,parent_id:ids.parent,grade:'8'}));
await test('Create staff',()=>create('staff','/staff',{first_name:'Staff'+run,last_name:'Test',email:run+'staff@example.test',department:'Administration',position:'Assistant',hire_date:'2026-01-01'}));
for(const[key,path,fields]of [['parent','/parents',{first_name:'UpdatedParent'+run}],['teacher','/teachers',{first_name:'UpdatedTeacher'+run}],['class','/classes',{name:'UpdatedClass '+run}],['subject','/subjects',{name:'UpdatedSubject '+run}],['student','/students',{first_name:'UpdatedStudent'+run}],['staff','/staff',{first_name:'UpdatedStaff'+run}]])await test('Update/readback '+key,()=>updateRead(key,path,fields));
await test('Create exam',()=>create('exam','/exams',{name:'Exam '+run,exam_type:'class_test',subject_id:ids.subject,class_id:ids.class,date:'2026-11-11',total_marks:100,term:4,academic_year:2026}));
await test('Exam marks persist as grades',async()=>{assert.ok(ids.exam&&ids.student);await call('POST',`/exams/${ids.exam}/marks`,{marks:[{student_id:ids.student,marks_obtained:75,expected_revision:null}]});const g=await call('GET',`/grades?student_id=${ids.student}`);assert.ok(JSON.stringify(g).includes('75'));});
await test('Create assignment',()=>create('assignment','/assignments',{title:'Assignment '+run,subject_id:ids.subject,class_id:ids.class,teacher_id:ids.teacher,due_date:'2026-11-20',total_marks:50}));
await test('Update/readback assignment',()=>updateRead('assignment','/assignments',{title:'Updated '+run}));
await test('Create timetable',()=>create('timetable','/timetable',{class_id:ids.class,subject_id:ids.subject,teacher_id:ids.teacher,day_of_week:'monday',start_time:'08:00:00',end_time:'09:00:00',room:run}));
await test('Create attendance',()=>create('attendance','/attendance',{student_id:ids.student,date:'2026-11-10',status:'present',period:'full_day'}));
await test('Attendance duplicate refused',async()=>{const r=await fetch(base+'/attendance',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({student_id:ids.student,date:'2026-11-10',status:'present'})});assert.equal(r.status,409);});
await test('Create task',()=>create('task','/tasks',{title:'Task '+run,assignee_id:ids.staff,priority:'high',due_date:'2026-11-20'}));
await test('Update/readback task',()=>updateRead('task','/tasks',{status:'completed'}));
await test('Create library book',()=>create('book','/library/books',{title:'Book '+run,author:'Test Author',total_copies:2}));
await test('Issue/return library book',async()=>{assert.ok(ids.book&&ids.student);await call('POST','/library/issue',{book_id:ids.book,student_id:ids.student,borrower_type:'student'});const issues=unwrap(await call('GET','/library/issues'));const rows=Array.isArray(issues)?issues:issues.issues;const issue=rows.find(i=>Number(i.book_id)===ids.book);assert.ok(issue);await call('POST',`/library/return/${issue.id}`,{});const books=unwrap(await call('GET','/library/books?limit=100'));const book=books.find(b=>Number(b.id)===ids.book);assert.equal(Number(book.available_copies),2);});
await test('Create health record',()=>create('health','/health-records',{student_id:ids.student,record_type:'checkup',record_date:'2026-11-10',description:'Synthetic checkup',notes:run}));
await test('Update/readback health',()=>updateRead('health','/health-records',{notes:'Updated '+run}));
await test('Create discipline record',()=>create('discipline','/discipline',{student_id:ids.student,incident_type:'minor',description:'Synthetic '+run}));
await test('Create event',()=>create('event','/events',{title:'Event '+run,start_date:'2026-11-20',event_type:'academic',location:'School hall'}));
await test('Update/readback event',()=>updateRead('event','/events',{title:'UpdatedEvent '+run}));
await test('Create alumni',()=>create('alumni','/alumni',{first_name:'Alumni'+run,last_name:'Test',graduation_year:2025}));
await test('Create admission',()=>create('admission','/admissions',{first_name:'Applicant'+run,last_name:'Test',grade_applying:'8',parent_name:'Test Parent',parent_phone:'+27820000000'}));
await test('Create transport route',()=>create('route','/transport/routes',{route_name:'Route '+run,pickup_points:['School']}));
await test('Create transport vehicle',()=>create('vehicle','/transport/vehicles',{vehicle_number:run,vehicle_type:'bus',capacity:20,route_id:ids.route}));
await test('Invalid foreign school refused',async()=>{const r=await fetch(base+'/students',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({first_name:'Denied',last_name:'Test',school_id:99999})});assert.equal(r.status,403);});
await test('Invalid relationship refused',async()=>{const r=await fetch(base+'/students',{method:'POST',headers:{Authorization:`Bearer ${token}`,'Content-Type':'application/json'},body:JSON.stringify({first_name:'Denied',last_name:'Test',class_id:99999})});assert.equal(r.status,422);});
await writeFile(root+'storage/local/core-workflows.json',JSON.stringify({at:new Date().toISOString(),run,ids,results},null,2));
if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
