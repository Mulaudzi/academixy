import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {waitForFixtureLoginBudget} from '../checkpoint5/login-budget.mjs';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw Error('Synthetic runner required');
const out=process.env.CHECKPOINT_ARTIFACT_DIR;assert.ok(out);await mkdir(out,{recursive:true});
const base='http://127.0.0.1:8095/api',actors=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8')),sessions={},results=[];
for(const role of ['admin','teacher','student','parent','staff','driver','owner','developer']){const a=actors[role];await waitForFixtureLoginBudget(a.email);const r=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:a.email,password:a.password})});assert.equal(r.status,200,'Login '+role);sessions[role]=(await r.json()).data;}
async function request(role,path){const r=await fetch(base+path,{headers:{Authorization:'Bearer '+sessions[role].token}});let body;try{body=await r.json();}catch{body=null;}return{status:r.status,body};}
async function test(name,fn){try{await fn();results.push({name,status:'PASS'});}catch(e){results.push({name,status:'FAIL',message:e.message});}console.log(results.at(-1).status+' '+name);await writeFile(out+'/results.json',JSON.stringify({scope:'Actual Apache/PHP/MariaDB authorization and report cohort readback; no publication acceptance',results},null,2));}
for(const role of ['student','parent','staff','driver','teacher'])for(const target of ['admin','master','developer'])await test(role+' cannot select '+target+' dashboard through URL',async()=>{const r=await request(role,'/dashboard/'+target+'/metrics');assert.equal(r.status,403);assert.deepEqual(r.body,{success:false,message:'Dashboard access denied',code:403});});
await test('Unknown dashboard role does not fall back to administrator',async()=>assert.equal((await request('student','/dashboard/unknown/metrics')).status,404));
await test('Administrator retains own legacy dashboard',async()=>{const r=await request('admin','/dashboard/admin/metrics');assert.equal(r.status,200);assert.equal(r.body.success,true);assert.ok(r.body.data.counts);});
await test('Explicit foreign-school query is refused',async()=>assert.equal((await request('admin','/dashboard/admin/metrics?school_id=987654')).status,403));
for(const path of ['/reports/stats/1','/dashboard/stats/1'])for(const role of ['student','parent','staff','driver','teacher'])await test(role+' cannot access financial legacy stats '+path,async()=>assert.equal((await request(role,path)).status,403));
for(const path of ['/reports/stats/987654','/dashboard/stats/987654'])await test('Administrator foreign-school legacy stats refused '+path,async()=>assert.equal((await request('admin',path)).status,403));
if(!process.argv.includes('--probe')){
 const sql=(query,params=[])=>{const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout).data;};
 const core=JSON.parse(await readFile('/runtime/test-accounts.json','utf8')),assigned=core.find(a=>a.role==='teacher');assert.ok(assigned);
 await waitForFixtureLoginBudget(assigned.email);const login=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(assigned)});assert.equal(login.status,200);sessions.assignedTeacher=(await login.json()).data;
 const classes=sql('SELECT DISTINCT class_id FROM grades WHERE school_id=? AND class_id IS NOT NULL ORDER BY class_id',[sessions.admin.user.school_id]);assert.ok(classes.length>=2,'Multiple real class cohorts required');
 const selected=Number(classes[0].class_id);
 for(const role of ['admin','teacher','assignedTeacher'])for(const filter of [{},{term:4},{class_id:selected},{term:4,class_id:selected}])await test(role+' academic aggregates match authorized filtered SQL '+JSON.stringify(filter),async()=>{
  const school=sessions[role].user.school_id,year=2026,user=sessions[role].user.id;
  const conditions=['g.school_id=?','g.academic_year=?'],args=[school,year];
  if(filter.term){conditions.push('g.term=?');args.push(filter.term);}
  if(filter.class_id){conditions.push('g.class_id=?');args.push(filter.class_id);}
  if(role!=='admin'){
   const permitted=sql('SELECT DISTINCT tc.class_id FROM teacher_classes tc JOIN teachers t ON t.id=tc.teacher_id WHERE t.user_id=? AND t.school_id=?',[user,school]).map(r=>Number(r.class_id));
   conditions.push(permitted.length?'g.class_id IN ('+permitted.map(()=>'?').join(',')+')':'1=0');args.push(...permitted);
  }
  const where=conditions.join(' AND '),rows=sql('SELECT g.grade_letter,COUNT(*) AS count FROM grades g WHERE '+where+' GROUP BY g.grade_letter ORDER BY g.grade_letter',args),total=rows.reduce((sum,r)=>sum+Number(r.count),0);
  const query=new URLSearchParams({year:String(year),...Object.fromEntries(Object.entries(filter).map(([k,v])=>[k,String(v)]))});
  const r=await request(role,'/reports/academic?'+query);assert.equal(r.status,200);assert.equal(r.body.success,true);const actual=r.body.data.grade_distribution;
  assert.deepEqual(actual.map(r=>[r.grade_letter,Number(r.count)]),rows.map(r=>[r.grade_letter,Number(r.count)]));for(const row of actual)assert.ok(Math.abs(Number(row.percentage)-Number(row.count)/total*100)<0.011);
  const expected=sql('SELECT sub.name AS subject_name,AVG(g.percentage) AS average,MIN(g.percentage) AS lowest,MAX(g.percentage) AS highest,COUNT(g.id) AS student_count FROM grades g JOIN subjects sub ON sub.id=g.subject_id WHERE '+where+' GROUP BY sub.id ORDER BY average DESC',args);
  const normalize=rows=>rows.map(r=>[r.subject_name,Number(r.average),Number(r.lowest),Number(r.highest),Number(r.student_count)]).sort((a,b)=>a[0].localeCompare(b[0]));assert.deepEqual(normalize(r.body.data.subject_averages),normalize(expected));
 });
 for(const role of ['student','parent','staff','driver'])await test(role+' cannot read staff academic aggregates',async()=>assert.equal((await request(role,'/reports/academic?year=2026')).status,403));
}
if(results.some(r=>r.status!=='PASS'))process.exitCode=1;
