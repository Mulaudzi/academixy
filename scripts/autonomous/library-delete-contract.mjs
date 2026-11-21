// Verify the existing canonical delete contract; do not infer or implement a defect.
// Only this invocation's newly tagged synthetic catalogue rows are DELETE targets.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash,randomUUID} from 'node:crypto';
import {waitForFixtureLoginBudget} from '../checkpoint5/login-budget.mjs';
if(process.env.APP_ENV!=='local'||process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw Error('Isolated synthetic local runner required');
const run=process.env.CHECKPOINT_RUN;
assert.match(run??'',/^\d{8}T\d{6}Z$/,'Exact checkpoint run marker required');
const out=process.env.CHECKPOINT_ARTIFACT_DIR;assert.ok(out,'Unique external artifact directory required');await mkdir(out,{recursive:true});
const base='http://127.0.0.1:8095/api';
const tag='AUTO-LIB-DELETE-'+run+'-'+randomUUID();
const results=[],sessions={},owned=new Map();
const scope='Existing canonical library delete/foreign-key contract; actual isolated Apache/PHP/MariaDB. Only newly tagged books/one future-due loan created, only one newly unreferenced book deleted. No old-book deletion, DDL, returns, fines, reconciliation or publication policy.';
const sql=(query,params=[])=>{
 const p=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});
 assert.equal(p.status,0,'Read-only synthetic marker/SQL admission failed: '+p.stderr);const d=JSON.parse(p.stdout);assert.equal(d.success,true);return d.data;
};
const marker=sql('SELECT run_id FROM checkpoint_environment LIMIT 1');assert.equal(marker[0]?.run_id,run,'Wrong synthetic database marker');
const sourceSha=createHash('sha256').update(await readFile('api/controllers/LibraryController.php')).digest('hex');
const baselineBooks=sql('SELECT * FROM library_books ORDER BY id'),baselineLoans=sql('SELECT * FROM library_issues ORDER BY id');
const oldBookIds=new Set(baselineBooks.map(x=>Number(x.id))),oldLoanIds=new Set(baselineLoans.map(x=>Number(x.id)));
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const protectedBefore={books:{rows:baselineBooks.length,sha256:digest(baselineBooks)},loans:{rows:baselineLoans.length,sha256:digest(baselineLoans)}};
function protectedNow(){
 const books=sql('SELECT * FROM library_books ORDER BY id').filter(x=>oldBookIds.has(Number(x.id)));
 const loans=sql('SELECT * FROM library_issues ORDER BY id').filter(x=>oldLoanIds.has(Number(x.id)));
 return {books:{rows:books.length,sha256:digest(books)},loans:{rows:loans.length,sha256:digest(loans)}};
}
async function api(role,method,path,body){
 const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(role?{Authorization:'Bearer '+sessions[role].token}:{})},body:body===undefined?undefined:JSON.stringify(body)});
 let data;try{data=await r.json();}catch{throw Error('Non-JSON '+method+' '+path+' status'+r.status);}return {status:r.status,body:data};
}
async function test(name,fn){
 try{const evidence=await fn();results.push({name,status:'PASS',evidence});}catch(e){results.push({name,status:'FAIL',message:e.message});}
 console.log(results.at(-1).status+' '+name);
 await writeFile(out+'/library-delete-contract-results.json',JSON.stringify({tag,scope,source_sha256:sourceSha,results},null,2));
}
function snapshot(id){return {book:sql('SELECT * FROM library_books WHERE id=? ORDER BY id',[id]),loans:sql('SELECT * FROM library_issues WHERE book_id=? ORDER BY id',[id])};}
function assertOwned(id){
 const expected=owned.get(Number(id));assert.ok(expected,'DELETE targets must be created by this invocation');assert.equal(oldBookIds.has(Number(id)),false,'Existing books may never be targeted');
 const rows=sql('SELECT id,school_id,title FROM library_books WHERE id=?',[id]);assert.equal(rows.length,1);assert.equal(rows[0].title,expected.title);assert.ok(rows[0].title.startsWith(tag+'-'));assert.equal(Number(rows[0].school_id),expected.school);
}
async function deleteOwned(role,id){assertOwned(id);return api(role,'DELETE','/library/books/'+id);}

try{
 const actors=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8'));
 const security=JSON.parse(await readFile('/runtime/security-fixtures.json','utf8'));
 const credentials={admin:actors.admin,student:actors.student,foreignAdmin:security.otherAdmin};
 for(const [role,a] of Object.entries(credentials)){
  assert.ok(a?.email&&a?.password,'Missing fixture '+role);await waitForFixtureLoginBudget(a.email);
  const r=await fetch(base+'/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:a.email,password:a.password})});assert.equal(r.status,200,'Fixture login '+role);const d=await r.json();assert.equal(d.success,true);sessions[role]=d.data;
 }
 const school=Number(sessions.admin.user.school_id);assert.notEqual(Number(sessions.foreignAdmin.user.school_id),school,'Foreign fixture must be a different school');assert.equal(Number(sessions.student.user.school_id),school);
 const borrower=sql('SELECT id FROM students WHERE school_id=? ORDER BY id LIMIT 1',[school])[0];assert.ok(borrower,'Existing synthetic same-school borrower required');
 const clock=sql('SELECT CURDATE() AS today,DATE_ADD(CURDATE(),INTERVAL 30 DAY) AS due')[0];assert.ok(clock.due>clock.today,'Future due date required; no overdue/fine flow');
 let fkSafe=false;
 await test('Canonical loan-to-book foreign key rejects deletion instead of cascading',()=>{
  const rows=sql("SELECT k.CONSTRAINT_NAME,k.COLUMN_NAME,k.REFERENCED_TABLE_NAME,k.REFERENCED_COLUMN_NAME,r.DELETE_RULE FROM information_schema.KEY_COLUMN_USAGE k JOIN information_schema.REFERENTIAL_CONSTRAINTS r ON r.CONSTRAINT_SCHEMA=k.CONSTRAINT_SCHEMA AND r.CONSTRAINT_NAME=k.CONSTRAINT_NAME AND r.TABLE_NAME=k.TABLE_NAME WHERE k.CONSTRAINT_SCHEMA=DATABASE() AND k.TABLE_NAME='library_issues' AND k.COLUMN_NAME='book_id' AND k.REFERENCED_TABLE_NAME='library_books'");
  assert.equal(rows.length,1);assert.equal(rows[0].REFERENCED_COLUMN_NAME,'id');assert.ok(['RESTRICT','NO ACTION'].includes(rows[0].DELETE_RULE));fkSafe=true;return rows[0];
 });
 // Refuse all fixture writes/deletes if the pinned schema safety premise is not present.
 assert.equal(fkSafe,true,'Unsafe/missing FK: stop fixture mutation; do not attempt cascade');
 async function create(suffix){
  const title=tag+'-'+suffix;const r=await api('admin','POST','/library/books',{title,total_copies:2,author:'Synthetic delete-contract fixture'});assert.equal(r.status,200);assert.equal(r.body.success,true);
  const rows=sql('SELECT * FROM library_books WHERE school_id=? AND title=?',[school,title]);assert.equal(rows.length,1);const b=rows[0];assert.equal(oldBookIds.has(Number(b.id)),false);owned.set(Number(b.id),{title,school});return b;
 }
 let linked,free,loan;
 await test('Only new tagged books and one future-due issued loan are created',async()=>{
  linked=await create('linked-retained');free=await create('unreferenced-delete');assertOwned(linked.id);assertOwned(free.id);
  const response=await api('admin','POST','/library/issue',{book_id:Number(linked.id),student_id:Number(borrower.id),borrower_type:'student',due_date:clock.due});assert.equal(response.status,200);assert.equal(response.body.success,true);
  const rows=sql('SELECT * FROM library_issues WHERE book_id=? ORDER BY id',[linked.id]);assert.equal(rows.length,1);loan=rows[0];assert.equal(oldLoanIds.has(Number(loan.id)),false);assert.equal(loan.status,'issued');assert.equal(loan.due_date,clock.due);assert.equal(loan.return_date,null);assert.equal(Number(loan.fine_amount),0);return {book_ids:[Number(linked.id),Number(free.id)],loan_id:Number(loan.id),due_date:clock.due};
 });
 assert.ok(linked&&free&&loan,'Fixture setup must succeed before any DELETE assertions');
 await test('Admin DELETE of the newly linked book returns409 and preserves complete book/loan bytes',async()=>{
  const before=snapshot(linked.id),r=await deleteOwned('admin',linked.id),after=snapshot(linked.id);assert.equal(r.status,409);assert.equal(r.body.success,false);assert.deepEqual(after,before);return {status:r.status,before_sha256:digest(before),after_sha256:digest(after),book_rows:after.book.length,loan_rows:after.loans.length};
 });
 await test('Anonymous DELETE of this new book is401 without mutation',async()=>{
  const before=snapshot(free.id),r=await deleteOwned(null,free.id);assert.equal(r.status,401);assert.deepEqual(snapshot(free.id),before);return {status:r.status,unchanged_sha256:digest(before)};
 });
 await test('Student DELETE of this new book is403 without mutation',async()=>{
  const before=snapshot(free.id),r=await deleteOwned('student',free.id);assert.equal(r.status,403);assert.deepEqual(snapshot(free.id),before);return {status:r.status,unchanged_sha256:digest(before)};
 });
 await test('Foreign-school administrator DELETE is404 and cannot remove this new book',async()=>{
  const before=snapshot(free.id),r=await deleteOwned('foreignAdmin',free.id);assert.equal(r.status,404);assert.deepEqual(snapshot(free.id),before);return {status:r.status,unchanged_sha256:digest(before)};
 });
 await test('Admin DELETE of the newly unreferenced book succeeds and actually removes only that row',async()=>{
  const keptBefore=snapshot(linked.id);assert.equal(snapshot(free.id).loans.length,0);const r=await deleteOwned('admin',free.id);assert.equal(r.status,200);assert.equal(r.body.success,true);assert.deepEqual(snapshot(free.id),{book:[],loans:[]});assert.deepEqual(snapshot(linked.id),keptBefore);assert.equal((await api('admin','GET','/library/books/'+free.id)).status,404);return {status:r.status,deleted_new_book_id:Number(free.id),linked_book_and_loan_retained_sha256:digest(keptBefore)};
 });
 await test('Every pre-existing book and loan remains byte-identical; no return/fine/status conversion occurs',()=>{
  assert.deepEqual(protectedNow(),protectedBefore);const kept=snapshot(linked.id);assert.equal(kept.book.length,1);assert.equal(kept.loans.length,1);assert.equal(kept.loans[0].status,'issued');assert.equal(kept.loans[0].return_date,null);assert.equal(Number(kept.loans[0].fine_amount),0);return {protected_before:protectedBefore,protected_after:protectedNow(),retained_tag:tag};
 });
 await writeFile(out+'/library-delete-contract-readback.json',JSON.stringify({tag,scope,protected_before:protectedBefore,protected_after:protectedNow(),retained_new_linked:snapshot(linked.id),deleted_new_unreferenced_id:Number(free.id),delete_targets:[...owned.keys()]},null,2));
}catch(e){await test('Fixture/schema admission and safe execution boundary',()=>{throw e;});}
if(results.some(r=>r.status!=='PASS'))process.exitCode=1;
