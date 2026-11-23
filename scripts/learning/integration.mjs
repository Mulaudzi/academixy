import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const base=process.env.ACADEMIXY_TEST_API_BASE||'http://127.0.0.1:8083/api';
const accountPath=process.env.ACADEMIXY_TEST_ACCOUNTS;
if(!accountPath)throw new Error('ACADEMIXY_TEST_ACCOUNTS is required');
const accounts=JSON.parse(await readFile(accountPath,'utf8'));
const results=[];

async function request(method,path,token,body){
 const response=await fetch(base+path,{method,headers:{Accept:'application/json',...(token?{Authorization:`Bearer ${token}`}:{}),...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
 const text=await response.text();let payload;
 try{payload=JSON.parse(text);}catch{throw new Error(`${method} ${path} returned non-JSON status ${response.status}`);}
 return{response,payload};
}
async function login(role){
 const account=accounts.find(item=>item.role===role);assert.ok(account,`missing ${role} fixture`);
 const{response,payload}=await request('POST','/auth/login',null,{email:account.email,password:account.password});
 assert.equal(response.status,200);assert.equal(payload.success,true);assert.ok(payload.data?.token);return payload.data.token;
}
async function test(name,operation){try{await operation();results.push({name,status:'PASS'});console.log(`PASS ${name}`);}catch(error){results.push({name,status:'FAIL',message:error.message});console.error(`FAIL ${name}: ${error.message}`);}}

const admin=await login('admin');const student=await login('student');
await test('progress requires an authenticated actor',async()=>{
 const anonymous=await request('GET','/tutorials/progress');const adminProgress=await request('GET','/tutorials/progress',admin);
 assert.equal(anonymous.response.status,401);assert.equal(anonymous.payload.success,false);
 assert.equal(adminProgress.response.status,200);assert.equal(adminProgress.payload.success,true);
});
await test('invalid tutorial progress is rejected',async()=>{
 const result=await request('PUT','/tutorials/progress',admin,{tutorial_key:'not-a-tutorial',step:0,status:'active'});
 assert.equal(result.response.status,422);assert.equal(result.payload.success,false);
});
await test('admin progress persists and only one guide remains active',async()=>{
 let result=await request('PUT','/tutorials/progress',admin,{tutorial_key:'admissions',step:1,status:'active'});assert.equal(result.response.status,200);
 result=await request('PUT','/tutorials/progress',admin,{tutorial_key:'grades',step:2,status:'active'});assert.equal(result.response.status,200);
 result=await request('GET','/tutorials/progress',admin);assert.equal(result.payload.data.tutorials.admissions.status,'skipped');assert.deepEqual({step:result.payload.data.tutorials.grades.step,status:result.payload.data.tutorials.grades.status},{step:2,status:'active'});
});
await test('completion and student-specific progress persist independently',async()=>{
 let result=await request('PUT','/tutorials/progress',admin,{tutorial_key:'grades',step:2,status:'completed'});assert.equal(result.response.status,200);
 result=await request('PUT','/tutorials/progress',student,{tutorial_key:'student-quick-start',step:1,status:'active'});assert.equal(result.response.status,200);
 const adminProgress=(await request('GET','/tutorials/progress',admin)).payload.data.tutorials;
 const studentProgress=(await request('GET','/tutorials/progress',student)).payload.data.tutorials;
 assert.equal(adminProgress.grades.status,'completed');assert.equal(studentProgress['student-quick-start'].status,'active');assert.equal(studentProgress.grades,undefined);
});

const receipt={at:new Date().toISOString(),synthetic:true,base,results};
await writeFile(root+'storage/local/learning-api-regression.json',JSON.stringify(receipt,null,2));
if(results.some(item=>item.status==='FAIL'))process.exitCode=1;
