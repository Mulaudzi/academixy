import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const actors=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8')),base='http://127.0.0.1:8095/api';
const login=async data=>{const r=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});return {status:r.status,body:await r.json()};};
const db=(query,params)=>{const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0);return JSON.parse(r.stdout).data;};
const results=[];
try{
 const auth=await login(actors.admin);assert.equal(auth.status,200);const headers={Authorization:'Bearer '+auth.body.data.token,'Content-Type':'application/json'};
 const email='archive-extra-'+Date.now()+'@checkpoint3.test',password='SyntheticArchivePassword!42';
 const created=await fetch(base+'/users',{method:'POST',headers,body:JSON.stringify({first_name:'Archive',last_name:'Synthetic',email,password,role:'staff'})});assert.equal(created.status,200);const user=(await created.json()).data;
 const before=await login({email,password});assert.equal(before.status,200);
 assert.equal((await fetch(base+'/users/'+user.user_code,{method:'DELETE',headers})).status,200);
 const rows=db('SELECT status FROM users WHERE id=?',[user.id]);assert.equal(rows.length,1);assert.equal(rows[0].status,'inactive');
 assert.ok(db('SELECT role_id FROM user_roles WHERE user_id=?',[user.id]).length>0);
 assert.equal((await fetch(base+'/auth/me',{headers:{Authorization:'Bearer '+before.body.data.token}})).status,401);
 assert.equal((await login({email,password})).status,401);
 results.push({name:'User soft archive retains identity and roles, denies login and invalidates existing access',status:'PASS'});
}catch(e){results.push({name:'User soft archive retains identity and roles, denies login and invalidates existing access',status:'FAIL',message:e.message});process.exitCode=1;}
await writeFile('/artifacts/user-archive-extra.json',JSON.stringify({scope:'Real HTTP and read-only MariaDB verification; one new synthetic user retained',results},null,2),{flag:'wx'});console.log(JSON.stringify(results));
