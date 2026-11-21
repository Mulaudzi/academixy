// Real compiled Library UI, real Apache/PHP/MariaDB. No API replacement for browser business actions.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {chromium,firefox,webkit} from 'playwright';
import {waitForFixtureLoginBudget} from '../checkpoint5/login-budget.mjs';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1'||process.env.APP_ENV!=='local')throw Error('Isolated synthetic runner required');
const base='http://127.0.0.1:8095',out=process.env.CHECKPOINT_ARTIFACT_DIR;if(!out)throw Error('CHECKPOINT_ARTIFACT_DIR required');await mkdir(out,{recursive:true});
const actors=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8')),security=JSON.parse(await readFile('/runtime/security-fixtures.json','utf8'));
await waitForFixtureLoginBudget(actors.admin.email);const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(actors.admin)});assert.equal(login.status,200);const session=(await login.json()).data;
const sql=(query,params=[])=>{const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout).data;};
const borrower=sql('SELECT id,first_name,last_name FROM students WHERE id=? AND school_id=?',[security.student,session.user.school_id])[0];assert.ok(borrower,'Security-fixture borrower required');
const results=[],tag='AUTO-UI-LIB-'+process.env.CHECKPOINT_RUN+'-'+Date.now(),source={};for(const file of ['src/pages/Library.tsx','src/components/core/ResourcePage.tsx','api/controllers/LibraryController.php'])source[file]=createHash('sha256').update(await readFile(file)).digest('hex');
let browser;
try{for(const[engine,type]of Object.entries({chromium,firefox,webkit})){
 browser=await type.launch({headless:true,...(engine==='chromium'?{executablePath:'/usr/bin/chromium'}:{})});const context=await browser.newContext();const errors=[],httpErrors=[];context.on('weberror',event=>errors.push(event.error().message));await context.tracing.start({screenshots:true,snapshots:true});
 await context.addInitScript(({session,base})=>{if(location.origin!==base)return;localStorage.setItem('auth_token',session.token);localStorage.setItem('academixy_user',JSON.stringify(session.user));localStorage.setItem('academixy_school_id',String(session.user.school_id));},{session,base});
 const page=await context.newPage();page.on('response',r=>{if(new URL(r.url()).pathname.startsWith('/api/')&&r.status()>=400)httpErrors.push({path:new URL(r.url()).pathname,status:r.status()});});
 await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
 const title=tag+'-'+engine;let book,loan;
 const bookTable=()=>page.getByRole('table').filter({has:page.getByRole('columnheader',{name:'Available',exact:true})});
 const row=()=>bookTable().getByRole('row').filter({has:page.getByRole('cell',{name:title,exact:true})});
 const expectResponse=(path,method)=>page.waitForResponse(r=>new URL(r.url()).pathname===path&&r.request().method()===method);
 async function loaded(){await page.getByRole('status').filter({hasText:'Loading'}).waitFor({state:'hidden'});await bookTable().waitFor();}
 async function locate(){
  await loaded();await page.getByRole('textbox',{name:'Search records'}).fill(title);
  for(let n=0;n<100&&await row().count()===0;n++){
   const next=page.getByRole('button',{name:'Next',exact:true});assert.equal(await next.isDisabled(),false,'Created book must be reachable through real UI pagination');
   const response=expectResponse('/api/library/books','GET');await next.click();assert.equal((await response).status(),200);await loaded();
  }
  assert.equal(await row().count(),1,'Exactly one own tagged catalogue row');return row();
 }
 async function open(){const response=expectResponse('/api/library/books','GET');await page.goto(base+'/dashboard/library',{waitUntil:'domcontentloaded'});assert.equal((await response).status(),200);await loaded();}
 function stock(){assert.ok(book,'Previous UI create must persist');return sql("SELECT b.id,b.title,b.total_copies,b.available_copies,(SELECT COUNT(*) FROM library_issues i WHERE i.book_id=b.id AND i.status='issued') AS active_loans FROM library_books b WHERE b.id=?",[book.id])[0];}
 async function agrees(total,available,active){const s=stock();assert.equal(Number(s.total_copies),total);assert.equal(Number(s.available_copies),available);assert.equal(Number(s.active_loans),active);assert.equal(total-available,active);const r=await locate();await r.getByRole('cell',{name:String(total),exact:true}).first().waitFor();const cells=await r.getByRole('cell').allTextContents();assert.equal(Number(cells[2]),total);assert.equal(Number(cells[3]),available);return s;}
 async function test(name,fn){try{const evidence=await fn();assert.deepEqual(errors,[]);assert.deepEqual(httpErrors,[]);results.push({engine,name,status:'PASS',evidence});}catch(e){results.push({engine,name,status:'FAIL',message:e.stack,errors:[...errors],http_errors:[...httpErrors]});}await page.screenshot({path:`${out}/${engine}-${results.length}.png`,fullPage:true});await writeFile(out+'/library-browser-results.json',JSON.stringify({tag,scope:'Compiled Vite Library workflow through actual Apache/PHP/MariaDB; UI mutations only; SQL readback; no persistence/HTTP mocks or overdue returns',source_sha256:source,results},null,2));console.log(results.at(-1).status+' '+engine+' '+name);}
 await test('Create catalogue through UI persists available copies',async()=>{
  await open();await page.getByRole('button',{name:'Add Library',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByLabel('Title',{exact:true}).fill(title);await dialog.getByLabel('Author',{exact:true}).fill('Synthetic browser author');await dialog.getByLabel('Copies',{exact:true}).fill('3');const saved=expectResponse('/api/library/books','POST');await dialog.getByRole('button',{name:'Save',exact:true}).click();assert.equal((await saved).status(),200);await dialog.waitFor({state:'hidden'});const found=sql('SELECT id,title FROM library_books WHERE title=? AND school_id=?',[title,session.user.school_id]);assert.equal(found.length,1);book=found[0];return agrees(3,3,0);
 });
 await test('Edit copy inventory and refresh preserve real stock',async()=>{const r=await locate();await r.getByRole('button',{name:'Edit',exact:true}).click();const dialog=page.getByRole('dialog');assert.equal(await dialog.getByLabel('Copies',{exact:true}).inputValue(),'3');await dialog.getByLabel('Copies',{exact:true}).fill('4');const saved=expectResponse('/api/library/books/'+book.id,'PUT');await dialog.getByRole('button',{name:'Save',exact:true}).click();assert.equal((await saved).status(),200);await dialog.waitFor({state:'hidden'});const reloaded=expectResponse('/api/library/books','GET');await page.getByRole('button',{name:'Refresh',exact:true}).click();assert.equal((await reloaded).status(),200);return agrees(4,4,0);});
 await test('Issue selected security borrower through UI and persist actual loan',async()=>{
  const r=await locate();const borrowers=page.waitForResponse(r=>['/api/students','/api/library/borrowers'].includes(new URL(r.url()).pathname)&&r.request().method()==='GET');await r.getByRole('button',{name:'Issue',exact:true}).click();assert.equal((await borrowers).status(),200);const dialog=page.getByRole('dialog');const select=dialog.getByLabel('Student borrower',{exact:true});await select.waitFor();await page.waitForFunction(()=>{const select=document.getElementById('borrower');return select instanceof HTMLSelectElement&&!select.disabled;});
  assert.equal(await select.locator(`option[value="${borrower.id}"]`).count(),1,'Security borrower must be reachable; a first-100-only picker is an actual workflow gap, not permission to substitute another learner');
  await select.selectOption(String(borrower.id));const issued=expectResponse('/api/library/issue','POST');await dialog.getByRole('button',{name:'Confirm issue',exact:true}).click();assert.equal((await issued).status(),200);await dialog.waitFor({state:'hidden'});
  const rows=sql('SELECT id,student_id,status,due_date,fine_amount FROM library_issues WHERE book_id=? ORDER BY id',[book.id]);assert.equal(rows.length,1);loan=rows[0];assert.equal(Number(loan.student_id),Number(borrower.id));assert.equal(loan.status,'issued');assert.equal(Number(loan.fine_amount),0);assert.equal(Number(sql('SELECT due_date>=CURDATE() AS not_overdue FROM library_issues WHERE id=?',[loan.id])[0].not_overdue),1);return agrees(4,3,1);
 });
 await test('Reload shows persisted loan and editing copies preserves borrowed balance',async()=>{
  assert.ok(loan,'Prior UI issue must succeed');await open();const details=page.locator('details').filter({has:page.getByText('Loans and returns',{exact:true})});await details.locator('summary').click();const loanRow=details.getByRole('row').filter({has:page.getByRole('cell',{name:title,exact:true})});await loanRow.waitFor();assert.equal(await loanRow.count(),1);await loanRow.getByRole('cell',{name:'issued',exact:true}).waitFor();assert.ok((await loanRow.textContent()).includes(borrower.first_name));
  const r=await locate();await r.getByRole('button',{name:'Edit',exact:true}).click();const dialog=page.getByRole('dialog');await dialog.getByLabel('Copies',{exact:true}).fill('5');const saved=expectResponse('/api/library/books/'+book.id,'PUT');await dialog.getByRole('button',{name:'Save',exact:true}).click();assert.equal((await saved).status(),200);await dialog.waitFor({state:'hidden'});return agrees(5,4,1);
 });
 await test('Return non-overdue loan through UI restores stock exactly once',async()=>{
  assert.ok(loan,'Prior UI issue must succeed');const details=page.locator('details').filter({has:page.getByText('Loans and returns',{exact:true})});if(!await details.evaluate(d=>d.open))await details.locator('summary').click();const loanRow=details.getByRole('row').filter({has:page.getByRole('cell',{name:title,exact:true})});
  const returned=expectResponse('/api/library/return/'+loan.id,'POST');await loanRow.getByRole('button',{name:'Return',exact:true}).click();assert.equal((await returned).status(),200);await agrees(5,5,0);const persisted=sql('SELECT status,return_date,fine_amount FROM library_issues WHERE id=?',[loan.id])[0];assert.equal(persisted.status,'returned');assert.ok(persisted.return_date);assert.equal(Number(persisted.fine_amount),0);
  await open();await page.locator('details summary').filter({hasText:'Loans and returns'}).click();const returnedRow=page.locator('details').getByRole('row').filter({has:page.getByRole('cell',{name:title,exact:true})});await returnedRow.getByRole('cell',{name:'returned',exact:true}).waitFor();assert.equal(await returnedRow.getByRole('button',{name:'Return',exact:true}).count(),0);return stock();
 });
 await context.tracing.stop({path:`${out}/${engine}-library-trace.zip`});await context.close();await browser.close();browser=null;
}}finally{if(browser)await browser.close();}
await writeFile(out+'/library-browser-sql-readback.json',JSON.stringify({tag,books:sql('SELECT id,title,total_copies,available_copies FROM library_books WHERE title LIKE ? ORDER BY id',[tag+'%']),loans:sql('SELECT i.id,i.book_id,i.student_id,i.status,i.due_date,i.return_date,i.fine_amount FROM library_issues i JOIN library_books b ON b.id=i.book_id WHERE b.title LIKE ? ORDER BY i.id',[tag+'%'])},null,2));
assert.equal(results.filter(r=>r.status!=='PASS').length,0,JSON.stringify(results.filter(r=>r.status!=='PASS')));
