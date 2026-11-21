// Real static font transport only; no authentication, fixtures, business writes, or fabricated responses.
import assert from 'node:assert/strict';
import{readFile,writeFile,mkdir}from'node:fs/promises';
import{createHash}from'node:crypto';
import{chromium,firefox,webkit}from'playwright';
import{observeNetworkQuiet}from'../local/observe-network-quiet.mjs';
import{waitForDocumentReady}from'../local/wait-for-document-ready.mjs';
const out=process.env.CHECKPOINT_ARTIFACT_DIR,run=process.env.CHECKPOINT_RUN,base='http://127.0.0.1:8095';
if(process.env.APP_ENV!=='local'||process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1'||process.env.DB_NAME!=='academixy_local_checkpoint'||!/^\d{8}T\d{6}Z$/.test(run||'')||!/^\/artifacts\/[a-z0-9-]+$/.test(out||''))throw Error('Marked isolated runner and unique artifacts required');
await mkdir(out,{recursive:true});await writeFile(out+'/font-readiness-claim.json',JSON.stringify({run,scope:'Real login staticfontGET only; existing500ms quiet/8000ms deadline, no auth/data writes'}),{flag:'wx'});
const results=[],deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};},sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function bounded(promise,label){let timer;try{return await Promise.race([promise,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('Barrier failed: '+label)),12000))]);}finally{clearTimeout(timer);}}
for(const[engine,type]of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch({headless:true,...(engine==='chromium'?{executablePath:'/usr/bin/chromium'}:{})});
 const context=await browser.newContext(),errors=[],routeErrors=[],release=deferred(),captured=deferred(),completed=deferred();let page,quiet,actualStatus,actualBytes,finishedAt,routeStarted=false,pathname,measurement,waitingOutcome,observedWaiting;
 context.on('weberror',e=>errors.push(e.error().message));await context.tracing.start({screenshots:true,snapshots:true});
 try{
  page=await context.newPage();page.setDefaultTimeout(8000);quiet=observeNetworkQuiet(page);
  await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
  page.on('requestfinished',r=>{if(new URL(r.url()).pathname===pathname)finishedAt=Date.now();});
  await page.route(/\/assets\/inter-latin-600-normal[^/]*\.woff2$/,async route=>{routeStarted=true;try{pathname=new URL(route.request().url()).pathname;const response=await route.fetch();actualStatus=response.status();actualBytes=(await response.body()).length;captured.resolve();await bounded(release.promise,'realfont release');await route.fulfill({response});}catch(e){routeErrors.push(e.message);captured.resolve();}finally{completed.resolve();}});
  await page.goto(base+'/login',{waitUntil:'domcontentloaded'});await page.locator('input[type=email]').waitFor({state:'visible'});
  await page.evaluate(()=>{window.fontProofDone=false;void document.fonts.load('600 16px Inter','Academixy').then(faces=>{window.fontProofFaces=faces.length;window.fontProofDone=true;}).catch(e=>{window.fontProofError=e.message;window.fontProofDone=true;});});
  await bounded(captured.promise,'actual600Interwoff2');assert.equal(actualStatus,200);assert.ok(actualBytes>0);assert.match(pathname,/inter-latin-600-normal.*\.woff2$/);
  let settled=false;const start=Date.now(),waiting=waitForDocumentReady(page,quiet);observedWaiting=waiting.then(value=>{settled=true;waitingOutcome={status:'fulfilled',condition:value};},error=>{settled=true;waitingOutcome={status:'rejected',name:error.name,message:error.message};});await sleep(1100);
  measurement={elapsed_ms:Date.now()-start,settled,observer:quiet.snapshot(),document:await page.evaluate(()=>({state:document.readyState,fonts:document.fonts.status,fontProofDone:window.fontProofDone}))};
  assert.equal(settled,false,'Document guard cannot pass while realfont response is held');assert.ok(measurement.observer.pending>=1);assert.equal(measurement.document.fonts,'loading');assert.equal(measurement.document.fontProofDone,false);
  release.resolve();const condition=await waiting;assert.ok(finishedAt);const afterFinish=Date.now()-finishedAt;assert.ok(afterFinish>=500,'Same500ms quiet after actual font terminal');assert.equal(condition.pending,0);assert.ok(condition.quietForMs>=500);assert.ok(Date.now()-start<8000);assert.equal(await page.evaluate(()=>document.readyState),'complete');assert.equal(await page.evaluate(()=>document.fonts.status),'loaded');await page.waitForFunction(()=>window.fontProofDone===true);assert.ok(await page.evaluate(()=>window.fontProofFaces)>0);assert.equal(await page.evaluate(()=>window.fontProofError),undefined);assert.deepEqual(errors,[]);assert.deepEqual(routeErrors,[]);
  results.push({engine,name:'Real held600Interfont blocks document boundary and preserves500ms quiet after terminal',status:'PASS',evidence:{pathname,status:actualStatus,actual_bytes:actualBytes,held:measurement,quiet_after_font_finish_ms:afterFinish,condition,deadline_ms:8000}});
 }catch(e){results.push({engine,name:'Real held600Interfont document boundary',status:'FAIL',message:e.stack,measurement,errors,routeErrors});}
 finally{
  release.resolve();if(routeStarted){try{await bounded(completed.promise,'route cleanup');}catch(e){routeErrors.push(e.message);}}try{if(page)await page.screenshot({path:out+'/'+engine+'-font.png'});}catch(e){routeErrors.push(e.message);}quiet?.dispose();if(observedWaiting)await observedWaiting;results.at(-1).wait_outcome=waitingOutcome;await context.tracing.stop({path:out+'/'+engine+'-font-trace.zip'});await context.close();await browser.close();const row=results.at(-1);if(errors.length||routeErrors.length){row.status='FAIL';row.errors=errors;row.cleanup_errors=routeErrors;}
  const hashes={};for(const file of ['../local/observe-network-quiet.mjs','../local/wait-for-document-ready.mjs'])hashes[file]=createHash('sha256').update(await readFile(new URL(file,import.meta.url))).digest('hex');await writeFile(out+'/font-readiness.json',JSON.stringify({run,scope:'Staticfont transport/document readiness only, not business acceptance or universal navigation rootcause proof.',hashes,results},null,2));console.log(row.status+' '+engine+' font-document-ready');
 }
}
assert.equal(results.length,3);assert.equal(results.filter(r=>r.status!=='PASS').length,0);
