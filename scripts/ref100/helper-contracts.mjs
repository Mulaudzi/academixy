// Controlled envelope/termination unit evidence only; not database acceptance.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir}from'node:fs/promises';
import{createHash}from'node:crypto';
import ts from'typescript';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw Error('Synthetic runner required');
const out=process.env.CHECKPOINT_ARTIFACT_DIR;assert.ok(out);await mkdir(out,{recursive:true});
const path=process.env.REFERENCE_SOURCE_PATH??'src/lib/referenceChoices.ts',source=await readFile(path,'utf8');
const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const{collectReferenceChoices,referenceId}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
const results=[];const rows=n=>Array.from({length:n},(_,i)=>({id:i+1,school_id:1,name:'Choice '+i}));
const outer=(data,total,page=1,limit=100)=>({success:true,data,meta:{total,page,limit,pages:Math.ceil(total/limit)}});
const nested=(data,total,page=1,limit=100)=>({success:true,data:{classes:data,meta:{total,page,limit,pages:Math.ceil(total/limit)}}});
function setup(endpoint,responses,options={}){
 const controller=new AbortController(),requests=[];let current=true;
 const read=async(url,signal)=>{requests.push(url);assert.equal(signal,controller.signal);assert.ok(responses.length,'Unexpected extra request');const result=responses.shift();return typeof result==='function'?result({controller,invalidate:()=>current=false}):result;};
 return{controller,requests,run:()=>collectReferenceChoices(endpoint,read,{signal:controller.signal,current:()=>current,schoolId:1,...options})};
}
async function test(name,fn){try{await fn();results.push({name,status:'PASS'});}catch(e){results.push({name,status:'FAIL',message:e.stack});}console.log(results.at(-1).status+' '+name);await writeFile(out+'/helper-contract-results.json',JSON.stringify({scope:'Controlled unit envelopes and scheduling; never database or full browser acceptance',source_sha256:createHash('sha256').update(source).digest('hex'),results},null,2));}
for(const count of[0,1,99,100,101,205])for(const endpoint of['/classes','/teachers','/parents','/students','/users'])await test(endpoint+' complete '+count+' choices and exact requests',async()=>{
 const data=rows(count),pages=Math.max(1,Math.ceil(count/100)),responses=Array.from({length:pages},(_,i)=>(endpoint==='/classes'?nested:outer)(data.slice(i*100,(i+1)*100),count,i+1));const s=setup(endpoint,responses);assert.deepEqual(await s.run(),data);assert.equal(s.requests.length,pages);assert.equal(new Set(s.requests).size,pages);
});
for(const endpoint of['/subjects','/tasks/assignees','/transport/routes'])for(const count of[0,1,100,205])await test(endpoint+' existing unpaged '+count+' contract uses one request',async()=>{const data=rows(count),s=setup(endpoint,[{success:true,data}]);assert.deepEqual(await s.run(),data);assert.deepEqual(s.requests,[endpoint]);});
for(const response of[null,[],{}, {success:false,data:[]},{success:true,data:{}},outer([],1),outer(rows(1),1,2),outer(rows(1),1,1,0),{...outer(rows(1),1),meta:{total:true,page:1,limit:100,pages:1}},{...outer(rows(1),1),meta:{total:1,page:1,limit:100,pages:2}},outer([{name:'No id'}],1),outer([{id:'unsafe'}],1),outer([{id:1,school_id:2}],1)])await test('Malformed/unauthorized envelope '+JSON.stringify(response).slice(0,100)+' fails closed',async()=>{const s=setup('/teachers',[response]);await assert.rejects(s.run());});
await test('A final short page completes without requesting an empty extra page',async()=>{const s=setup('/parents',[outer(rows(100),101),outer([{id:101,school_id:1}],101,2)]);assert.equal((await s.run()).length,101);assert.equal(s.requests.length,2);});
await test('An empty subsequent page cannot masquerade as complete',async()=>{const s=setup('/parents',[outer(rows(100),101),outer([],101,2)]);await assert.rejects(s.run());});
await test('Changed metadata refuses incomplete mixed collection',async()=>{const s=setup('/teachers',[outer(rows(100),101),outer([{id:101}],102,2)]);await assert.rejects(s.run());});
await test('Overlapping pages cannot silently drop a missing canonical identifier',async()=>{const s=setup('/teachers',[outer(rows(100),101),outer([{id:100,school_id:1,name:'Choice 99'}],101,2)]);await assert.rejects(s.run());});
await test('Identical complete-array identities deduplicate safely',async()=>{const s=setup('/subjects',[{success:true,data:[{id:1,name:'A'},{id:'1',name:'A'}]}]);assert.deepEqual(await s.run(),[{id:1,name:'A'}]);const t=setup('/subjects',[{success:true,data:[{id:1,name:'A'},{id:1,name:'A'}]}]);assert.deepEqual(await t.run(),[{id:1,name:'A'}]);});
await test('Conflicting duplicate identity is never silently selected',async()=>{const s=setup('/subjects',[{success:true,data:[{id:1,name:'A'},{id:1,name:'B'}]}]);await assert.rejects(s.run());});
await test('Middle-page network failure rejects the whole load without partial return',async()=>{const s=setup('/classes',[nested(rows(100),205),()=>Promise.reject(Error('Simulated unit network interruption'))]);await assert.rejects(s.run(),/network interruption/);assert.equal(s.requests.length,2);});
await test('Obsolete continuation after awaited page never requests next page',async()=>{const s=setup('/classes',[({invalidate})=>{invalidate();return nested(rows(100),205);}]);await assert.rejects(s.run(),e=>e.name==='AbortError');assert.equal(s.requests.length,1);});
await test('Already aborted load performs no read',async()=>{const s=setup('/teachers',[]);s.controller.abort();await assert.rejects(s.run(),e=>e.name==='AbortError');assert.equal(s.requests.length,0);});
await test('Signal aborted during a read cannot return values',async()=>{const s=setup('/subjects',[({controller})=>{controller.abort();return{success:true,data:rows(1)};}]);await assert.rejects(s.run(),e=>e.name==='AbortError');});
await test('Configured record bound is observable before any next-page storm',async()=>{const s=setup('/classes',[nested(rows(100),5001)]);await assert.rejects(s.run(),/too large/);assert.equal(s.requests.length,1);});
await test('Complete array bound is also enforced',async()=>{const s=setup('/subjects',[{success:true,data:rows(5001)}]);await assert.rejects(s.run(),/too large/);});
await test('Server-clamped page size follows its actual metadata',async()=>{const s=setup('/teachers',[outer(rows(2),3,1,2),outer([{id:3}],3,2,2)]);assert.equal((await s.run()).length,3);assert.ok(s.requests[1].includes('limit=2'));});
await test('Existing query filters survive explicit page and limit parameters',async()=>{const s=setup('/classes?grade=8',[nested([],0)]);await s.run();assert.equal(new URL(s.requests[0],'http://unit.test').searchParams.get('grade'),'8');});
for(const endpoint of['/unknown','https://foreign.test/classes','//foreign.test/classes'])await test('Unknown or external reference is rejected without HTTP '+endpoint,async()=>{const s=setup(endpoint,[]);await assert.rejects(s.run());assert.equal(s.requests.length,0);});
await test('Canonical ID validation rejects booleans, zero and unsafe integers',async()=>{for(const value of[false,true,0,-1,1.2,'01','1e2',Number.MAX_SAFE_INTEGER+1,null,{}])assert.equal(referenceId(value),null);assert.equal(referenceId(1),'1');assert.equal(referenceId('1234567890123'),'1234567890123');});
await test('Exact 5000-record 50-page maximum completes without extra request',async()=>{const data=rows(5000),responses=Array.from({length:50},(_,i)=>outer(data.slice(i*100,(i+1)*100),5000,i+1));const s=setup('/teachers',responses);assert.equal((await s.run()).length,5000);assert.equal(s.requests.length,50);});
if(results.some(r=>r.status!=='PASS'))process.exitCode=1;
