import assert from 'node:assert/strict';
import {mkdir,writeFile} from 'node:fs/promises';
import {chromium,firefox,webkit} from 'playwright';
const base=process.env.EXPORT_TEST_BASE??'http://127.0.0.1:5197';
if(!['127.0.0.1','localhost'].includes(new URL(base).hostname))throw Error('Local boundary harness only');
const out=process.env.CHECKPOINT_ARTIFACT_DIR;
if(!out)throw Error('CHECKPOINT_ARTIFACT_DIR required');
await mkdir(out,{recursive:true});
const results=[];
for(const [engine,type] of Object.entries({chromium,firefox,webkit}).filter(([name])=>!process.env.EXPORT_TEST_ENGINES||process.env.EXPORT_TEST_ENGINES.split(',').includes(name))){
 let browser;
 try{
  browser=await type.launch({headless:true,...(engine==='chromium'&&process.env.EXPORT_CHROMIUM_PATH?{executablePath:process.env.EXPORT_CHROMIUM_PATH}:{})});
  const context=await browser.newContext();await context.tracing.start({screenshots:true,snapshots:true});
  const page=await context.newPage();const pageErrors=[];page.on('pageerror',e=>pageErrors.push(e.message));
  const unit=(op,arg)=>page.evaluate(([op,arg])=>{const target=window.exportUnit;return typeof target[op]==='function'?target[op](arg):target[op];},[op,arg]);
  const start=async(format='CSV')=>{await page.getByRole('button',{name:'Export',exact:true}).click();await page.getByRole('menuitem',{name:'Export as '+format,exact:true}).click();};
  const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  async function test(name,fn){
   await page.goto(base,{waitUntil:'networkidle'});pageErrors.length=0;
   try{await fn();await settle();assert.deepEqual(pageErrors,[]);results.push({engine,name,status:'PASS'});}
   catch(e){results.push({engine,name,status:'FAIL',message:e.stack});await page.screenshot({path:`${out}/${engine}-${results.length}-failed.png`,fullPage:true});}
   await writeFile(out+'/exports-boundary-results.json',JSON.stringify({scope:'Component boundary scheduling only; controlled HTTP, not database or whole-product acceptance',results},null,2));
   console.log(results.at(-1).status+' '+engine+' '+name);
  }
  for(const status of ['401','403','404','409','500'])for(const format of ['CSV','PDF'])await test(`${status} ${format} refuses cached fallback`,async()=>{
   await unit('mode',status);await start(format);await page.getByText(`Export refused (${status}). Please refresh and try again.`,{exact:true}).waitFor();assert.deepEqual(await unit('downloads'),[]);assert.equal(await unit('popups'),0);assert.equal(await unit('requests'),1);assert.equal(await page.getByText(/exported successfully/).count(),0);
  });
  for(const mode of ['html','json'])await test('Unexpected '+mode+' 200 cannot masquerade as a file',async()=>{await unit('mode',mode);await start();await page.getByText('Unexpected export response. Please refresh and try again.',{exact:true}).waitFor();assert.deepEqual(await unit('downloads'),[]);assert.equal(await unit('popups'),0);});
  for(const mode of ['network','body-error'])await test(mode+' produces no cached export',async()=>{await unit('mode',mode);await start();await page.locator('[data-sonner-toast]').waitFor();assert.deepEqual(await unit('downloads'),[]);assert.equal(await unit('popups'),0);});
  for(const format of ['CSV','PDF'])await test('Authorized server '+format+' bytes download once',async()=>{await start(format);await page.getByText(format+' exported successfully',{exact:true}).waitFor();await page.waitForFunction(()=>window.exportUnit.downloads.length===1);const files=await unit('downloads');assert.equal(files.length,1);assert.equal(files[0].bytes,format==='PDF'?'%PDF-synthetic-authorized':'server,authorized\nrow,1');assert.ok(files[0].name.endsWith('.'+format.toLowerCase()));assert.equal(await unit('popups'),0);});
  for(const scope of ['logout','user','school','role','module','filter','filename','token','unmount'])await test('Late response after '+scope+' cannot download',async()=>{await unit('mode','held');await start();await page.waitForFunction(()=>window.exportUnit.held===1);await unit('scope',scope);await settle();assert.deepEqual(await unit('signalsAborted'),[true]);await unit('release');await settle();assert.deepEqual(await unit('downloads'),[]);assert.equal(await page.getByText(/exported successfully/).count(),0);});
  await test('Token changes without render are checked after body read',async()=>{await unit('bodyHold');await start();await page.waitForFunction(()=>window.exportUnit.held===1);await unit('tokenOnly');await unit('release');await settle();assert.deepEqual(await unit('downloads'),[]);});
  await test('Scope change while body is pending cannot download',async()=>{await unit('bodyHold');await start();await page.waitForFunction(()=>window.exportUnit.held===1);await unit('scope','school');await settle();await unit('release');await settle();assert.deepEqual(await unit('downloads'),[]);});
  await test('Failed export can retry real server successfully',async()=>{await unit('mode','403');await start();await page.getByText('Export refused (403). Please refresh and try again.',{exact:true}).waitFor();await unit('mode','csv');await start();await page.waitForFunction(()=>window.exportUnit.downloads.length===1);assert.equal(await unit('requests'),2);assert.equal((await unit('downloads'))[0].bytes,'server,authorized\nrow,1');});
  await context.tracing.stop({path:`${out}/${engine}-exports-boundary-trace.zip`});await context.close();
 }catch(e){results.push({engine,name:'engine infrastructure',status:'FAIL',message:e.stack});await writeFile(out+'/exports-boundary-results.json',JSON.stringify({results},null,2));}
 finally{if(browser)await browser.close();}
}
assert.equal(results.filter(r=>r.status!=='PASS').length,0,JSON.stringify(results.filter(r=>r.status!=='PASS')));
