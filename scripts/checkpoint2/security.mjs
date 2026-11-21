import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {waitForAdminLoginBudget} from '../local/login-budget.mjs';
await waitForAdminLoginBudget(1);
const base='http://127.0.0.1:8095/api', phase=process.env.CHECKPOINT_PHASE==='2b'?'2b':'2a',results=[];
const core=JSON.parse(await readFile('/runtime/test-accounts.json','utf8'));
const extra=JSON.parse(await readFile('/runtime/checkpoint2-accounts.json','utf8'));
const fixture=JSON.parse(await readFile('/runtime/security-fixtures.json','utf8'));
const tokens={};
async function request(role,method,path,body){const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(role?{Authorization:'Bearer '+tokens[role]}:{})},body:body===undefined?undefined:JSON.stringify(body)});const text=await r.text();let j;try{j=JSON.parse(text);}catch{}return {status:r.status,j,text};}
async function test(name,fn){try{await fn();results.push({name,status:'PASS'});console.log('PASS '+name);}catch(e){results.push({name,status:'FAIL',message:e.message});console.log('FAIL '+name+': '+e.message);}}
for(const account of [...core,...extra.extra]){const r=await request(null,'POST','/auth/login',account);assert.equal(r.status,200,'Fixture login '+account.role);tokens[account.role]=r.j.data.token;}
const routes=[['GET','/contacts'],['POST','/contacts'],['PUT','/contacts/1'],['DELETE','/contacts/1'],['POST','/contacts/import'],['POST','/contacts/1/opt-out'],['GET','/contact-groups'],['POST','/contact-groups'],['POST','/contact-groups/1/contacts/1'],['DELETE','/contact-groups/1/contacts/1'],['GET','/campaigns'],['POST','/campaigns'],['GET','/campaigns/1'],['DELETE','/campaigns/1'],['POST','/campaigns/1/prepare-recipients'],['POST','/campaigns/1/send'],['GET','/campaigns/1/analytics'],['GET','/credits/balance'],['GET','/credits/transactions'],['GET','/credits/usage-report'],['POST','/credits/purchase'],['POST','/credits/deduct'],['GET','/payroll/records'],['GET','/payroll/periods'],['GET','/payroll/stats'],['POST','/payroll/periods'],['POST','/payroll/run'],['GET','/health/detailed']];
for(const[method,path]of routes)await test('Anonymous '+method+' '+path,async()=>assert.equal((await request(null,method,path,method==='GET'?undefined:{})).status,401));
for(const body of ['"scalar"','{invalid'])await test('Anonymous malformed protected JSON authenticates first '+body,async()=>{
 const r=await fetch(base+'/contacts',{method:'POST',headers:{'Content-Type':'application/json'},body});assert.equal(r.status,401);
});
await test('Public health/ping disclose only safe fixed fields',async()=>{const r=await request(null,'GET','/health');assert.equal(r.status,200);assert.deepEqual(Object.keys(r.j.data).sort(),['checks','status']);assert.deepEqual(r.j.data.checks,{database:{status:'pass'}});const ping=await request(null,'GET','/ping');assert.deepEqual(ping.j,{pong:true});});
for(const role of Object.keys(tokens)){
 const elevated=['owner','master','developer'].includes(role),manager=['admin','owner','master','developer'].includes(role);
 await test(role+' diagnostics policy and safe shape',async()=>{const r=await request(role,'GET','/health/detailed');assert.equal(r.status,elevated?200:403);if(elevated){assert.deepEqual(Object.keys(r.j.data).sort(),['checks','runtime','status']);assert.ok(Object.values(r.j.data.runtime).every(v=>typeof v==='boolean'));}});
 for(const path of ['/contacts','/campaigns','/credits/balance','/payroll/records'])await test(role+' scoped view policy '+path,async()=>{const r=await request(role,'GET',path);assert.equal(r.status,manager?(phase==='2a'?503:200):403);if(manager&&phase==='2a')assert.equal(r.j.message,'Module schema upgrade required');});
 for(const path of ['/credits/purchase','/credits/deduct'])await test(role+' cannot mint or adjust credits via browser',async()=>assert.equal((await request(role,'POST',path,{school_id:1,sms_credits:100,sms_count:-100})).status,403));
 await test(role+' payroll processing policy before schema/business work',async()=>{const r=await request(role,'POST','/payroll/run',{});assert.equal(r.status,elevated?(phase==='2a'?503:400):403);});
 if(manager){
  for(const method of ['GET','POST'])await test(role+' rejects tenant override '+method,async()=>assert.equal((await request(role,method,'/contacts?school_id='+extra.unlinked_school,method==='GET'?undefined:{school_id:1})).status,403));
  await test(role+' rejects nested tenant injection',async()=>assert.equal((await request(role,'POST','/campaigns',{group_ids:[],metadata:{school_id:extra.unlinked_school}})).status,403));
  await test(role+' cannot switch to unlinked school',async()=>assert.equal((await request(role,'POST','/auth/switch-school',{school_id:extra.unlinked_school})).status,403));
 }
}
await test('Developer sees only primary and explicitly linked schools',async()=>{const r=await request('developer','GET','/auth/schools');assert.equal(r.status,200);assert.ok(r.j.data.some(s=>Number(s.id)===fixture.school2));assert.ok(!r.j.data.some(s=>Number(s.id)===extra.unlinked_school));});
await test('Developer cannot impersonate an unlinked-school user',async()=>assert.equal((await request('developer','POST','/auth/impersonate',{user_id:extra.unlinked_target})).status,404));
for(const[role,token]of Object.entries(extra.stale_school_tokens))await test(role+' valid signature cannot replace live school membership',async()=>{
 const r=await fetch(base+'/contacts',{headers:{Authorization:'Bearer '+token}});assert.equal(r.status,401);
});
const policy={
 'analytics.view':['teacher','admin','owner','master','developer'],
 'discipline.notify':['admin','owner','master','developer'],
 'payments.refund':['owner','master','developer'],
 'payroll.create':['admin','owner','master','developer'],
 'payroll.process':['owner','master','developer'],
 'payroll.view':['admin','owner','master','developer'],
 'reports.financial':['admin','owner','master','developer']
};
// No new application endpoint: an isolated ephemeral server loads the same production middleware.
const server=spawn('php',['-S','127.0.0.1:8096','scripts/checkpoint2/permission-router.php'],{stdio:['ignore','ignore','ignore']});
try{
 let ready=false;for(let i=0;i<50;i++){try{await fetch('http://127.0.0.1:8096/analytics.view');ready=true;break;}catch{await new Promise(r=>setTimeout(r,100));}}
 assert.ok(ready,'Real permission HTTP harness started');
 for(const[permission,roles]of Object.entries(policy))for(const role of Object.keys(tokens))await test('Backend middleware HTTP matrix '+role+' '+permission,async()=>{
   const r=await fetch('http://127.0.0.1:8096/'+permission,{headers:{Authorization:'Bearer '+tokens[role]}});assert.equal(r.status,roles.includes(role)?200:403);
 });
}finally{server.kill();}
await writeFile((process.env.CHECKPOINT_ARTIFACT_DIR??'/artifacts')+'/checkpoint-'+phase+'-security.json',JSON.stringify({phase,scope:'Actual HTTP role policy and tenant rejection; 2A authorized schema-dependent views explicitly remain 503 until 2B',results},null,2));
if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
