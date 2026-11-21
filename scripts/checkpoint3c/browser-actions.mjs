import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {chromium} from 'playwright';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw Error('Isolated runner required');
const out=process.env.CHECKPOINT_ARTIFACT_DIR,base='http://127.0.0.1:8095',results=[];
const accounts=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8'));
async function request(path,body,token){const r=await fetch(base+'/api'+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});assert.ok(r.ok);return(await r.json()).data;}
const admin=await request('/auth/login',accounts.admin),credentials={first_name:'BrowserOriginal',last_name:'CP3C',email:'cp3cbrowser'+Date.now()+'@checkpoint3.test',password:'SyntheticOnlyBrowser!42',role:'staff'};
const user=await request('/users',credentials,admin.token),session=await request('/auth/login',credentials);
function name(){const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query:'SELECT first_name FROM users WHERE id=?',params:[user.id]}),encoding:'utf8'});assert.equal(r.status,0);return JSON.parse(r.stdout).data[0].first_name;}
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true});const context=await browser.newContext();
await context.addInitScript(({session})=>{if(!sessionStorage.getItem('cp3c-initialized')){sessionStorage.setItem('cp3c-initialized','1');localStorage.setItem('auth_token',session.token);localStorage.setItem('academixy_user',JSON.stringify(session.user));localStorage.setItem('academixy_school_id',String(session.user.school_id));}},{session});
const page=await context.newPage(),errors=[],consoleErrors=[],httpErrors=[];let writes=0;
page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});page.on('response',r=>{if(r.status()>=400)httpErrors.push({url:r.url(),status:r.status()});});page.on('request',r=>{if(r.method()==='PUT'&&r.url().includes('/profile'))writes++;});
await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
async function test(title,fn){try{await fn();assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);assert.deepEqual(httpErrors,[]);results.push({name:title,status:'PASS'});}catch(e){results.push({name:title,status:'FAIL',message:e.message,errors:[...errors],consoleErrors:[...consoleErrors],httpErrors:[...httpErrors]});await page.screenshot({path:out+'/browser-action-failed-'+results.length+'.png'});}console.log(results.at(-1).status+' '+title+(results.at(-1).message?' '+results.at(-1).message:''));await writeFile(out+'/browser-actions-results.json',JSON.stringify({scope:'Actual compiled frontend, Apache HTTP and MariaDB; dedicated synthetic account. Holding a committed response tests logout fencing, not transaction rollback.',results},null,2));}
try{
await page.goto(base+'/dashboard/settings');await page.getByRole('button',{name:'Edit Information'}).waitFor();
await test('Cancel discards the local edit without a write and reloads the persisted profile',async()=>{await page.getByRole('button',{name:'Edit Information'}).click();await page.locator('#first_name').fill('Cancelled');await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('button',{name:'Edit Information'}).waitFor();assert.equal(name(),'BrowserOriginal');assert.equal(writes,0);await page.getByRole('main').getByText('BrowserOriginal',{exact:true}).waitFor();});
await test('Missing required name fails validation without sending or persisting an update',async()=>{await page.getByRole('button',{name:'Edit Information'}).click();await page.locator('#first_name').fill('');await page.getByRole('button',{name:'Save Changes'}).click();await page.getByText('First name, last name, and email are required',{exact:true}).waitFor();assert.equal(name(),'BrowserOriginal');assert.equal(writes,0);});
await test('Profile save uses the real endpoint and survives reload with MariaDB readback',async()=>{await page.locator('#first_name').fill('BrowserPersisted');await page.getByRole('button',{name:'Save Changes'}).click();await page.getByRole('button',{name:'Edit Information'}).waitFor();assert.equal(name(),'BrowserPersisted');assert.equal(writes,1);await page.reload();await page.getByRole('main').getByText('BrowserPersisted',{exact:true}).waitFor();});
await test('Logout during a committed but delayed save cannot restore a session or emit late success',async()=>{
 let release,committed;const held=new Promise(r=>release=r),ready=new Promise(r=>committed=r);
 await page.route('**/api/users/*/profile',async route=>{if(route.request().method()!=='PUT')return route.continue();const response=await route.fetch();assert.equal(response.status(),200);committed();await held;await route.fulfill({response});});
 await page.getByRole('button',{name:'Edit Information'}).click();await page.locator('#first_name').fill('CommittedBeforeLogout');await page.getByRole('button',{name:'Save Changes'}).click();await ready;assert.equal(name(),'CommittedBeforeLogout');
 await page.getByRole('button',{name:'Logout',exact:true}).first().click();await page.waitForURL('**/login');release();await page.unroute('**/api/users/*/profile',{behavior:'wait'});assert.equal(await page.evaluate(()=>localStorage.getItem('auth_token')),null);assert.equal(await page.getByText('Profile updated successfully',{exact:true}).count(),0);assert.equal(name(),'CommittedBeforeLogout');
});
}finally{await context.close();await browser.close();}
if(results.length!==4||results.some(r=>r.status!=='PASS'))process.exitCode=1;
