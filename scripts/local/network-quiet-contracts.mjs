// Real health transport only: proves public500ms quiet and unchanged8000ms refusal; no fixtures/auth/data writes.
import assert from 'node:assert/strict';
import{readFile,writeFile,mkdir}from'node:fs/promises';
import{createHash}from'node:crypto';
import{chromium,firefox,webkit}from'playwright';
import{observeNetworkQuiet}from'./observe-network-quiet.mjs';
const out=process.env.CHECKPOINT_ARTIFACT_DIR,run=process.env.CHECKPOINT_RUN,base='http://127.0.0.1:8095';
if(process.env.APP_ENV!=='local'||process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1'||process.env.DB_NAME!=='academixy_local_checkpoint'||!/^\d{8}T\d{6}Z$/.test(run||'')||!/^\/artifacts\/[a-z0-9-]+$/.test(out||''))throw Error('Marked isolated runner and unique artifacts required');
await mkdir(out,{recursive:true});await writeFile(out+'/readiness-claim.json',JSON.stringify({run,scope:'Real healthGET only, no fixtures/auth/business writes; same500ms quiet/8000ms deadline'}),{flag:'wx'});
const results=[],deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};},sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function bounded(promise,label){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('Diagnostic barrier failed: '+label)),12000))]);}finally{clearTimeout(timer);}}
for(const[engine,type]of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch({headless:true,...(engine==='chromium'?{executablePath:'/usr/bin/chromium'}:{})});
 try{for(const kind of ['pending-quiet','deadline']){
  const context=await browser.newContext(),errors=[],routeErrors=[],release=deferred(),captured=deferred(),completed=deferred();let page,quiet,healthStatus,finishedAt,measurement,routeStarted=false;
  context.on('weberror',e=>errors.push(e.error().message));await context.tracing.start({screenshots:true,snapshots:true});
  try{
   page=await context.newPage();page.setDefaultTimeout(8000);quiet=observeNetworkQuiet(page);
   await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
   await page.goto(base+'/login');await quiet.wait(()=>page.evaluate(()=>{const el=document.querySelector('input[type=email]');return!!el&&el.getClientRects().length>0&&!el.disabled&&!el.readOnly;}));
   page.on('requestfinished',r=>{if(new URL(r.url()).pathname==='/api/health')finishedAt=Date.now();});
   await page.route(base+'/api/health',async route=>{routeStarted=true;try{const response=await route.fetch();healthStatus=response.status();captured.resolve();await bounded(release.promise,'held realhealth response release');await route.fulfill({response});}catch(e){routeErrors.push(e.message);captured.resolve();}finally{completed.resolve();}});
   await page.evaluate(()=>{window.healthProofFinished=false;void fetch('/api/health').then(()=>{window.healthProofFinished=true;}).catch(e=>{window.healthProofError=e.message;window.healthProofFinished=true;});});await bounded(captured.promise,'realhealth response');assert.equal(healthStatus,200);assert.equal(quiet.snapshot().pending,1);
   let evidence;
   if(kind==='pending-quiet'){
    let settled=false;const waiting=quiet.wait().then(value=>{settled=true;return value;});await sleep(1100);assert.equal(settled,false,'Cannot pass after500ms while request is held');const pendingAt1100=quiet.snapshot().pending;assert.equal(pendingAt1100,1);release.resolve();const condition=await waiting;assert.ok(finishedAt);const afterFinish=Date.now()-finishedAt;assert.ok(afterFinish>=500,'Must preserve500ms quiet after actualrequestfinished');assert.equal(condition.pending,0);assert.ok(condition.quietForMs>=500);evidence={actual_health_status:healthStatus,pending_at1100:pendingAt1100,settled_before_release:false,quiet_after_actual_finish_ms:afterFinish,condition};
   }else{
    const start=Date.now();let failure;try{await quiet.wait();}catch(e){failure=e;}const elapsed=Date.now()-start;measurement={elapsed_ms:elapsed,deadline_ms:8000,error_name:failure?.name,error:failure?.message,observer:quiet.snapshot()};assert.ok(failure,'Held request must fail original8000ms budget');assert.equal(failure.name,'NetworkQuietTimeoutError');assert.match(failure.message,/after8000ms/);assert.match(failure.message,/1 pending requests/);assert.ok(elapsed>=8000);assert.ok(elapsed<10000,'No raised deadline/retry is allowed');assert.equal(quiet.snapshot().disposed,true);assert.equal(quiet.snapshot().pending,0);evidence={actual_health_status:healthStatus,held_for_ms:elapsed,deadline_ms:8000,error:failure.message,disposed_on_timeout:true};
   }
   release.resolve();await bounded(completed.promise,'route completion');await page.waitForFunction(()=>window.healthProofFinished===true);assert.equal(await page.evaluate(()=>window.healthProofError),undefined);assert.deepEqual(errors,[]);assert.deepEqual(routeErrors,[]);results.push({engine,name:kind==='pending-quiet'?'Real pending health blocks beyond1100ms and requires500ms quiet afterfinish':'Real sustained health request refuses at original8000ms deadline and disposes',status:'PASS',evidence});
  }catch(e){results.push({engine,name:kind,status:'FAIL',message:e.stack,measurement,errors,routeErrors});}
  finally{
   release.resolve();if(page){try{if(routeStarted)await bounded(completed.promise,'finalroute cleanup');}catch(e){routeErrors.push(e.message);}try{await page.screenshot({path:out+'/'+engine+'-'+kind+'.png'});}catch(e){routeErrors.push(e.message);}}quiet?.dispose();await context.tracing.stop({path:out+'/'+engine+'-'+kind+'-trace.zip'});await context.close();const row=results.at(-1);if(routeErrors.length||errors.length){row.status='FAIL';row.cleanup_errors=routeErrors;row.errors=errors;}await writeFile(out+'/network-quiet-contracts.json',JSON.stringify({run,scope:'Real healthGET transport barrier and timer/disposal proof only, no core/business persistence or rootcause attribution.',helper_sha256:createHash('sha256').update(await readFile(new URL('./observe-network-quiet.mjs',import.meta.url))).digest('hex'),results},null,2));console.log(row.status+' '+engine+' '+kind);
  }
 }}finally{await browser.close();}
}
assert.equal(results.length,6);assert.equal(results.filter(r=>r.status!=='PASS').length,0);
