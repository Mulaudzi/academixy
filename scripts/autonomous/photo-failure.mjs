import assert from 'node:assert/strict';
import {readFile,writeFile,readdir} from 'node:fs/promises';
import {dirname} from 'node:path';
import {spawnSync} from 'node:child_process';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw Error('Isolated runner required');
const base='http://127.0.0.1:8095/api',mode=process.argv[2];
function sql(query,params=[]){const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0);return JSON.parse(r.stdout).data;}
async function post(path,data,token){const form=data instanceof FormData,r=await fetch(base+path,{method:'POST',headers:{...(token?{Authorization:'Bearer '+token}:{}),...(form?{}:{'Content-Type':'application/json'})},body:form?data:JSON.stringify(data)});return{status:r.status,body:await r.json()};}
async function photo(id,token){const form=new FormData();form.set('file',new Blob([await readFile('/runtime/avatar-fixtures/photo.png')],{type:'image/png'}),'photo.png');return post('/users/'+id+'/avatar',form,token);}
if(mode==='prepare'){
 const accounts=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8'));const admin=await post('/auth/login',accounts.admin);assert.equal(admin.status,200);
 const credentials={email:'photo-failure-'+Date.now()+'@checkpoint4.test',password:'SyntheticPhotoFailure!42',first_name:'Photo',last_name:'Failure',role:'staff'};const created=await post('/users',credentials,admin.body.data.token);assert.equal(created.status,200);const login=await post('/auth/login',credentials);assert.equal(login.status,200);const user=created.body.data;
 const saved=await photo(user.id,login.body.data.token);assert.equal(saved.status,201);const file=sql('SELECT file_path FROM uploaded_files WHERE id=?',[saved.body.data.id])[0];assert.ok(file.file_path.startsWith('/private/uploads/'));
 await writeFile('/runtime/photo-failure-subject.json',JSON.stringify({id:user.id,code:user.user_code,credentials,avatar:saved.body.data.url,count:sql('SELECT COUNT(*) n FROM uploaded_files WHERE user_id=?',[user.id])[0].n,directory:dirname(file.file_path),files:(await readdir(dirname(file.file_path))).sort()}),{flag:'wx'});console.log('Prepared dedicated synthetic failure subject');
}else{
 const subject=JSON.parse(await readFile('/runtime/photo-failure-subject.json','utf8'));const login=await post('/auth/login',subject.credentials);assert.equal(login.status,200);const r=await photo(subject.id,login.body.data.token);
 if(mode==='verify'){
  assert.equal(r.status,500);assert.equal(r.body.message,'Unable to complete this request');assert.equal(sql('SELECT avatar FROM users WHERE id=?',[subject.id])[0].avatar,subject.avatar);assert.equal(sql('SELECT COUNT(*) n FROM uploaded_files WHERE user_id=?',[subject.id])[0].n,subject.count);assert.deepEqual((await readdir(subject.directory)).sort(),subject.files);
 }else if(mode==='recover'){assert.equal(r.status,201);assert.notEqual(sql('SELECT avatar FROM users WHERE id=?',[subject.id])[0].avatar,subject.avatar);}else throw Error('Unknown mode');
 const result={name:mode==='verify'?'Actual metadata failure rolls back the profile/link and removes the uncommitted photo file':'Removing only the fixture trigger restores the same real upload operation',status:'PASS'};await writeFile('/artifacts/photo-failure-'+mode+'.json',JSON.stringify({scope:'Real HTTP, MariaDB trigger-induced failure and read-only SQL/filesystem readback; one dedicated synthetic user',results:[result]},null,2),{flag:'wx'});console.log(JSON.stringify(result));
}
