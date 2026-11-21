import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium,firefox,webkit} from 'playwright';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw Error('Synthetic runner required');
const out=process.env.CHECKPOINT_ARTIFACT_DIR,dir=resolve(out,'resource-app'),results=[];await mkdir(out,{recursive:true});
for(const[label,args]of [['typecheck',['node_modules/typescript/bin/tsc','--noEmit','-p','tests/resources/tsconfig.json']],['build',['node_modules/vite/bin/vite.js','build','--config','tests/resources/vite.config.ts']]]){
 const r=spawnSync(process.execPath,args,{encoding:'utf8'});await writeFile(out+'/'+label+'.log',r.stdout+r.stderr,{flag:'wx'});assert.equal(r.status,0,label);
}
const server=createServer(async(req,res)=>{try{const name=new URL(req.url,'http://localhost').pathname,p=resolve(dir,'.'+(name==='/'?'/index.html':name));if(!p.startsWith(dir+'/'))throw Error('path');res.setHeader('Content-Type',extname(p)==='.js'?'text/javascript':extname(p)==='.css'?'text/css':'text/html');res.end(await readFile(p));}catch{res.writeHead(404);res.end();}});await new Promise(r=>server.listen(8096,'127.0.0.1',r));
let browser,context,page,errors;
const control=(method,...args)=>page.evaluate(({method,args})=>window.resourceUnit[method](...args),{method,args});
const count=n=>page.waitForFunction(n=>window.resourceUnit.pending.length===n,n);
async function reply(i,data,status=200){await control('reply',i,data,status);await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
const row=name=>page.getByRole('cell',{name,exact:true});
async function initial(){await count(1);await reply(0,[{id:1,name:'Initial'}]);await row('Initial').waitFor();}
async function form(){await page.getByRole('button',{name:'Add Record',exact:true}).click();}
async function close(){await page.keyboard.press('Escape');await page.getByRole('dialog').waitFor({state:'hidden'});}
async function test(engine,name,fn){context=await browser.newContext();page=await context.newPage();page.setDefaultTimeout(10000);errors=[];page.on('pageerror',e=>errors.push(e.message));await page.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:8096'?r.continue():r.abort());try{await page.goto('http://127.0.0.1:8096',{waitUntil:'domcontentloaded',timeout:30000});await fn();assert.deepEqual(errors,[]);results.push({engine,name,status:'PASS'});}catch(e){results.push({engine,name,status:'FAIL',message:e.message,errors});await page.screenshot({path:out+'/'+engine+'-failed-'+results.length+'.png'});}finally{await context.close();}console.log(results.at(-1).status+' '+engine+' '+name);await writeFile(out+'/results.json',JSON.stringify({scope:'Actual shared component, controlled network promises, real React rendering; no database/provider or business acceptance inferred',results},null,2));}
const pending=()=>page.evaluate(()=>window.resourceUnit.pending.length);
const writes=()=>page.evaluate(()=>window.resourceUnit.pending.filter(r=>r.method==='POST'||r.method==='PUT').length);
const save=()=>page.getByRole('button',{name:'Save',exact:true});
async function draft(name){const n=await pending();await form();await count(n+1);await reply(n,[]);await page.getByLabel('Name',{exact:true}).fill(name);}
async function submit(){await page.locator('form').evaluate(f=>{f.requestSubmit();f.requestSubmit();});await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
try{for(const[engine,type]of Object.entries({chromium,firefox,webkit})){
 browser=await type.launch({headless:true,...(engine==='chromium'?{executablePath:'/usr/bin/chromium'}:{})});
 await test(engine,'Pending old create blocks reopened draft until settlement and current success persists its own UI result',async()=>{
  await initial();await draft('Old');await submit();assert.equal(await writes(),1);await close();await draft('New');assert.equal(await save().isDisabled(),true);await submit();assert.equal(await writes(),1);
  await reply(2,{id:10});assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'New');assert.equal(await save().isEnabled(),true);await submit();assert.equal(await writes(),2);await submit();assert.equal(await writes(),2);await reply(4,{id:11});await page.getByRole('dialog').waitFor({state:'hidden'});await count(6);await reply(5,[{id:11,name:'New'}]);await row('New').waitFor();
 });
 await test(engine,'Old failure leaves newer draft untouched; current failure releases guard for one truthful retry',async()=>{
  await initial();await draft('Old');await submit();await close();await draft('New');await reply(2,{},503);assert.equal(await page.getByRole('alert').count(),0);assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'New');await submit();await reply(4,{},503);await page.getByRole('alert').waitFor();assert.equal(await save().isEnabled(),true);assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'New');await submit();assert.equal(await writes(),3);assert.equal(await page.getByRole('alert').count(),0);await reply(5,{id:11});await count(7);await reply(6,[]);
 });
 await test(engine,'Pending edit retains captured row and payload and cannot be resubmitted through a new form',async()=>{
  await initial();await page.getByRole('button',{name:'Edit',exact:true}).click();await count(2);await reply(1,[]);await page.getByLabel('Name',{exact:true}).fill('Edited');await submit();assert.equal(await page.evaluate(()=>window.resourceUnit.pending[2].method),'PUT');assert.equal(await page.evaluate(()=>window.resourceUnit.pending[2].url.endsWith('/admissions/1')),true);await close();await draft('New');await submit();assert.equal(await writes(),1);await reply(2,{id:1});assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'New');assert.equal(await save().isEnabled(),true);
 });
 await test(engine,'Old success before newer choices cannot unblock incomplete reference loading',async()=>{
  await initial();await draft('Old');await submit();await close();await form();await count(4);await page.getByLabel('Name',{exact:true}).fill('New');await reply(2,{id:10});assert.equal(await save().isDisabled(),true);await submit();assert.equal(await writes(),1);await reply(3,[]);assert.equal(await save().isEnabled(),true);
 });
 await test(engine,'Query remount retains pending guard and obsolete completion cannot reload new query',async()=>{
  await initial();await draft('Old');await submit();await control('query','status=accepted');await count(4);await reply(3,[{id:2,name:'Filtered'}]);await draft('New');assert.equal(await save().isDisabled(),true);await submit();assert.equal(await writes(),1);await reply(2,{id:10});assert.equal(await pending(),5);assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'New');assert.equal(await save().isEnabled(),true);await close();assert.equal(await row('Filtered').count(),1);
 });
 await test(engine,'School remount retains pending guard without restoring old draft or errors',async()=>{
  await initial();await draft('Old');await submit();await control('scope',1,2);await count(4);await reply(3,[{id:2,name:'SchoolTwo'}]);await draft('New');assert.equal(await save().isDisabled(),true);await reply(2,{},503);assert.equal(await page.getByRole('alert').count(),0);assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'New');assert.equal(await save().isEnabled(),true);await close();assert.equal(await row('SchoolTwo').count(),1);
 });
 await test(engine,'Unrendered token replacement fences old error and prevents another write',async()=>{
  await initial();await draft('Old');await submit();assert.equal(await control('token','replacement-unit-token'),'replacement-unit-token');await reply(2,{},503);assert.equal(await page.getByRole('alert').count(),0);assert.equal(await page.getByRole('dialog').count(),0);assert.equal(await writes(),1);
 });
 await test(engine,'Required-field failure acquires no write lock and corrected draft can submit once',async()=>{
  await initial();await draft('');await submit();assert.equal(await writes(),0);await page.getByLabel('Name',{exact:true}).fill('Corrected');await submit();assert.equal(await writes(),1);await reply(2,{},503);assert.equal(await save().isEnabled(),true);
 });
 await test(engine,'Unmounted pending completion cannot restore rows or initiate refresh',async()=>{
  await initial();await draft('Old');await submit();await control('unmount');await reply(2,{id:10});assert.equal(await pending(),3);assert.equal(await page.locator('main').count(),0);
 });
 await test(engine,'Settled write releases guard before refresh; older refresh cannot unlock the next pending write',async()=>{
  await initial();await draft('First');await submit();await reply(2,{id:10});await count(4);await draft('Second');assert.equal(await save().isEnabled(),true);await submit();assert.equal(await writes(),2);await reply(3,[{id:10,name:'First'}]);assert.equal(await page.getByRole('button',{name:'Saving…',exact:true}).isDisabled(),true);await submit();assert.equal(await writes(),2);await reply(5,{id:11});await count(7);await reply(6,[{id:11,name:'Second'}]);
 });
 await browser.close();browser=null;
}}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
if(results.length!==30||results.some(r=>r.status!=='PASS'))process.exitCode=1;
