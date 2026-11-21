import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const accounts=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8')),schools=JSON.parse(await readFile('/runtime/checkpoint3-schools.json','utf8'));
const base='http://127.0.0.1:8095/api',out=process.env.CHECKPOINT_ARTIFACT_DIR??'/artifacts',results=[],tokens={};
function sql(query,params=[]){const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0,'Actual MariaDB readback required');return JSON.parse(r.stdout).data;}
async function request(role,method,path,body,headers={}){const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(role?{Authorization:'Bearer '+tokens[role]}:{}),...headers},body:body===undefined?undefined:JSON.stringify(body)});let data;try{data=await r.json();}catch{data={};}return {status:r.status,body:data};}
async function test(area,name,fn){try{await fn();results.push({area,name,status:'PASS'});console.log('PASS '+area+' '+name);}catch(e){results.push({area,name,status:'FAIL',message:e.message});console.log('FAIL '+area+' '+name+': '+e.message);}await writeFile(out+'/checkpoint3-contracts.json',JSON.stringify({scope:'Actual Apache HTTP and read-only MariaDB bridge; no production or provider actions',results},null,2));}
for(const[key,a]of Object.entries(accounts)){if(['target','foreign'].includes(key))continue;const r=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(a)});const j=await r.json();assert.equal(r.status,200);tokens[key]=j.data.token;}
const target=accounts.target,tag=Date.now();
await test('users','Anonymous update requires authentication',async()=>assert.equal((await request(null,'PUT','/users/'+target.code,{first_name:'Denied'})).status,401));
for(const role of ['admin','master','developer','owner','teacher','student','parent','staff','driver'])await test('users',role+' update policy and database preservation',async()=>{
 const allowed=['admin','master','developer','owner'].includes(role),before=sql('SELECT first_name FROM users WHERE id=?',[target.id])[0];const name=role+'-'+tag;
 const r=await request(role,'PUT','/users/'+target.code,{first_name:name});assert.equal(r.status,allowed?200:403);assert.equal(sql('SELECT first_name FROM users WHERE id=?',[target.id])[0].first_name,allowed?name:before.first_name);
});
await test('users','Sensitive fields cannot be escalated',async()=>{
 const before=sql('SELECT school_id,password,status,user_code FROM users WHERE id=?',[target.id]);
 for(const payload of [{role:'owner'},{roles:[1]},{role_id:1},{permissions:['*']},{school_id:schools.unlinked},{school_code:'invalid-code'},{token_version:9},{password_hash:'forged'}])assert.equal((await request('admin','PUT','/users/'+target.code,{first_name:'Denied',...payload})).status,403);
 assert.deepEqual(sql('SELECT school_id,password,status,user_code FROM users WHERE id=?',[target.id]),before);
});
for(const role of ['admin','master','developer','owner'])await test('users',role+' cannot cross active-school boundary',async()=>{
 for(const method of ['GET','PUT','DELETE'])assert.equal((await request(role,method,'/users/'+accounts.foreign.code,method==='PUT'?{first_name:'Denied'}:undefined)).status,404);
 assert.equal((await request(role,'POST','/auth/switch-school',{school_id:schools.unlinked})).status,403);
});
await test('users','Owner normalization and privileged target protection',async()=>{
 assert.equal((await request('admin','PUT','/users/'+accounts.owner.code,{phone:'Denied'})).status,403);
 assert.equal((await request('owner','PUT','/users/'+accounts.master.code,{phone:'+27000000001'})).status,200);
});
await test('users','Explicit developer membership permits selected linked school only',async()=>{
 const r=await request('developer','POST','/auth/switch-school',{school_id:schools.linked});assert.equal(r.status,200);const old=tokens.developer;tokens.developer=r.body.data.token;
 try{assert.equal((await request('developer','GET','/users/'+accounts.foreign.code)).status,200);assert.equal((await request('developer','PUT','/users/'+accounts.foreign.code,{phone:'+27000000002'})).status,200);assert.equal(sql('SELECT phone FROM users WHERE id=?',[accounts.foreign.id])[0].phone,'+27000000002');}finally{tokens.developer=old;}
});
await test('users','Read responses omit authentication secrets and include revision',async()=>{
 for(const path of ['/users/'+target.code,'/users?limit=100']){const r=await request('admin','GET',path);assert.equal(r.status,200);for(const row of Array.isArray(r.body.data)?r.body.data:[r.body.data]){assert.match(row.revision,/^[a-f0-9]{64}$/);for(const key of ['password','password_hash','reset_token','two_factor_secret'])assert.ok(!(key in row));}}
});
await test('users','Concurrent conditional edits accept one and reject stale one',async()=>{
 const read=await request('admin','GET','/users/'+target.code),revision=read.body.data.revision;
 const edits=await Promise.all(['one','two'].map(name=>request('admin','PUT','/users/'+target.code,{first_name:'race-'+name+'-'+tag,expected_revision:revision})));
 assert.deepEqual(edits.map(r=>r.status).sort(),[200,409]);const winner=edits.find(r=>r.status===200).body.data;assert.equal(sql('SELECT first_name FROM users WHERE id=?',[target.id])[0].first_name,winner.first_name);
});
await test('users','Unconditional patches serialize without losing unrelated fields',async()=>{const r=await Promise.all([request('admin','PUT','/users/'+target.code,{first_name:'Independent-'+tag}),request('admin','PUT','/users/'+target.code,{phone:'+27000000003'})]);assert.ok(r.every(r=>r.status===200));const row=sql('SELECT first_name,phone FROM users WHERE id=?',[target.id])[0];assert.equal(row.first_name,'Independent-'+tag);assert.equal(row.phone,'+27000000003');});
await test('users','Missing record and invalid fields are controlled failures',async()=>{assert.equal((await request('admin','PUT','/users/missingusr001',{phone:'Denied'})).status,404);assert.equal((await request('admin','PUT','/users/'+target.code,{first_name:''})).status,422);assert.equal((await request('admin','PUT','/users/'+target.code,{status:'invented'})).status,422);});
const rooms=[];
await test('rooms','Create/read contracts persist server school and unique codes',async()=>{
 for(let n=0;n<3;n++){const r=await request('admin','POST','/rooms',{name:'Contract '+tag+' '+n,room_type:n===0?'lab':'classroom',building:'Synthetic',capacity:25,room_code:'callerchooses'});assert.equal(r.status,201);const room=r.body.data;assert.match(room.room_code,/^[a-z0-9]{13}$/);assert.notEqual(room.room_code,'callerchooses');rooms.push(room);const row=sql('SELECT school_id,name,capacity FROM rooms WHERE room_code=?',[room.room_code])[0];assert.equal(Number(row.school_id),1);assert.equal(row.name,room.name);assert.equal(Number(row.capacity),25);assert.equal((await request('admin','GET','/rooms/'+room.room_code)).status,200);}
 assert.equal(new Set(rooms.map(r=>r.room_code)).size,3);
});
await test('rooms','Pagination/filtering and response envelope are real',async()=>{for(const path of ['/rooms?search=Contract%20'+tag+'&limit=1&page=2','/rooms?search=Contract%20'+tag+'&limit=1&offset=1']){const r=await request('admin','GET',path);assert.equal(r.status,200);assert.equal(r.body.success,true);assert.equal(r.body.data.length,1);assert.equal(r.body.meta.total,3);assert.equal(r.body.meta.page,2);}const lab=await request('admin','GET','/rooms?search=Contract%20'+tag+'&room_type=lab');assert.equal(lab.body.data.length,1);});
await test('rooms','Validation rejects malformed and missing values',async()=>{for(const data of [{},{name:''},{name:'Invalid',capacity:-1},{name:'Invalid',room_type:'invented'}])assert.equal((await request('admin','POST','/rooms',data)).status,422);for(const path of ['/rooms?limit=-1','/rooms?page=0'])assert.equal((await request('admin','GET',path)).status,422);});
await test('rooms','Anonymous and forbidden roles cannot mutate',async()=>{assert.equal((await request(null,'GET','/rooms')).status,401);for(const role of ['teacher','student','parent','staff','driver'])assert.equal((await request(role,'POST','/rooms',{name:'Denied'})).status,403);});
await test('rooms','Update is persisted; code is immutable',async()=>{const room=rooms[0];assert.ok(room);assert.equal((await request('admin','PUT','/rooms/'+room.room_code,{capacity:34,building:'Updated'})).status,200);assert.equal(Number(sql('SELECT capacity FROM rooms WHERE id=?',[room.id])[0].capacity),34);assert.equal((await request('admin','PUT','/rooms/'+room.room_code,{room_code:room.room_code})).status,422);});
await test('rooms','Archive and restore preserve the original row',async()=>{const room=rooms[0];assert.equal((await request('admin','DELETE','/rooms/'+room.room_code)).status,200);assert.equal(Number(sql('SELECT is_available FROM rooms WHERE id=?',[room.id])[0].is_available),0);const list=await request('admin','GET','/rooms?search=Contract%20'+tag);assert.ok(!list.body.data.some(r=>r.id===room.id));const archived=await request('admin','GET','/rooms?status=inactive&search=Contract%20'+tag);assert.ok(archived.body.data.some(r=>r.id===room.id));assert.equal((await request('admin','PUT','/rooms/'+room.room_code,{status:'active'})).status,200);assert.equal(Number(sql('SELECT is_available FROM rooms WHERE id=?',[room.id])[0].is_available),1);});
await test('rooms','Foreign-school identifiers and caller tenant selectors fail closed',async()=>{const original=tokens.developer;const r=await request('developer','POST','/auth/switch-school',{school_id:schools.linked});tokens.developer=r.body.data.token;let foreign;try{const created=await request('developer','POST','/rooms',{name:'Foreign synthetic '+tag});assert.equal(created.status,201);foreign=created.body.data;}finally{tokens.developer=original;}for(const method of ['GET','PUT','DELETE'])assert.equal((await request('admin',method,'/rooms/'+foreign.room_code,method==='PUT'?{name:'Denied'}:undefined)).status,404);for(const payload of [{school_id:schools.linked},{metadata:{school_id:schools.linked}},{school_code:'invalid'}])assert.equal((await request('admin','POST','/rooms',{name:'Denied',...payload})).status,403);assert.equal((await request('admin','GET','/rooms?school_id='+schools.linked)).status,403);assert.equal((await request('admin','GET','/rooms',undefined,{'X-School-ID':String(schools.linked)})).status,403);assert.equal(sql('SELECT name FROM rooms WHERE id=?',[foreign.id])[0].name,'Foreign synthetic '+tag);});
await test('users','Password and status changes invalidate old sessions without deleting user history',async()=>{
 const signed=await request(null,'POST','/auth/login',accounts.target);assert.equal(signed.status,200);const old=signed.body.data.token;
 const password='SyntheticResetPassword!'+tag;
 assert.equal((await request('admin','PUT','/users/'+target.code,{password})).status,200);
 assert.equal((await request(null,'GET','/auth/me',undefined,{Authorization:'Bearer '+old})).status,401);
 const next=await request(null,'POST','/auth/login',{email:target.email,password});assert.equal(next.status,200);
 assert.equal((await request('admin','PUT','/users/'+target.code,{status:'inactive'})).status,200);
 assert.equal((await request('admin','PUT','/users/'+target.code,{status:'active'})).status,200);
 assert.equal((await request(null,'GET','/auth/me',undefined,{Authorization:'Bearer '+next.body.data.token})).status,401);
 assert.equal(sql('SELECT COUNT(*) AS count FROM users WHERE id=?',[target.id])[0].count,1);
});
await test('verification','SQL readback executes real MariaDB and rejects writes',async()=>{
 assert.equal(sql('SELECT DATABASE() AS name')[0].name,'academixy_local_checkpoint');
 const manifest=JSON.parse(await readFile('api/database/canonical-manifest.json','utf8')),previous=JSON.parse(await readFile('api/database/canonical-pre-replay-manifest.json','utf8'));
 assert.equal(previous.migrations.length,11);assert.equal(manifest.migrations.length,12);assert.deepEqual(manifest.migrations.slice(0,11),previous.migrations);
 assert.equal(Number(sql('SELECT COUNT(*) AS count FROM schema_migrations')[0].count),12);
 for(const entry of manifest.migrations)assert.equal(sql('SELECT sha256 FROM schema_migrations WHERE version=?',[entry.version])[0].sha256,entry.sha256);
 const history=JSON.parse(await readFile('api/database/canonical-pre-upload-manifest.json','utf8'));assert.equal(history.migrations.length,10);for(const entry of history.migrations)assert.equal(sql('SELECT sha256 FROM schema_migrations WHERE version=?',[entry.version])[0].sha256,entry.sha256);
 const denied=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query:'UPDATE users SET first_name=? WHERE id=?',params:['Denied',target.id]}),encoding:'utf8'});assert.notEqual(denied.status,0);
});
if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
