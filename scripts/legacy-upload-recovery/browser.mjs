// Actual browser HTTP contract, compiled authenticated app, real SQL/private files.
// There is currently no nonfinancial batch-upload screen; do not invent one for tests.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {spawnSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
import {chromium,firefox,webkit} from 'playwright';
import {observeNetworkQuiet} from '/workspace/scripts/local/observe-network-quiet.mjs';
import {waitForDocumentReady} from '/workspace/scripts/local/wait-for-document-ready.mjs';
import {fault,hash} from './protocol.mjs';
import {saveTrace} from './trace.mjs';
assert.equal(process.env.ACADEMIXY_CHECKPOINT,'isolated-synthetic-v1');
const f=JSON.parse(fs.readFileSync('/runtime/storage-recovery-accounts.json'));assert.equal(f.run,process.env.CHECKPOINT_RUN);
const out=process.env.CHECKPOINT_ARTIFACT_DIR,base='http://127.0.0.1:8095',results=[];fs.mkdirSync(out,{recursive:true});
function sql(query,params=[]){const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout).data;}
for(const[engine,type]of Object.entries({chromium,firefox,webkit})){
 const a=f.actors[engine],login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:a.email,password:a.password})});assert.equal(login.status,200);const session=(await login.json()).data;
 const browser=await type.launch({headless:true,...(engine==='chromium'?{executablePath:'/usr/bin/chromium'}:{})});
 try{for(const mode of ['single','mixed','uncertain']){
  const label=engine+'-'+mode,context=await browser.newContext(),errors=[],consoleErrors=[],httpErrors=[];context.on('weberror',event=>errors.push(event.error().message));await context.tracing.start({screenshots:true,snapshots:true});
  await context.addInitScript(session=>{if(location.origin!=='http://127.0.0.1:8095')return;localStorage.setItem('auth_token',session.token);localStorage.setItem('academixy_user',JSON.stringify(session.user));localStorage.setItem('academixy_school_id',String(session.user.school_id));},session);
  const page=await context.newPage(),quiet=observeNetworkQuiet(page);page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});page.on('response',r=>{if(r.status()>=400)httpErrors.push({path:new URL(r.url()).pathname,status:r.status()});});
  try{
   await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());await page.goto(base+'/dashboard/settings');await page.getByRole('button',{name:'Edit Information',exact:true}).waitFor();const readiness=await waitForDocumentReady(page,quiet);
   const ns=Array.from({length:mode==='single'?1:3},(_,i)=>f.prefix+'legacy-browser-'+label+'-'+i+'-'+randomUUID()+'.txt'+(mode==='mixed'&&i===1?'.exe':'')),bs=ns.map(n=>Buffer.from('Actual browser legacy bytes '+n));
   const action=()=>page.evaluate(async({names,texts,actor,token})=>{const form=new FormData();for(const[k,v]of Object.entries({entity_type:'user',entity_id:actor,file_category:'document',access_level:'private'}))form.set(k,String(v));names.forEach((n,i)=>form.append(names.length===1?'file':'files[]',new Blob([texts[i]],{type:'text/plain'}),n));const r=await fetch('/api/uploads/'+(names.length===1?'file':'batch'),{method:'POST',headers:{Authorization:'Bearer '+token},body:form});return{status:r.status,body:await r.json()};},{names:ns,texts:bs.map(b=>b.toString('utf8')),actor:a.id,token:session.token});
   let response;if(mode==='uncertain'){const r=await fault({directory:'/private/uploads/school_group_'+a.school+'/'+a.school+'/users/'+a.id+'/document',out,label,mode:'lost-ack-error',target:2,expected:bs,action});response=r.response;assert.equal(r.commits,2);assert.equal(response.status,503);assert.equal(response.body.success,false);assert.deepEqual(response.body.data.map(x=>x.outcome),['COMMITTED','OUTCOME_UNKNOWN','NOT_STARTED']);assert.equal(response.body.data[1].url,undefined);assert.equal(response.body.data[2].url,undefined);}else{response=await action();assert.equal(response.status,201);assert.equal(response.body.success,true);if(mode==='single')assert.equal(response.body.data.outcome,'COMMITTED');else assert.deepEqual(response.body.data.map(x=>x.outcome),['COMMITTED','FAILED_BEFORE_COMMIT','COMMITTED']);}
   assert.equal(Object.hasOwn(response.body,'_legacy_upload_uncertain'),false);
   for(let i=0;i<ns.length;i++){const rows=sql('SELECT * FROM uploaded_files WHERE user_id=? AND school_id=? AND file_name=?',[a.id,a.school,ns[i]]),present=mode==='single'||(mode==='mixed'?i!==1:i<2);assert.equal(rows.length,present?1:0);if(present){assert.equal(rows[0].deleted_at,null);assert.equal(hash(fs.readFileSync(rows[0].file_path)),hash(bs[i]));assert.equal(sql("SELECT id FROM audit_logs WHERE entity_type='uploaded_file' AND entity_id=? AND action='uploaded'",[rows[0].id]).length,1);const download=await fetch(base+'/api/uploads/download/'+rows[0].id,{headers:{Authorization:'Bearer '+session.token}});assert.equal(download.status,200);assert.equal(hash(Buffer.from(await download.arrayBuffer())),hash(bs[i]));}}
   assert.deepEqual(errors,[]);assert.deepEqual(httpErrors,mode==='uncertain'?[{path:'/api/uploads/batch',status:503}]:[]);assert.ok(consoleErrors.every(m=>mode==='uncertain'&&/^Failed to load resource:.*(?:status of 503|503 \(Service Unavailable\))/.test(m)),'Unexpected console errors: '+consoleErrors.join('\n'));results.push({name:label,status:'PASS',kind:'real_browser_HTTP_SQL_files_contract_not_product_batch_UI',readiness,page_errors:errors,expected_http_errors:httpErrors,expected_console_errors:consoleErrors});
  }catch(error){results.push({name:label,status:'FAIL',message:error.stack,page_errors:errors,http_errors:httpErrors,console_errors:consoleErrors});}
  finally{quiet.dispose();await page.screenshot({path:out+'/'+label+'.png'});await saveTrace(context,label,[session.token,session.refresh_token,a.password],out);await context.close();const expected=mode==='uncertain'?[{path:'/api/uploads/batch',status:503}]:[];if(errors.length||JSON.stringify(httpErrors)!==JSON.stringify(expected)||!consoleErrors.every(m=>mode==='uncertain'&&/^Failed to load resource:.*(?:status of 503|503 \(Service Unavailable\))/.test(m))){results.at(-1).status='FAIL';results.at(-1).message??='Unexpected browser/HTTP/console error including cleanup';}fs.writeFileSync(out+'/results.json',JSON.stringify({scope:'Three-engine authenticated compiled-app browser HTTP contracts; real backend/database/files. Batch product UI is absent/nonfinancial caller not added; communications implementation untouched.',results},null,2));}
 }}finally{await browser.close();}
}
assert.equal(results.length,9);process.exitCode=results.some(x=>x.status!=='PASS')?1:0;
