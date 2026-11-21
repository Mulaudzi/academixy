import assert from 'node:assert/strict';import{readFile,writeFile}from'node:fs/promises';import{fileURLToPath}from'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url)),base=(process.env.ACADEMIXY_TEST_BASE||'http://127.0.0.1:8090')+'/api';
const fixtures=JSON.parse(await readFile(root+'storage/local/security-fixtures.json','utf8')),accounts=JSON.parse(await readFile(root+'storage/local/test-accounts.json','utf8'));const tokens={};
async function login(account){const r=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(account)});const j=await r.json();assert.ok(j.data?.token);return j.data;}
for(const role of ['admin','teacher','student','parent'])tokens[role]=await login(accounts.find(a=>a.role===role));tokens.other=await login(fixtures.otherAdmin);
const results=[];async function test(name,fn){try{await fn();results.push({name,status:'PASS'});console.log('PASS '+name);}catch(e){results.push({name,status:'FAIL',message:e.message});console.log('FAIL '+name+': '+e.message);}}
async function req(role,method,path,body){return fetch(base+path,{method,headers:{...(role?{Authorization:`Bearer ${tokens[role].token}`}:{'Content-Type':'application/json'}),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});}
function rows(j){let d=j;while(d&&!Array.isArray(d)&&d.data)d=d.data;return Array.isArray(d)?d:Object.values(d).find(Array.isArray)??[];}
for(const path of ['/students','/teachers','/parents','/staff','/classes','/subjects','/exams','/assignments','/timetable','/attendance','/health-records','/discipline','/events','/alumni','/admissions','/tasks','/drivers','/transport/routes','/library/books','/uploads/user'])await test('Anonymous refusal '+path,async()=>assert.equal((await req(null,'GET',path)).status,401));
for(const method of ['GET','PUT','DELETE'])await test('Cross-school '+method+' student refused',async()=>assert.equal((await req('other',method,'/students/'+fixtures.student,method==='PUT'?{first_name:'Must not change'}:undefined)).status,404));
await test('Cross-school class reference refused',async()=>assert.equal((await req('admin','POST','/students',{first_name:'Denied',last_name:'Test',class_id:fixtures.foreignClass})).status,422));
await test('Cross-school code reference refused',async()=>assert.equal((await req('admin','POST','/students',{first_name:'Denied',last_name:'Test',school_code:'secschool0002'})).status,403));
await test('Cross-school parent linking refused',async()=>assert.equal((await req('admin','POST',`/parents/${fixtures.parent}/link-student`,{student_id:fixtures.foreign,relation:'guardian'})).status,422));
await test('Cross-school attendance batch refused before effects',async()=>assert.equal((await req('admin','POST','/attendance/bulk',{date:'2026-11-10',attendance:[{student_id:fixtures.foreign,status:'present'}]})).status,422));
for(const role of ['parent','student']){
 await test(role+' can read own child/student',async()=>assert.equal((await req(role,'GET','/students/'+fixtures.student)).status,200));
 await test(role+' cannot read unrelated student',async()=>assert.equal((await req(role,'GET','/students/'+fixtures.unrelated)).status,403));
 await test(role+' health list excludes unrelated records',async()=>{const r=await req(role,'GET','/health-records');assert.equal(r.status,200);const list=rows(await r.json());assert.ok(list.some(x=>Number(x.student_id)===fixtures.student));assert.ok(list.every(x=>Number(x.student_id)===fixtures.student));});
 await test(role+' cannot create student',async()=>assert.equal((await req(role,'POST','/students',{first_name:'Denied',last_name:'Test'})).status,403));
}
await test('Refresh token cannot authorize records',async()=>{const r=await fetch(base+'/students',{headers:{Authorization:`Bearer ${tokens.admin.refresh_token}`}});assert.equal(r.status,401);});
await test('Invalid email refused',async()=>assert.equal((await req('admin','POST','/students',{first_name:'Denied',last_name:'Test',email:'invalid'})).status,422));
await test('Invalid date refused',async()=>assert.equal((await req('admin','POST','/events',{title:'Denied',start_date:'2026-02-31'})).status,422));
await test('School settings cross-school refused',async()=>assert.equal((await req('admin','GET','/settings/school/'+fixtures.school2)).status,403));
await test('Student cannot read school security settings',async()=>assert.equal((await req('student','GET','/settings/security/1')).status,403));
await writeFile(root+'storage/local/core-security.json',JSON.stringify({at:new Date().toISOString(),results},null,2));if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
