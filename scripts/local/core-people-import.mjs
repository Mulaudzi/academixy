import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {waitForAdminLoginBudget} from './login-budget.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const base=(process.env.ACADEMIXY_TEST_BASE||'http://127.0.0.1:8090')+'/api';
const accounts=JSON.parse(await readFile(root+'storage/local/test-accounts.json','utf8'));
const results=[];
const tag=Date.now().toString(36)+randomBytes(2).toString('hex');

async function login(role){
 const account=accounts.find(item=>item.role===role);
 const response=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(account)});
 const json=await response.json();
 assert.equal(response.status,200,JSON.stringify(json));
 return json.data.token;
}

async function request(token,method,path,body,idempotencyKey){
 const response=await fetch(base+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json',...(idempotencyKey?{'Idempotency-Key':idempotencyKey}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 const text=await response.text();
 let json;
 try{json=JSON.parse(text);}catch{json=null;}
 return{status:response.status,body:json,text,cacheControl:response.headers.get('cache-control')};
}

async function test(name,run){
 try{const detail=await run();results.push({name,status:'PASS',detail});console.log('PASS '+name);}
 catch(error){results.push({name,status:'FAIL',message:error.stack||error.message});console.log('FAIL '+name+': '+error.message);}
 await writeFile(root+'storage/local/core-people-import.json',JSON.stringify({at:new Date().toISOString(),scope:'Local synthetic MariaDB/API people import authorization, validation, commit, replay, recovery and persisted readback',tag,results},null,2));
}

await waitForAdminLoginBudget(1);
const admin=await login('admin');
const teacher=await login('teacher');

await test('Non-admin role cannot preview a people import',async()=>{
 const denied=await request(teacher,'POST','/imports/students/preview',{csv:'first_name,last_name\nDenied,Import\n'});
 assert.equal(denied.status,403,denied.text);
});

await test('Malformed and password-bearing CSV files are rejected',async()=>{
 for(const csv of ['first_name,last_name\n"Broken,Import\n','first_name,last_name,password\nSecret,Rejected,NotStored123\n']){
  const denied=await request(admin,'POST','/imports/students/preview',{csv});
  assert.equal(denied.status,422,denied.text);
 }
});

const fixtures={
 students:{email:`student.${tag}@example.test`,csv:`first_name,last_name,email,grade\nStudent,Synthetic,student.${tag}@example.test,Grade 8\n`},
 teachers:{email:`teacher.${tag}@example.test`,csv:`first_name,last_name,email,qualification\nTeacher,Synthetic,teacher.${tag}@example.test,BEd\n`},
 parents:{email:`parent.${tag}@example.test`,csv:`first_name,last_name,email,occupation\nParent,Synthetic,parent.${tag}@example.test,Engineer\n`},
 staff:{email:`staff.${tag}@example.test`,csv:`first_name,last_name,email,department,position\nStaff,Synthetic,staff.${tag}@example.test,Operations,Coordinator\n`},
 drivers:{email:`driver.${tag}@example.test`,csv:`first_name,last_name,email,phone,license_number,license_class,license_expiry_date,emergency_contact_name,emergency_contact_phone,employment_date,years_experience\nDriver,Synthetic,driver.${tag}@example.test,+27820000003,IMPORT-${tag},C,2030-12-31,Synthetic Contact,+27820000004,2026-11-21,5\n`},
};

for(const[resource,fixture]of Object.entries(fixtures))await test(resource+' preview, concurrent commit, replay recovery and API readback',async()=>{
 const preview=await request(admin,'POST',`/imports/${resource}/preview`,{csv:fixture.csv});
 assert.equal(preview.status,200,preview.text);
 assert.equal(preview.body?.data?.valid,true,preview.text);
 const token=preview.body.data.token;
 const repeatedPreview=await request(admin,'POST',`/imports/${resource}/preview`,{csv:fixture.csv});
 assert.equal(repeatedPreview.body?.data?.token,token);
 const commits=await Promise.all([
  request(admin,'POST',`/imports/${resource}/commit`,{token},token),
  request(admin,'POST',`/imports/${resource}/commit`,{token},token),
 ]);
 assert.ok(commits.every(item=>item.status===201),JSON.stringify(commits));
 assert.deepEqual(commits[0].body,commits[1].body);
 const recovered=await request(admin,'GET',`/imports/${resource}/operations/${token}`);
 assert.equal(recovered.status,200,recovered.text);
 assert.match(recovered.cacheControl||'',/no-store/);
 assert.deepEqual(recovered.body?.data,commits[0].body?.data);
 const list=await request(admin,'GET',`/${resource}?search=${encodeURIComponent(fixture.email)}&limit=50&page=1`);
 assert.equal(list.status,200,list.text);
 assert.match(JSON.stringify(list.body).toLowerCase(),new RegExp(fixture.email.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
 return{token,count:commits[0].body?.data?.count};
});

if(results.some(result=>result.status==='FAIL'))process.exitCode=1;
