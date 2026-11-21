import assert from 'node:assert/strict';import {readFile,writeFile} from 'node:fs/promises';import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url)),base=(process.env.ACADEMIXY_TEST_BASE||'http://127.0.0.1:8090')+'/api';const accounts=JSON.parse(await readFile(root+'storage/local/test-accounts.json','utf8'));const password='LocalOnlyArchivePassword!42';const results=[];
async function login(account){const r=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(account)});return {status:r.status,body:await r.json()};}
const admin=await login(accounts.find(a=>a.role==='admin'));assert.ok(admin.body.data?.token);const token=admin.body.data.token;
for(const role of ['student','teacher','parent','staff']){
 try{
  const email=`archive-${role}-${Date.now()}@example.test`,path='/'+(role==='staff'?'staff':role+'s');
  const headers={Authorization:`Bearer ${token}`,'Content-Type':'application/json'};
  const r=await fetch(base+path,{method:'POST',headers,body:JSON.stringify({first_name:'Archive',last_name:'Probe',email,password,phone:'+27820000000',department:'Testing',position:'Synthetic'})});const created=await r.json();assert.ok(r.ok&&created.success,created.message);const id=created.data.id;assert.ok(id);
  const before=await login({email,password});assert.equal(before.status,200);assert.ok(before.body.data?.token);
  const removed=await fetch(base+path+'/'+id,{method:'DELETE',headers});const deleted=await removed.json();assert.ok(removed.ok&&deleted.success,deleted.message);
  const read=await fetch(base+path+'/'+id,{headers});if(read.status===200){const j=await read.json();assert.equal((j.data[role]??j.data).status,'inactive');}else assert.equal(read.status,404);
  assert.equal((await login({email,password})).status,401);assert.equal((await fetch(base+'/auth/me',{headers:{Authorization:'Bearer '+before.body.data.token}})).status,401);
  results.push({name:role+' archive disables login and existing session',status:'PASS'});console.log('PASS '+role+' archive disables account');
 }catch(e){results.push({name:role+' archive',status:'FAIL',message:e.message});console.log('FAIL '+role+' archive: '+e.message);}
}
await writeFile(root+'storage/local/core-archive.json',JSON.stringify({at:new Date().toISOString(),results},null,2));if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
