import {readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const accounts=JSON.parse(await readFile('/runtime/test-accounts.json','utf8'));
const admin=accounts.find(a=>a.role==='admin');
const login=await fetch('http://127.0.0.1:8095/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(admin)});
const session=await login.json();if(!session.success)throw new Error('Synthetic login failed');
const read=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query:'SELECT user_code FROM users WHERE email=?',params:[accounts.find(a=>a.role==='teacher').email]}),encoding:'utf8'});
if(read.status)throw new Error('Actual readback failed');const code=JSON.parse(read.stdout).data[0].user_code;
const results=[];
for(const[method,path,body]of [['PUT','users/'+code,{first_name:'Baseline staff'}],['GET','rooms?limit=2']]){
 const r=await fetch('http://127.0.0.1:8095/api/'+path,{method,headers:{Authorization:'Bearer '+session.data.token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 results.push({name:method+' '+path,status:r.status,expected_after:200});
}
await writeFile('/artifacts/checkpoint3-baseline.json',JSON.stringify({scope:'Fresh synthetic pre-repair HTTP contracts with real database lookup',results},null,2));console.log(JSON.stringify(results));
if(results.some(r=>r.status!==r.expected_after))process.exitCode=1;
