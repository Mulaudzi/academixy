// Existing library circulation contracts, verified against real isolated Apache/PHP/MariaDB.
// No return of overdue loans, fine changes, migrations or application patches are performed.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {waitForFixtureLoginBudget} from '../checkpoint5/login-budget.mjs';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1'||process.env.APP_ENV!=='local')throw Error('Isolated synthetic local runner required');
const out=process.env.CHECKPOINT_ARTIFACT_DIR;if(!out)throw Error('CHECKPOINT_ARTIFACT_DIR required');await mkdir(out,{recursive:true});
const base='http://127.0.0.1:8095',tag='AUTO-LIB-CONTRACT-'+process.env.CHECKPOINT_RUN+'-'+Date.now(),results=[];let counter=0;
const source=await readFile('api/controllers/LibraryController.php');await writeFile(out+'/library-source.php',source,{flag:'wx'});
const accounts=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8')),sessions={};
for(const role of ['admin','teacher','student','staff','parent','foreign']){
 await waitForFixtureLoginBudget(accounts[role].email);const response=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(accounts[role])});assert.equal(response.status,200,role+' fixture login');sessions[role]=(await response.json()).data;
}
function sql(query,params=[]){const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout).data;}
async function api(role,method,path,body){const response=await fetch(base+'/api'+path,{method,headers:{...(role?{Authorization:'Bearer '+sessions[role].token}:{}),'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});return{status:response.status,body:await response.json()};}
const school=Number(sessions.admin.user.school_id),foreignSchool=Number(sessions.foreign.user.school_id);assert.notEqual(school,foreignSchool);
const bookSnapshot=id=>sql('SELECT id,school_id,title,total_copies,available_copies FROM library_books WHERE school_id=? ORDER BY id',[id]);
const stats=id=>{
 const b=sql('SELECT COUNT(*) AS total_books,COALESCE(SUM(available_copies),0) AS available_copies FROM library_books WHERE school_id=?',[id])[0];
 const i=sql("SELECT COUNT(*) AS issued_copies,COALESCE(SUM(due_date<CURDATE()),0) AS overdue_count FROM library_issues WHERE school_id=? AND status='issued'",[id])[0];
 return Object.fromEntries(Object.entries({...b,...i}).map(([key,value])=>[key,Number(value)]));
};
async function test(name,fn){try{const evidence=await fn();results.push({name,status:'PASS',evidence});}catch(e){results.push({name,status:'FAIL',message:e.stack});}console.log(results.at(-1).status+' '+name);await writeFile(out+'/library-contract-results.json',JSON.stringify({tag,scope:'Real synthetic school-scoped creation/statistics contracts; source untouched; overdue loans left issued, no fine/return/payment changes',source_sha256:createHash('sha256').update(source).digest('hex'),results},null,2));}
async function create(value,role='admin',omit=false){const title=tag+'-'+counter++;const body={title,...(omit?{}:{total_copies:value})};const response=await api(role,'POST','/library/books',body);assert.equal(response.status,200,JSON.stringify(response));assert.notEqual(response.body.success,false);const rows=sql('SELECT * FROM library_books WHERE title=? AND school_id=?',[title,sessions[role].user.school_id]);assert.equal(rows.length,1);return rows[0];}
for(const value of [0,-1,1.5,true,false,null,'2.5','1e1','2tail','01',' 1','',2147483648,{},[],[1]])await test('Invalid create total '+JSON.stringify(value)+' refuses without rows or stock changes',async()=>{
 const before=bookSnapshot(school);const r=await api('admin','POST','/library/books',{title:tag+'-'+counter++,total_copies:value});
 assert.deepEqual(bookSnapshot(school),before,'A rejected copy count must not create a catalogue row');assert.equal(r.status,422,JSON.stringify(r));assert.equal(r.body.success,false);return{status:r.status,unchanged:true};
});
for(const value of [1,'1'])await test('Valid create '+JSON.stringify(value)+' stores one physical available copy',async()=>{const before=stats(school);const b=await create(value);assert.equal(Number(b.total_copies),1);assert.equal(Number(b.available_copies),1);const after=stats(school);assert.equal(after.total_books,before.total_books+1);assert.equal(after.available_copies,before.available_copies+1);return{id:b.id,total_copies:1,available_copies:1};});
await test('Missing total retains default one copy',async()=>{const b=await create(undefined,'admin',true);assert.equal(Number(b.total_copies),1);assert.equal(Number(b.available_copies),1);return{id:b.id};});
await test('Student cannot create a catalogue book',async()=>{const before=bookSnapshot(school);const r=await api('student','POST','/library/books',{title:tag+'-'+counter++,total_copies:1});assert.equal(r.status,403);assert.deepEqual(bookSnapshot(school),before);return{status:403};});
await test('Anonymous create denied without inventory mutation',async()=>{const before=bookSnapshot(school);const r=await api(null,'POST','/library/books',{title:tag+'-'+counter++,total_copies:1});assert.equal(r.status,401);assert.deepEqual(bookSnapshot(school),before);return{status:401};});
await test('Foreign school field cannot redirect book creation',async()=>{const before=bookSnapshot(school),foreignBefore=bookSnapshot(foreignSchool);const r=await api('admin','POST','/library/books',{title:tag+'-'+counter++,school_id:foreignSchool,total_copies:1});assert.equal(r.status,403);assert.deepEqual(bookSnapshot(school),before);assert.deepEqual(bookSnapshot(foreignSchool),foreignBefore);return{status:403};});

// Existing circulation rules allow explicit due dates. Use one past, one today and one future
// loan to prove the existing status='issued' AND due_date<CURDATE() definition. Never return these loans.
const borrower=sql('SELECT id FROM students WHERE school_id=? ORDER BY id LIMIT 1',[school])[0];assert.ok(borrower,'Synthetic main-school borrower required');
const today=sql("SELECT DATE_FORMAT(CURDATE(),'%Y-%m-%d') AS today")[0].today;
const baselineStats=stats(school),book=await create(4),loans=[];
for(const due of ['2000-01-01',today,'2099-01-01']){
 const r=await api('admin','POST','/library/issue',{book_id:Number(book.id),student_id:Number(borrower.id),borrower_type:'student',due_date:due});assert.equal(r.status,200,JSON.stringify(r));assert.notEqual(r.body.success,false);
 loans.push(sql('SELECT id,school_id,book_id,due_date,status,fine_amount FROM library_issues WHERE book_id=? ORDER BY id DESC LIMIT 1',[book.id])[0]);
}
const foreignBook=await create(2,'foreign');
await test('Synthetic loan fixtures reflect past/today/future existing circulation states',async()=>{const s=stats(school);assert.equal(s.issued_copies,baselineStats.issued_copies+3);assert.equal(s.overdue_count,baselineStats.overdue_count+1);assert.ok(loans.every(l=>l.status==='issued'&&Number(l.fine_amount)===0));const stock=sql('SELECT total_copies,available_copies FROM library_books WHERE id=?',[book.id])[0];assert.equal(Number(stock.total_copies),4);assert.equal(Number(stock.available_copies),1);return{new_loans:3,new_overdue:1,stock};});
for(const role of ['admin','teacher','student','staff'])await test(role+' statistics match actual same-school catalogue and issued/overdue SQL',async()=>{
 const expected=stats(school),r=await api(role,'GET','/library/stats/'+school);assert.equal(r.status,200,JSON.stringify(r));assert.notEqual(r.body.success,false);
 assert.deepEqual(Object.fromEntries(Object.entries(r.body.data).map(([key,value])=>[key,Number(value)])),expected);return{status:200,expected};
});
await test('Foreign staff statistics use only their own school',async()=>{const expected=stats(foreignSchool),r=await api('foreign','GET','/library/stats/'+foreignSchool);assert.equal(r.status,200);assert.deepEqual(Object.fromEntries(Object.entries(r.body.data).map(([key,value])=>[key,Number(value)])),expected);assert.ok(sql('SELECT id FROM library_books WHERE id=? AND school_id=?',[foreignBook.id,foreignSchool]).length===1);return{status:200,expected};});
for(const [role,target]of [['admin',foreignSchool],['foreign',school]])await test(role+' cross-school statistics denied',async()=>{const r=await api(role,'GET','/library/stats/'+target);assert.equal(r.status,403);assert.equal(r.body.success,false);assert.ok(r.body.data==null);return{status:403};});
await test('Parent without existing library permission cannot read school statistics',async()=>{const r=await api('parent','GET','/library/stats/'+school);assert.equal(r.status,403);assert.equal(r.body.success,false);return{status:403};});
await test('Anonymous statistics are denied',async()=>{const r=await api(null,'GET','/library/stats/'+school);assert.equal(r.status,401);assert.equal(r.body.success,false);return{status:401};});
await writeFile(out+'/library-contract-sql-readback.json',JSON.stringify({tag,school,foreign_school:foreignSchool,main_stats:stats(school),foreign_stats:stats(foreignSchool),new_books:sql('SELECT id,school_id,title,total_copies,available_copies FROM library_books WHERE title LIKE ? ORDER BY id',[tag+'%']),new_loans:loans,overdue_returns_performed:false},null,2));
assert.equal(results.filter(r=>r.status!=='PASS').length,0,JSON.stringify(results.filter(r=>r.status!=='PASS')));
