import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url)),base=(process.env.ACADEMIXY_TEST_BASE||'http://127.0.0.1:8090')+'/api';
const accounts=JSON.parse(await readFile(root+'storage/local/test-accounts.json','utf8'));
const fixtures=JSON.parse(await readFile(root+'storage/local/security-fixtures.json','utf8'));
const tokens={},results=[];
for(const role of ['admin','parent','student']){const r=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(accounts.find(a=>a.role===role))});const j=await r.json();assert.ok(j.data?.token,'Synthetic login failed');tokens[role]=j.data.token;}
function request(role,path,options={}){return fetch(base+path,{...options,headers:{...options.headers,Authorization:`Bearer ${tokens[role]}`}});}
async function test(name,fn){try{await fn();results.push({name,status:'PASS'});console.log('PASS '+name);}catch(e){results.push({name,status:'FAIL',message:e.message});console.log('FAIL '+name+': '+e.message);}}
await test('Academic report is a valid PDF with family and school restrictions',async()=>{
 const path=`/pdf/report-card/${fixtures.student}/1`;const r=await request('parent',path);assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/pdf/);const bytes=Buffer.from(await r.arrayBuffer());assert.equal(bytes.subarray(0,5).toString(),'%PDF-');assert.ok(bytes.length>1000);
 assert.equal((await fetch(base+path)).status,401);
 assert.ok([403,404].includes((await request('student',`/pdf/report-card/${fixtures.foreign}/1`)).status));
});
await test('Bulk student CSV respects school scope and blocks family bulk access',async()=>{
 const r=await request('admin','/export/students/csv');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/text\/csv/);const csv=await r.text();assert.match(csv,/Student Id/);assert.equal(csv.includes('Foreign Child'),false);
 assert.equal((await request('parent','/export/students/csv')).status,403);
 assert.equal((await request('admin','/export/students/csv?school_id=2')).status,403);
});
await test('Administrator deletes another uploader document with persistent readback',async()=>{
 const form=new FormData();form.set('entity_type','student');form.set('entity_id',String(fixtures.student));form.set('file',new Blob(['Synthetic delete probe'],{type:'text/plain'}),'delete-probe.txt');
 const upload=await request('student','/uploads/file',{method:'POST',body:form});const j=await upload.json();assert.ok(upload.ok&&j.success);const path=j.data.url.replace(/^\/api/,'');const id=path.split('/').at(-1);
 assert.equal((await request('admin','/uploads/'+id,{method:'DELETE'})).status,200);assert.equal((await request('student',path)).status,404);assert.equal((await request('admin','/uploads/'+id,{method:'DELETE'})).status,404);
});
await writeFile(root+'storage/local/core-documents.json',JSON.stringify({at:new Date().toISOString(),results},null,2));if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
