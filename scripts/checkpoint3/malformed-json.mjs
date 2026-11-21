import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
const label=process.env.CHECKPOINT_MALFORMED_LABEL;if(!['before','after'].includes(label))throw new Error('Explicit receipt label required');
const a=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8')),base='http://127.0.0.1:8095/api';
const login=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(a.admin)});assert.equal(login.status,200);const token=(await login.json()).data.token;const results=[];
for(const[method,path,authenticated,expected]of [['PUT','/users/'+a.target.code,true,400],['POST','/rooms',true,400],['PUT','/users/'+a.target.code,false,401]]){
 const response=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(authenticated?{Authorization:'Bearer '+token}:{})},body:JSON.stringify('malformed scalar')});
 results.push({name:method+' '+path+' '+(authenticated?'authenticated':'anonymous'),actual_status:response.status,expected_status:expected,status:response.status===expected?'PASS':'FAIL'});
}
await writeFile((process.env.CHECKPOINT_ARTIFACT_DIR??'/artifacts')+'/malformed-json-'+label+'.json',JSON.stringify({scope:'Real HTTP scalar JSON handling; no business mutation attempted',results},null,2),{flag:'wx'});console.log(JSON.stringify(results));if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
