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
const deletes=()=>page.evaluate(()=>window.resourceUnit.pending.filter(r=>r.method==='DELETE').length);
async function confirmDelete(answer=true){await page.evaluate(answer=>{window.mutationConfirms=0;window.confirm=()=>{window.mutationConfirms++;return answer;};},answer);}
async function del(){await page.locator('tbody button').filter({hasText:/^Delete$/}).first().evaluate(b=>b.click());await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));}
async function refs(index){await reply(index,[{id:9,name:'Subject'}]);}
async function filled(name){await draft(name);await page.getByLabel('Note',{exact:true}).fill('Original note');await page.getByLabel('Priority',{exact:true}).selectOption('low');await page.getByLabel('Count',{exact:true}).fill('7');}
async function locked(){for(const label of ['Name','Note','Priority','Count','Grade'])assert.equal(await page.getByLabel(label,{exact:true}).isDisabled(),true,label+' must lock');}
async function editable(){for(const label of ['Name','Note','Priority','Count','Grade'])assert.equal(await page.getByLabel(label,{exact:true}).isEnabled(),true,label+' must remain editable');}
async function forceName(value){await page.getByLabel('Name',{exact:true}).evaluate((el,value)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,value);el.dispatchEvent(new Event('input',{bubbles:true}));},value);}
try{for(const[engine,type]of Object.entries({chromium,firefox,webkit})){
 browser=await type.launch({headless:true,...(engine==='chromium'?{executablePath:'/usr/bin/chromium'}:{})});
 await test(engine,'Submitted create locks every field and rejects queued edits; failure restores captured draft',async()=>{
  await initial();await filled('Captured');await submit();await locked();const body=await page.evaluate(()=>JSON.parse(window.resourceUnit.pending[2].body));assert.equal(body.name,'Captured');assert.equal(body.note,'Original note');assert.equal(body.priority,'low');assert.equal(body.count,7);await forceName('Unsent');assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'Captured');await reply(2,{},503);await editable();assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'Captured');await page.getByLabel('Name',{exact:true}).fill('Retry');await submit();assert.equal(await writes(),2);await reply(3,{id:10});await count(5);await reply(4,[]);
 });
 await test(engine,'Submitted edit locks its controls until the PUT settles',async()=>{
  await initial();await page.getByRole('button',{name:'Edit',exact:true}).click();await count(2);await refs(1);await page.getByLabel('Name',{exact:true}).fill('Edited');await submit();await locked();assert.equal(await page.evaluate(()=>window.resourceUnit.pending[2].method),'PUT');await forceName('Lost edit');assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'Edited');await reply(2,{},503);await editable();
 });
 await test(engine,'Replacement draft controls remain editable while earlier save is pending',async()=>{
  await initial();await filled('Old');await submit();await close();await filled('New');await editable();await page.getByLabel('Priority',{exact:true}).selectOption('high');assert.equal(await save().isDisabled(),true);await reply(2,{id:10});assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'New');assert.equal(await page.getByLabel('Priority',{exact:true}).inputValue(),'high');assert.equal(await save().isEnabled(),true);
 });
 await test(engine,'Save pending across close prevents Delete and confirmation until settlement',async()=>{
  await initial();await confirmDelete();await draft('Save');await submit();await close();await del();assert.equal(await deletes(),0);assert.equal(await page.evaluate(()=>window.mutationConfirms),0);await reply(2,{id:10});await del();assert.equal(await deletes(),1);assert.equal(await page.evaluate(()=>window.mutationConfirms),1);await reply(3,{});await count(5);await reply(4,[]);
 });
 await test(engine,'Pending Delete blocks forced Save but preserves editable replacement draft',async()=>{
  await initial();await confirmDelete();await del();assert.equal(await deletes(),1);await filled('New');await editable();assert.equal(await save().isDisabled(),true);await submit();assert.equal(await writes(),0);await reply(1,{});await count(4);assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'New');await reply(3,[]);assert.equal(await save().isEnabled(),true);await submit();assert.equal(await writes(),1);await reply(4,{id:10});await count(6);await reply(5,[{id:10,name:'New'}]);
 });
 await test(engine,'Delete refusal keeps rows and draft intact and releases the mutation owner',async()=>{
  await initial();await confirmDelete();await del();await filled('Draft');await reply(1,{},503);assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'Draft');assert.equal(await save().isEnabled(),true);await close();assert.equal(await row('Initial').count(),1);await page.getByRole('alert').waitFor();
 });
 await test(engine,'Query remount cannot dispatch another Delete or Save before older Delete settles',async()=>{
  await initial();await confirmDelete();await del();await control('query','status=accepted');await count(3);await reply(2,[{id:2,name:'Filtered'}]);await del();assert.equal(await deletes(),1);await draft('New');await submit();assert.equal(await writes(),0);await reply(1,{});assert.equal(await pending(),4);assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'New');await close();assert.equal(await row('Filtered').count(),1);
 });
 await test(engine,'School remount fences old Delete failure and retains its gate until settlement',async()=>{
  await initial();await confirmDelete();await del();await control('scope',1,2);await count(3);await reply(2,[{id:2,name:'SchoolTwo'}]);await del();assert.equal(await deletes(),1);await draft('New');assert.equal(await save().isDisabled(),true);await reply(1,{},503);assert.equal(await page.getByRole('alert').count(),0);assert.equal(await save().isEnabled(),true);await close();assert.equal(await row('SchoolTwo').count(),1);
 });
 await test(engine,'Unrendered token replacement refuses Delete before confirmation or HTTP',async()=>{
  await initial();await confirmDelete();assert.equal(await control('token','replacement'),'replacement');await del();assert.equal(await deletes(),0);assert.equal(await page.evaluate(()=>window.mutationConfirms),0);
 });
 await test(engine,'Pending Delete error cannot annotate replacement-token UI',async()=>{
  await initial();await confirmDelete();await del();await control('token','replacement');await reply(1,{},503);assert.equal(await page.getByRole('alert').count(),0);assert.equal(await row('Initial').count(),0);
 });
 await test(engine,'Cancelled confirmation sends no Delete and releases the shared gate',async()=>{
  await initial();await confirmDelete(false);await del();assert.equal(await deletes(),0);assert.equal(await page.evaluate(()=>window.mutationConfirms),1);await draft('New');assert.equal(await save().isEnabled(),true);await submit();assert.equal(await writes(),1);await reply(2,{id:10});await count(4);await reply(3,[]);
 });
 await test(engine,'Failed Delete permits one deliberate retry without overlapping duplicate dispatch',async()=>{
  await initial();await confirmDelete();await del();await del();assert.equal(await deletes(),1);await reply(1,{},503);assert.equal(await row('Initial').count(),1);await del();assert.equal(await deletes(),2);await reply(2,{});await count(4);await reply(3,[]);assert.equal(await page.getByRole('alert').count(),0);
 });
 await test(engine,'Unmounted Delete completion cannot start reads or restore rows',async()=>{
  await initial();await confirmDelete();await del();await control('unmount');await page.locator('main').waitFor({state:'hidden'});await reply(1,{});assert.equal(await pending(),2);assert.equal(await page.locator('main').count(),0);
 });
 await test(engine,'Open modal prevents background Delete even without a pending write',async()=>{
  await initial();await confirmDelete();await draft('Draft');await del();assert.equal(await deletes(),0);assert.equal(await page.evaluate(()=>window.mutationConfirms),0);assert.equal(await page.getByLabel('Name',{exact:true}).inputValue(),'Draft');await close();await del();assert.equal(await deletes(),1);await reply(2,{});await count(4);await reply(3,[]);
 });
 await browser.close();browser=null;
}}finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
if(results.length!==42||results.some(r=>r.status!=='PASS'))process.exitCode=1;
