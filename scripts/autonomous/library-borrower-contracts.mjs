// Narrow librarian picker contract. Read-only real PHP/MariaDB; never grants staff student profiles.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {waitForFixtureLoginBudget} from '../checkpoint5/login-budget.mjs';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1'||process.env.APP_ENV!=='local')throw Error('Isolated synthetic runner required');
const out=process.env.CHECKPOINT_ARTIFACT_DIR;if(!out)throw Error('CHECKPOINT_ARTIFACT_DIR required');await mkdir(out,{recursive:true});
const base='http://127.0.0.1:8095',actors=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8')),security=JSON.parse(await readFile('/runtime/security-fixtures.json','utf8')),sessions={},results=[];
const selected={...Object.fromEntries(['admin','staff','owner','master','developer','student','teacher','parent'].map(role=>[role,actors[role]])),foreignAdmin:security.otherAdmin};
for(const[role,a]of Object.entries(selected)){await waitForFixtureLoginBudget(a.email);const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:a.email,password:a.password})});assert.equal(r.status,200,role+' fixture login');sessions[role]=(await r.json()).data;}
const source={};for(const file of ['api/controllers/LibraryController.php','api/routes/api.php','api/middleware/RBACMiddleware.php'])source[file]=createHash('sha256').update(await readFile(file)).digest('hex');
function sql(query,params=[]){const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout).data;}
async function get(role,path){const r=await fetch(base+'/api'+path,{headers:role?{Authorization:'Bearer '+sessions[role].token}:{}});return{status:r.status,body:await r.json()};}
const expected=school=>sql('SELECT id,first_name,last_name FROM students WHERE school_id=? ORDER BY last_name,first_name,id',[school]).map(row=>({...row,id:Number(row.id)}));
const before=sql('SELECT id,school_id,first_name,last_name FROM students ORDER BY id');
async function test(name,fn){try{const evidence=await fn();results.push({name,status:'PASS',evidence});}catch(e){results.push({name,status:'FAIL',message:e.stack});}console.log(results.at(-1).status+' '+name);await writeFile(out+'/library-borrower-contract-results.json',JSON.stringify({scope:'Read-only real school-scoped librarian picker, exact three-field DTO, existing library.issue authority; staff students.view remains denied',source_sha256:source,results},null,2));}
function checkDTO(rows){assert.ok(Array.isArray(rows));for(const row of rows){assert.deepEqual(Object.keys(row).sort(),['first_name','id','last_name']);assert.ok(Number.isSafeInteger(row.id)&&row.id>0);assert.equal(typeof row.first_name,'string');assert.equal(typeof row.last_name,'string');}}
for(const role of ['admin','staff','owner','master','developer','foreignAdmin'])await test(role+' authorized picker is exact minimal same-school DTO with stable pagination',async()=>{
 const rows=expected(sessions[role].user.school_id),seen=[];const limit=100;let count=0;
 for(let page=1;page<=Math.max(1,Math.ceil(rows.length/limit));page++){
  const r=await get(role,`/library/borrowers?limit=${limit}&page=${page}`);assert.equal(r.status,200,JSON.stringify(r));assert.equal(r.body.success,true);checkDTO(r.body.data);
  assert.deepEqual(r.body.meta,{total:rows.length,page,limit,pages:Math.ceil(rows.length/limit)});assert.deepEqual(r.body.data,rows.slice((page-1)*limit,page*limit));seen.push(...r.body.data);count++;
 }
 assert.deepEqual(seen,rows);assert.equal(new Set(seen.map(row=>row.id)).size,rows.length);return{school:Number(sessions[role].user.school_id),total:rows.length,pages_checked:count,fields:['id','first_name','last_name']};
});
await test('Small explicit page returns exact stable SQL slice',async()=>{const rows=expected(sessions.staff.user.school_id),r=await get('staff','/library/borrowers?limit=2&page=2');assert.equal(r.status,200);checkDTO(r.body.data);assert.deepEqual(r.body.data,rows.slice(2,4));assert.deepEqual(r.body.meta,{total:rows.length,page:2,limit:2,pages:Math.ceil(rows.length/2)});return{limit:2,page:2,total:rows.length};});
await test('Picker limit is bounded to100 without enlarging DTO',async()=>{const r=await get('staff','/library/borrowers?limit=100000&page=1');assert.equal(r.status,200);assert.equal(r.body.meta.limit,100);assert.ok(r.body.data.length<=100);checkDTO(r.body.data);return{limit:100,rows:r.body.data.length};});
await test('Page beyond roster returns empty success, not prior-page data',async()=>{const rows=expected(sessions.staff.user.school_id),r=await get('staff','/library/borrowers?limit=100&page='+(Math.ceil(rows.length/100)+1));assert.equal(r.status,200);assert.deepEqual(r.body.data,[]);return{total:rows.length};});
for(const role of ['student','teacher','parent'])await test(role+' library.view does not grant librarian borrower-list access',async()=>{const r=await get(role,'/library/borrowers');assert.equal(r.status,403);assert.equal(r.body.success,false);assert.ok(r.body.data==null);return{status:403};});
await test('Anonymous picker access is refused',async()=>{const r=await get(null,'/library/borrowers');assert.equal(r.status,401);assert.equal(r.body.success,false);assert.ok(r.body.data==null);return{status:401};});
await test('Staff student-profile endpoint remains forbidden',async()=>{const r=await get('staff','/students?limit=1');assert.equal(r.status,403);assert.equal(r.body.success,false);assert.ok(r.body.data==null);return{status:403};});
await test('Staff cannot select foreign school through query',async()=>{const r=await get('staff','/library/borrowers?school_id='+sessions.foreignAdmin.user.school_id);assert.equal(r.status,403);assert.equal(r.body.success,false);assert.ok(r.body.data==null);return{status:403};});
await test('Role/include_all input does not grant a learner the picker',async()=>{const r=await get('student','/library/borrowers?role=admin&include_all=1');assert.equal(r.status,403);assert.equal(r.body.success,false);assert.ok(r.body.data==null);return{status:403};});

const after=sql('SELECT id,school_id,first_name,last_name FROM students ORDER BY id');assert.deepEqual(after,before,'Picker reads/denials never mutate student records');await writeFile(out+'/library-borrower-readback.json',JSON.stringify({students_before:before.length,students_after:after.length,before_sha256:createHash('sha256').update(JSON.stringify(before)).digest('hex'),after_sha256:createHash('sha256').update(JSON.stringify(after)).digest('hex'),unchanged:true},null,2));
assert.equal(results.filter(r=>r.status!=='PASS').length,0,JSON.stringify(results.filter(r=>r.status!=='PASS')));
