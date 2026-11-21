// Real compiled application + Apache/PHP/MariaDB. Only export transport failures are scheduled.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium,firefox,webkit} from 'playwright';
import {waitForFixtureLoginBudget} from '../checkpoint5/login-budget.mjs';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw Error('Synthetic runner required');
const base='http://127.0.0.1:8095',out=process.env.CHECKPOINT_ARTIFACT_DIR;
if(!out)throw Error('CHECKPOINT_ARTIFACT_DIR required');
await mkdir(out,{recursive:true});
const accounts=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8')),sessions={};
for(const role of ['admin','student']){
 await waitForFixtureLoginBudget(accounts[role].email);
 const response=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(accounts[role])});
 assert.equal(response.status,200,role+' fixture login');sessions[role]=(await response.json()).data;
}
const sql=(query,params=[])=>{const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout).data;};
const before=sql('SELECT id,student_id,marks_obtained,revision FROM grades WHERE school_id=? ORDER BY id',[sessions.admin.user.school_id]);
assert.ok(before.length>0,'Real existing synthetic grades are required to test cached fallback exposure');
const gradeRow=sql("SELECT CONCAT(st.first_name,' ',st.last_name) AS student_name FROM grades g JOIN students st ON st.id=g.student_id WHERE g.school_id=? ORDER BY g.id LIMIT 1",[sessions.admin.user.school_id])[0];
const results=[];let browser;
try{for(const[engine,type]of Object.entries({chromium,firefox,webkit})){
 browser=await type.launch({headless:true,...(engine==='chromium'?{executablePath:'/usr/bin/chromium'}:{})});
 const context=await browser.newContext();let errors=[];context.on('weberror',event=>errors.push(event.error().message));await context.tracing.start({screenshots:true,snapshots:true});
 await context.addInitScript(({session,base})=>{if(location.origin!==base)return;localStorage.setItem('auth_token',session.token);localStorage.setItem('academixy_user',JSON.stringify(session.user));localStorage.setItem('academixy_school_id',String(session.user.school_id));},{session:sessions.admin,base});
 const page=await context.newPage();let downloads=[],popups=0,mode='normal',denials=[];
 page.on('download',d=>downloads.push(d));page.on('popup',p=>{popups++;void p.close();});
 await page.route('**/api/export/grades/*',async route=>{
  if(mode==='abort'){await route.abort('failed');return;}
  if(mode==='student'){
   // Actual server refusal with a valid lower-privilege token; no fabricated authorization response.
   const response=await route.fetch({headers:{...route.request().headers(),authorization:'Bearer '+sessions.student.token}});
   denials.push({path:new URL(route.request().url()).pathname,status:response.status(),body:await response.json()});
   assert.equal(response.status(),403);await route.fulfill({response});return;
  }
  await route.continue();
 });
 const start=async format=>{await page.getByRole('button',{name:'Export',exact:true}).click();await page.getByRole('menuitem',{name:'Export as '+format,exact:true}).click();};
 async function test(name,fn){
  downloads=[];popups=0;denials=[];mode='normal';
  try{
   const loaded=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/grades'&&r.request().method()==='GET');
   await page.goto(base+'/dashboard/grades',{waitUntil:'domcontentloaded'});const response=await loaded;assert.equal(response.status(),200);assert.ok((await response.json()).data.length>0);
   await page.locator('tbody tr').first().waitFor();await fn();assert.deepEqual(errors,[]);
   results.push({engine,name,status:'PASS',downloads:downloads.length,popups,denials:denials.map(d=>({path:d.path,status:d.status,message:d.body.message}))});
  }catch(e){results.push({engine,name,status:'FAIL',message:e.stack,denials});await page.screenshot({path:`${out}/${engine}-${results.length}-failed.png`,fullPage:true});}
  await writeFile(out+'/exports-real-browser-results.json',JSON.stringify({scope:'Compiled Vite and real Apache/PHP/MariaDB; synthetic grade SQL baseline and readback; denied export forwards actual student-token 403; network scheduling does not replace persistence',source:'current mounted source; parent captures full source manifest',results},null,2));
  console.log(results.at(-1).status+' '+engine+' '+name);
 }
 for(const format of ['CSV','PDF'])await test('Authorized '+format+' downloads actual server bytes',async()=>{
  const responsePromise=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/export/grades/'+format.toLowerCase());
  const downloadPromise=page.waitForEvent('download');await start(format);const response=await responsePromise;assert.equal(response.status(),200);
  const download=await downloadPromise;const path=`${out}/${engine}-authorized.${format.toLowerCase()}`;await download.saveAs(path);const bytes=await readFile(path);
  if(format==='PDF')assert.equal(bytes.subarray(0,5).toString(),'%PDF-');else{assert.equal(bytes.toString().replace(/^\uFEFF/,'').split(/\r?\n/)[0],'"Student Name","Subject Name","Exam Name","Marks Obtained","Grade Letter",Percentage,Term');assert.ok(bytes.toString().includes(gradeRow.student_name),'CSV contains real persisted synthetic learner');}
  assert.ok(bytes.length>0);assert.equal(downloads.length,1);assert.equal(popups,0);
  await writeFile(path+'.manifest.json',JSON.stringify({format,bytes:bytes.length,sha256:createHash('sha256').update(bytes).digest('hex'),http_status:response.status(),content_type:response.headers()['content-type']},null,2));
 });
 for(const format of ['CSV','PDF'])await test('Actual student-token 403 '+format+' cannot export cached rows',async()=>{mode='student';await start(format);await page.getByText('Export refused (403). Please refresh and try again.',{exact:true}).waitFor();assert.equal(denials.length,1);assert.equal(downloads.length,0);assert.equal(popups,0);assert.equal(await page.getByText(/exported successfully/).count(),0);});
 for(const format of ['CSV','PDF'])await test('Aborted '+format+' cannot export cached rows',async()=>{mode='abort';await start(format);await page.locator('[data-sonner-toast][data-type="error"]').waitFor();assert.equal(downloads.length,0);assert.equal(popups,0);assert.equal(await page.getByText(/exported successfully/).count(),0);});
 await context.tracing.stop({path:`${out}/${engine}-exports-real-trace.zip`});await context.close();await browser.close();browser=null;
}}finally{if(browser)await browser.close();}
const after=sql('SELECT id,student_id,marks_obtained,revision FROM grades WHERE school_id=? ORDER BY id',[sessions.admin.user.school_id]);
assert.deepEqual(after,before,'Read-only browser export tests preserve real grade heads/revisions');
await writeFile(out+'/exports-real-sql-readback.json',JSON.stringify({before,after,unchanged:true},null,2));
assert.equal(results.filter(r=>r.status!=='PASS').length,0,JSON.stringify(results.filter(r=>r.status!=='PASS')));
