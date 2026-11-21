import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw Error('Isolated runner required');
const base='http://127.0.0.1:8095',out=process.env.CHECKPOINT_ARTIFACT_DIR,results=[],sessions={},photos={};
await mkdir(out,{recursive:true});
const fixture=spawnSync('php',['scripts/autonomous/photo-fixtures.php'],{encoding:'utf8'});await writeFile(out+'/photo-fixtures.log',fixture.stdout+fixture.stderr,{flag:'wx'});assert.equal(fixture.status,0);
const accounts=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8')),schools=JSON.parse(await readFile('/runtime/checkpoint3-schools.json','utf8'));
const sql=(query,params=[])=>{const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0);return JSON.parse(r.stdout).data;};
async function request(role,method,path,data){const form=data instanceof FormData,r=await fetch(base+'/api'+path,{method,headers:{...(sessions[role]?{Authorization:'Bearer '+sessions[role].token}:{}),...(form?{}:{'Content-Type':'application/json'})},body:data===undefined?undefined:form?data:JSON.stringify(data)});return{status:r.status,body:await r.json()};}
for(const role of ['admin','master','owner','developer','teacher','student','parent','staff','driver']){const r=await request(null,'POST','/auth/login',accounts[role]);assert.equal(r.status,200);sessions[role]=r.body.data;}
const photo=async(format='png',extra={},content)=>{const form=new FormData(),mime={png:'image/png',jpeg:'image/jpeg',gif:'image/gif',webp:'image/webp'}[format]??'text/plain';form.set('file',new Blob([content??await readFile('/runtime/avatar-fixtures/photo.'+format)],{type:mime}),'photo.'+format);for(const[k,v]of Object.entries(extra))form.set(k,String(v));return form;};
const row=role=>sql('SELECT avatar FROM users WHERE id=?',[sessions[role].user.id])[0].avatar;
async function test(name,fn){try{await fn();results.push({name,status:'PASS'});}catch(error){results.push({name,status:'FAIL',message:error.message});}console.log(results.at(-1).status+' '+name+(results.at(-1).message?' '+results.at(-1).message:''));await writeFile(out+'/avatar-api-results.json',JSON.stringify({scope:'Actual Apache HTTP, generated image bytes and independent read-only MariaDB assertions; no production data/providers',results},null,2));}
for(const role of Object.keys(sessions))await test(role+' can save and privately reload only its own linked photo without general permission changes',async()=>{
 const id=sessions[role].user.id,r=await request(role,'POST',`/users/${id}/avatar`,await photo());assert.equal(r.status,201);const data=r.body.data;photos[role]=data;assert.equal(row(role),data.url);assert.equal(data.width,32);assert.equal(data.height,16);
 const file=sql('SELECT * FROM uploaded_files WHERE id=?',[data.id])[0];assert.equal(Number(file.user_id),Number(id));assert.equal(Number(file.entity_id),Number(id));assert.equal(file.entity_type,'user');assert.equal(file.access_level,'private');assert.equal(file.mime_type,'image/png');assert.ok(file.file_path.startsWith('/private/uploads/'));
 const profile=await request(role,'GET',`/users/${id}/profile`);assert.equal(profile.status,200);assert.equal(new URL(profile.body.data.avatar).pathname,data.url);
 const download=await fetch(base+data.url,{headers:{Authorization:'Bearer '+sessions[role].token}});assert.equal(download.status,200);assert.equal(download.headers.get('content-type'),'image/png');assert.match(download.headers.get('cache-control'),/private.*no-store/);assert.equal(download.headers.get('x-content-type-options'),'nosniff');const bytes=Buffer.from(await download.arrayBuffer());assert.ok(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));assert.equal(bytes.length,Number(file.file_size));
});
await test('Driver receives no general file upload/list privileges',async()=>{assert.equal((await request('driver','POST','/uploads/file',await photo())).status,403);assert.equal((await request('driver','GET','/uploads/user')).status,403);});
await test('Anonymous, other ordinary user and foreign school reads cannot obtain a private photo',async()=>{
 const path=photos.staff.url;assert.equal((await fetch(base+path)).status,401);assert.equal((await fetch(base+path,{headers:{Authorization:'Bearer '+sessions.teacher.token}})).status,403);
 assert.equal((await fetch(base+path,{headers:{Authorization:'Bearer '+sessions.admin.token}})).status,200);
 const selected=await request('developer','POST','/auth/switch-school',{school_id:schools.linked});assert.equal(selected.status,200);assert.equal((await fetch(base+path,{headers:{Authorization:'Bearer '+selected.body.data.token}})).status,404);
 const before=row('developer');sessions.linked=selected.body.data;assert.equal((await request('linked','POST',`/users/${sessions.developer.user.id}/avatar`,await photo())).status,404);assert.equal(row('developer'),before);
 assert.equal((await request('driver','GET',`/users/${sessions.driver.user.id}/avatar/${photos.staff.id}`)).status,404);
});
await test('Even an administrator cannot upload a photo as another user',async()=>{const before=row('staff');assert.equal((await request('admin','POST',`/users/${sessions.staff.user.id}/avatar`,await photo())).status,403);assert.equal(row('staff'),before);});
await test('Forged entity, owner, school and public access never alter profile or file persistence',async()=>{
 const id=sessions.staff.user.id,before=row('staff'),count=sql('SELECT COUNT(*) n FROM uploaded_files WHERE user_id=?',[id])[0].n;
 for(const[data,status]of [[{entity_id:sessions.teacher.user.id},403],[{user_id:sessions.teacher.user.id},403],[{school_id:schools.linked},403],[{access_level:'public'},403],[{entity_type:'student'},422],[{file_category:'assignment'},422]])assert.equal((await request('staff','POST',`/users/${id}/avatar`,await photo('png',data))).status,status);
 assert.equal(row('staff'),before);assert.equal(sql('SELECT COUNT(*) n FROM uploaded_files WHERE user_id=?',[id])[0].n,count);
});
await test('Missing, oversized, forged text and corrupt images fail without changing the saved photo',async()=>{
 const id=sessions.staff.user.id,before=row('staff'),count=sql('SELECT COUNT(*) n FROM uploaded_files WHERE user_id=?',[id])[0].n;
 assert.equal((await request('staff','POST',`/users/${id}/avatar`,{})).status,400);
 assert.equal((await request('staff','POST',`/users/${id}/avatar`,await photo('png',{},Buffer.alloc(5242881,65)))).status,413);
 assert.equal((await request('staff','POST',`/users/${id}/avatar`,await photo('png',{},Buffer.from('<script>synthetic</script>')))).status,422);
 const corrupt=(await readFile('/runtime/avatar-fixtures/photo.png')).subarray(0,24);assert.equal((await request('staff','POST',`/users/${id}/avatar`,await photo('png',{},corrupt))).status,422);
 assert.equal(row('staff'),before);assert.equal(sql('SELECT COUNT(*) n FROM uploaded_files WHERE user_id=?',[id])[0].n,count);
});
for(const format of ['jpeg','gif','webp'])await test(format+' bytes decode and become an independently linked private PNG; prior managed file retires',async()=>{
 const id=sessions.staff.user.id,old=Number(row('staff').split('/').at(-1)),r=await request('staff','POST',`/users/${id}/avatar`,await photo(format));assert.equal(r.status,201);assert.equal(row('staff'),r.body.data.url);assert.ok(sql('SELECT deleted_at FROM uploaded_files WHERE id=?',[old])[0].deleted_at);assert.equal((await fetch(base+`/api/users/${id}/avatar/${old}`,{headers:{Authorization:'Bearer '+sessions.staff.token}})).status,404);
});
await test('Information edits preserve photos and reject foreign/external/stale avatar changes atomically',async()=>{
 const id=sessions.staff.user.id,before=row('staff'),name=sql('SELECT first_name FROM users WHERE id=?',[id])[0].first_name;
 const good=await request('staff','PUT',`/users/${id}/profile`,{first_name:name,avatar:base+before});assert.equal(good.status,200);assert.equal(row('staff'),before);
 for(const avatar of [photos.teacher.url,'https://external.invalid/photo.png','',photos.staff.url]){const r=await request('staff','PUT',`/users/${id}/profile`,{first_name:'MustNotPersist',avatar});assert.equal(r.status,409);assert.equal(row('staff'),before);assert.equal(sql('SELECT first_name FROM users WHERE id=?',[id])[0].first_name,name);}
});
await test('Valid large photos scale proportionally and oversized raster headers are rejected before decoding',async()=>{
 const id=sessions.staff.user.id,r=await request('staff','POST',`/users/${id}/avatar`,await photo('jpeg',{},await readFile('/runtime/avatar-fixtures/wide.jpeg')));assert.equal(r.status,201);assert.equal(r.body.data.width,512);assert.equal(r.body.data.height,256);
 const bytes=Buffer.from(await(await fetch(base+r.body.data.url,{headers:{Authorization:'Bearer '+sessions.staff.token}})).arrayBuffer());assert.equal(bytes.readUInt32BE(16),512);assert.equal(bytes.readUInt32BE(20),256);
 const before=row('staff'),oversized=Buffer.from(await readFile('/runtime/avatar-fixtures/photo.png'));oversized.writeUInt32BE(4097,16);const bad=await request('staff','POST',`/users/${id}/avatar`,await photo('png',{},oversized));assert.equal(bad.status,422);assert.match(bad.body.message,/dimensions/);assert.equal(row('staff'),before);
});
await test('Concurrent replacements leave exactly one current managed row and a downloadable profile link',async()=>{
 const id=sessions.staff.user.id,responses=await Promise.all([request('staff','POST',`/users/${id}/avatar`,await photo()),request('staff','POST',`/users/${id}/avatar`,await photo('jpeg'))]);assert.deepEqual(responses.map(r=>r.status),[201,201]);const current=row('staff'),currentId=Number(current.split('/').at(-1));assert.ok(responses.some(r=>r.body.data.id===currentId));
 const active=sql("SELECT id FROM uploaded_files WHERE user_id=? AND relative_path LIKE ? AND deleted_at IS NULL",[id,'%/users/'+id+'/profile/avatar_%']);assert.equal(active.length,1);assert.equal(Number(active[0].id),currentId);assert.equal((await fetch(base+current,{headers:{Authorization:'Bearer '+sessions.staff.token}})).status,200);
});
if(results.some(r=>r.status!=='PASS'))process.exitCode=1;
