import assert from 'node:assert/strict';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {waitForFixtureLoginBudget} from '../checkpoint5/login-budget.mjs';

// Real Apache/PHP + MariaDB read-only report assertions. No new academic policy.
// Run centrally inside the isolated checkpoint tests container, never against a host env.
if(process.env.ACADEMIXY_CHECKPOINT !== 'isolated-synthetic-v1') throw Error('Isolated synthetic runner required');
const out=process.env.CHECKPOINT_ARTIFACT_DIR;
assert.ok(out, 'Unique artifact directory is required');
await mkdir(out,{recursive:true});
const base='http://127.0.0.1:8095/api';
const results=[], sessions={};
const start='2000-01-01', end='2099-12-31';
const range='start_date='+start+'&end_date='+end;
const scope='Read-only actual PHP/Apache/MariaDB attendance report authorization and unchanged existing status arithmetic. Auth logins create normal session records; no attendance/grade/student fixture writes. No publication or financial acceptance.';
const sql=(query,params=[])=>{
 const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});
 assert.equal(r.status,0,'Synthetic read-only SQL bridge failed: '+r.stderr);
 const data=JSON.parse(r.stdout);assert.equal(data.success,true);return data.data;
};
async function request(role,path){
 const r=await fetch(base+path,{headers:sessions[role]?{Authorization:'Bearer '+sessions[role].token}:{}});
 let body;try{body=await r.json();}catch{body=null;}
 return {status:r.status,body};
}
async function test(name,fn){
 try{await fn();results.push({name,status:'PASS'});}catch(e){results.push({name,status:'FAIL',message:e.message});}
 console.log(results.at(-1).status+' '+name);
 await writeFile(out+'/results.json',JSON.stringify({scope,results},null,2));
}
function fingerprint(){
 const rows=sql('SELECT id,school_id,student_id,date,status,marked_by FROM attendance ORDER BY id');
 const students=sql('SELECT id,school_id,class_id,status FROM students ORDER BY id');
 const assignments=sql('SELECT teacher_id,class_id FROM teacher_classes ORDER BY teacher_id,class_id');
 return {attendance_rows:rows.length,student_rows:students.length,assignment_rows:assignments.length,sha256:createHash('sha256').update(JSON.stringify({rows,students,assignments})).digest('hex')};
}

try{
 const actors=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8'));
 const accounts=JSON.parse(await readFile('/runtime/test-accounts.json','utf8'));
 const security=JSON.parse(await readFile('/runtime/security-fixtures.json','utf8'));
 const assigned=accounts.find(x=>x.role==='teacher');
 assert.ok(assigned,'Assigned teacher fixture required; coverage is not silently skipped');
 const selected={admin:actors.admin,unassignedTeacher:actors.teacher,assignedTeacher:assigned,student:actors.student,parent:actors.parent,staff:actors.staff,driver:actors.driver};
 for(const [name,a] of Object.entries(selected)){
  assert.ok(a?.email&&a?.password,'Missing fixture '+name);await waitForFixtureLoginBudget(a.email);
  const r=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:a.email,password:a.password})});
  assert.equal(r.status,200,'Login '+name);const b=await r.json();assert.equal(b.success,true);sessions[name]=b.data;
 }
 const before=fingerprint();
 const school=Number(sessions.admin.user.school_id);
 for(const name of ['assignedTeacher','unassignedTeacher'])assert.equal(Number(sessions[name].user.school_id),school,'Same-school fixture '+name);
 const userId=name=>Number(sessions[name].user.id);
 const classIds=name=>sql('SELECT DISTINCT tc.class_id FROM teacher_classes tc JOIN teachers t ON t.id=tc.teacher_id WHERE t.school_id=? AND t.user_id=? ORDER BY tc.class_id',[school,userId(name)]).map(r=>Number(r.class_id));
 const assignedClasses=classIds('assignedTeacher'),unassignedClasses=classIds('unassignedTeacher');
 const schoolStudents=sql("SELECT id,class_id FROM students WHERE school_id=? AND status='active' ORDER BY id",[school]);
 const withStudents=[...new Set(schoolStudents.filter(s=>s.class_id!==null).map(s=>Number(s.class_id)))];
 const positiveClass=withStudents.find(id=>assignedClasses.includes(id));
 const negativeClass=withStudents.find(id=>!assignedClasses.includes(id));
 await test('Fixtures prove assigned and unassigned teacher coverage with populated same-school classes',()=>{
  assert.ok(assignedClasses.length>0,'Assigned teacher must have a real class assignment');assert.equal(unassignedClasses.length,0,'Unassigned actor unexpectedly has classes');
  assert.ok(positiveClass,'Assigned class needs active synthetic students');assert.ok(negativeClass,'Unassigned class needs active synthetic students');assert.ok(schoolStudents.length>0);
 });
 function oracle(name,classId){
  // Determine permitted identities independently, before computing attendance counts.
  const teacher=name!=='admin';const allowed=new Set(teacher?classIds(name):withStudents);
  const students=schoolStudents.filter(s=>(!teacher||allowed.has(Number(s.class_id)))&&(classId===undefined||Number(s.class_id)===classId));
  const statuses=sql('SELECT student_id,status FROM attendance WHERE school_id=? AND date>=? AND date<=? ORDER BY student_id,id',[school,start,end]);
  return students.map(s=>{
   const marks=statuses.filter(a=>Number(a.student_id)===Number(s.id));
   const present=marks.filter(a=>a.status==='present').length;
   return {student_id:Number(s.id),present_days:present,absent_days:marks.filter(a=>a.status==='absent').length,late_days:marks.filter(a=>a.status==='late').length,total_days:marks.length,attendance_rate:marks.length?present/marks.length*100:null};
  }).sort((a,b)=>a.student_id-b.student_id);
 }
 async function compare(name,classId){
  const r=await request(name,'/reports/attendance?'+range+(classId===undefined?'':'&class_id='+classId));
  assert.equal(r.status,200);assert.equal(r.body?.success,true);assert.ok(Array.isArray(r.body.data));
  const expected=oracle(name,classId);const actual=r.body.data.map(row=>({student_id:Number(row.student_id),present_days:Number(row.present_days),absent_days:Number(row.absent_days),late_days:Number(row.late_days),total_days:Number(row.total_days),attendance_rate:row.attendance_rate===null?null:Number(row.attendance_rate)})).sort((a,b)=>a.student_id-b.student_id);
  assert.deepEqual(actual.map(r=>r.student_id),expected.map(r=>r.student_id),'Returned student identity set must equal independently authorized SQL cohort');
  for(let i=0;i<expected.length;i++){
   const {attendance_rate:a,...ar}=actual[i],{attendance_rate:e,...er}=expected[i];assert.deepEqual(ar,er);
   if(e===null)assert.equal(a,null);else assert.ok(a!==null&&Math.abs(a-e)<0.011,'Existing present/total percentage must match raw attendance statuses');
  }
 }
 for(const name of ['admin','assignedTeacher','unassignedTeacher'])await test(name+' unfiltered attendance report equals authorized active SQL cohort',()=>compare(name));
 for(const name of ['admin','assignedTeacher','unassignedTeacher']){
  await test(name+' assigned-class filter preserves authorized SQL identity set',async()=>{assert.ok(positiveClass);await compare(name,positiveClass);});
  await test(name+' unassigned-class filter does not expand teacher access',async()=>{assert.ok(negativeClass);await compare(name,negativeClass);});
 }
 for(const name of ['admin','assignedTeacher','unassignedTeacher'])await test(name+' foreign-school report override is refused',async()=>assert.equal((await request(name,'/reports/attendance?'+range+'&school_id='+security.school2)).status,403));
 for(const name of ['admin','assignedTeacher'])await test(name+' foreign-class report filter is refused before aggregation',async()=>assert.equal((await request(name,'/reports/attendance?'+range+'&class_id='+security.foreignClass)).status,422));
 for(const name of ['student','parent','staff','driver'])await test(name+' cannot read staff attendance report aggregates',async()=>assert.equal((await request(name,'/reports/attendance?'+range)).status,403));
 await test('Anonymous attendance report is refused',async()=>assert.equal((await request(null,'/reports/attendance?'+range)).status,401));
 await test('All attendance/student/assignment data remains unchanged',()=>assert.deepEqual(fingerprint(),before));
 await writeFile(out+'/readback-summary.json',JSON.stringify({scope,school,assigned_class_count:assignedClasses.length,unassigned_class_count:unassignedClasses.length,active_student_count:schoolStudents.length,positive_class:positiveClass,negative_class:negativeClass,before,after:fingerprint()},null,2));
}catch(e){await test('Setup and fixture admission',()=>{throw e;});}
if(results.some(r=>r.status!=='PASS'))process.exitCode=1;
