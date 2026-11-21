import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {chromium} from 'playwright';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw Error('Isolated runner required');
const out=process.env.CHECKPOINT_ARTIFACT_DIR,dir=resolve(out,'lifecycle-app');await mkdir(out,{recursive:true});
const build=spawnSync(process.execPath,['node_modules/vite/bin/vite.js','build','--config','tests/lifecycle/vite.config.ts'],{encoding:'utf8'});
await writeFile(out+'/lifecycle-build.log',build.stdout+build.stderr,{flag:'wx'});assert.equal(build.status,0);
const server=createServer(async(req,res)=>{try{const p=resolve(dir,'.'+(new URL(req.url,'http://localhost').pathname==='/'?'/index.html':new URL(req.url,'http://localhost').pathname));if(!p.startsWith(dir+'/'))throw Error('Path');res.setHeader('Content-Type',extname(p)==='.js'?'text/javascript':extname(p)==='.css'?'text/css':'text/html');res.end(await readFile(p));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(8096,'127.0.0.1',r));const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true});const results=[];
let page,context,errors,consoleErrors,allowed;
const control=(method,...args)=>page.evaluate(({method,args})=>window.lifecycle[method](...args),{method,args});
const count=()=>page.evaluate(()=>window.lifecycle.pending.length);
const waitCount=n=>page.waitForFunction(n=>window.lifecycle.pending.length===n,n);
const reply=(i,data,status=200)=>control('reply',i,data,status);
const scope=(id,school)=>control('scope',id,school);
async function test(name,mode,fn){errors=[];consoleErrors=[];allowed=[];context=await browser.newContext();page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});await page.route('**/*',r=>new URL(r.request().url()).origin==='http://127.0.0.1:8096'?r.continue():r.abort());try{await page.goto('http://127.0.0.1:8096/#'+mode);await page.waitForFunction(()=>!!window.lifecycle);await fn();assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors.filter(e=>!allowed.some(a=>e.includes(a))),[]);results.push({name,status:'PASS',expected_injected_errors:allowed});}catch(e){results.push({name,status:'FAIL',message:e.message,errors,consoleErrors});await page.screenshot({path:out+'/lifecycle-failed-'+results.length+'.png'});}finally{await context.close();}console.log(results.at(-1).status+' '+name+(results.at(-1).message?' '+results.at(-1).message:''));}
try{
await test('Request leases reject replaced reads, old schools and work after unmount','lease',async()=>{
 await page.getByTestId('probe').waitFor();await control('start','old');await scope(2,2);await page.waitForFunction(()=>document.querySelector('output').textContent.startsWith('2:2'));
 await control('finish','old');assert.ok(!(await page.getByTestId('probe').textContent()).includes('old'));
 await control('start','first');await control('start','second');await control('oldStart','obsolete-callback');await control('finish','obsolete-callback');await control('finish','first');await control('finish','second');await page.waitForFunction(()=>document.querySelector('output').textContent.includes('second'));
 await control('start','unmounted');await control('unmount');await page.waitForFunction(()=>!document.querySelector('output'));await control('finish','unmounted');assert.deepEqual(await page.evaluate(()=>window.lifecycle.commits),['second']);
});
await test('GPS owns one watch, captures current callback and fences callbacks queued after clear','gps',async()=>{
 await page.waitForFunction(()=>window.lifecycle.watches.size===1);await control('position',1,11);await page.waitForFunction(()=>document.querySelector('output').textContent.includes('11'));
 await scope(1,2);await page.waitForFunction(()=>window.lifecycle.watches.size===2);await control('position',1,99);assert.ok(!(await page.getByTestId('gps').textContent()).includes('99'));
 await control('position',2,22);await page.waitForFunction(()=>document.querySelector('output').textContent.includes('1:2:22'));await control('unmount');await page.waitForFunction(()=>window.lifecycle.cleared.length===2);assert.deepEqual(await page.evaluate(()=>window.lifecycle.cleared),[1,2]);
});
await test('Profile school/identity changes discard late data, failed reads stay errors and retry succeeds','profile',async()=>{
 await waitCount(1);await scope(2,2);await waitCount(2);await reply(0,{success:true,data:{first_name:'OldSchool',last_name:'Unit',email:'old@hook.test'}});
 await reply(1,{success:true,data:{first_name:'CurrentSchool',last_name:'Unit',email:'new@hook.test'}});await page.getByText('CurrentSchool',{exact:true}).waitFor();assert.ok(!(await page.locator('body').textContent()).includes('OldSchool'));
 await scope(3,3);await waitCount(3);allowed.push('Intentional unit read failure');await reply(2,{success:false,message:'Intentional unit read failure'},503);await page.getByRole('alert').waitFor();assert.ok((await page.getByRole('alert').textContent()).includes('Intentional unit read failure'));await page.getByRole('button',{name:'Retry profile'}).click();await waitCount(4);await reply(3,{success:true,data:{first_name:'Retried',last_name:'Unit',email:'retry@hook.test'}});await page.getByText('Retried',{exact:true}).waitFor();assert.equal(await count(),4);
});
await test('Incident filter changes replace in-flight reads instead of committing stale lists','incident',async()=>{
 await waitCount(1);await page.getByRole('button',{name:'Resolved',exact:true}).click();await waitCount(2);await reply(0,{data:[{id:1,title:'Obsolete incident',status:'pending'}]});await reply(1,{data:[{id:2,title:'Current incident',status:'resolved'}]});await page.getByText('Current incident',{exact:true}).waitFor();assert.equal(await page.getByText('Obsolete incident',{exact:true}).count(),0);assert.equal(await count(),2);
});
await test('Parent polling has no overlap, aborts on identity change and rejects delayed mutation success','parent',async()=>{
 await page.clock.install();await waitCount(1);await reply(0,{data:[{student_id:1,student_name:'Unit child'}]});await page.waitForFunction(()=>!document.body.textContent.includes('Loading your'));
 const dialogs=[];page.on('dialog',async dialog=>{dialogs.push(dialog.message());await dialog.dismiss();});
 await page.getByRole('button',{name:'Do Not Pick Up Today',exact:true}).click();await page.locator('textarea').fill('Synthetic delayed response only');await page.getByRole('button',{name:'Submit Request',exact:true}).click();await waitCount(2);
 await page.clock.fastForward(30000);await waitCount(3);await page.clock.fastForward(90000);assert.equal(await count(),3);await scope(0,1);await page.waitForFunction(()=>window.lifecycle.pending[1].signal.aborted&&window.lifecycle.pending[2].signal.aborted);await reply(1,{success:true});await reply(2,{data:[{id:1,message:'stale notification'}]});await page.clock.fastForward(90000);assert.equal(await count(),3);assert.deepEqual(dialogs,[]);await control('unmount');
});
await test('Driver roster uses the fetched trip, old school data is fenced and GPS is cleared','driver',async()=>{
 await waitCount(1);await scope(2,2);await waitCount(2);await reply(0,{data:[{id:10,route_name:'Old route'}]});await reply(1,{data:[{id:20,route_name:'Current route',status:'scheduled',start_time:'08:00:00',end_time:'09:00:00'}]});await waitCount(3);await reply(2,{data:{total_trips:0,on_time_trips:0,late_trips:0,on_time_percentage:0,overall_rating:0,complaints_count:0,compliments_count:0}});await waitCount(4);assert.ok(await page.evaluate(()=>window.lifecycle.pending[3].url.includes('schedule_id=20')));await reply(3,{data:[]});await page.getByRole('heading',{name:'Current route',exact:true}).waitFor();assert.equal(await page.getByText('Old route',{exact:true}).count(),0);await page.getByRole('button',{name:'Start Trip',exact:true}).click();await waitCount(5);await control('unmount');await page.waitForFunction(()=>window.lifecycle.cleared.length===window.lifecycle.watches.size);await reply(4,{message:'Obsolete action failure'},503);
});
await test('Logout prevents an outstanding bootstrap from restoring a session','auth',async()=>{
 await waitCount(1);await page.getByRole('button',{name:'Logout probe'}).click();await waitCount(2);await reply(0,{success:true,data:{id:1,school_id:1,first_name:'Revived',last_name:'Unit',email:'unit@hook.test',role:'admin'}});await reply(1,{success:true});await page.waitForFunction(()=>document.querySelector('[data-testid=auth]').textContent.startsWith('anonymous'));assert.equal(await page.evaluate(()=>localStorage.getItem('auth_token')),null);
});
await test('Logout during login cannot restore a late token','auth',async()=>{
 await waitCount(1);await reply(0,{success:true,data:{id:1,school_id:1,first_name:'Initial',last_name:'Unit',email:'unit@hook.test',role:'admin'}});await waitCount(2);await reply(1,{success:true,data:[]});await page.getByRole('button',{name:'Login probe'}).click();
 // Authentication loading suspends school metadata; wait for the actual login,
 // not the obsolete extra schools request the old transition used to launch.
 await page.waitForFunction(()=>window.lifecycle.pending.some(r=>r.url.endsWith('/auth/login')&&r.method==='POST'));
 await page.waitForFunction(()=>window.lifecycle.pending.find(r=>r.url.endsWith('/auth/schools'))?.signal?.aborted);
 assert.equal(await count(),3,'Bootstrap, initial schools and login only while authentication is loading');
 const paths=await page.evaluate(()=>window.lifecycle.pending.map(r=>r.url));assert.equal(paths.filter(p=>p.endsWith('/auth/schools')).length,1,'No replacement school metadata read during login');
 const login=paths.findIndex(p=>p.endsWith('/auth/login'));assert.ok(login>=0);await page.getByRole('button',{name:'Logout probe'}).click();
 await page.waitForFunction(i=>window.lifecycle.pending[i].signal.aborted,login);
 await reply(login,{success:true,data:{token:'late-unit-only',refresh_token:'late-unit-refresh',user:{id:2,school_id:2,role:'admin',email:'unit@hook.test',first_name:'Late',last_name:'Unit'}}});await page.waitForFunction(()=>document.querySelector('[data-testid=auth]').textContent.startsWith('anonymous'));assert.equal(await page.evaluate(()=>localStorage.getItem('auth_token')),null);
});
await test('Health panel performs one real read contract per scope and never labels its catalogue verified','status',async()=>{
 await waitCount(1);await reply(0,{success:true,data:{checks:{database:{status:'pass'}}}});await page.getByText('Not tested',{exact:true}).first().waitFor();assert.equal(await count(),1);assert.ok(!(await page.locator('body').textContent()).includes('All Systems Operational'));
});
}finally{await browser.close();await new Promise(r=>server.close(r));await writeFile(out+'/lifecycle-results.json',JSON.stringify({scope:'Component/hook lifecycle unit evidence using controlled delayed read responses and synthetic GPS; no persistence or provider acceptance',results},null,2),{flag:'wx'});}
if(results.some(r=>r.status!=='PASS'))process.exitCode=1;
