// Synthetic real PHP/MariaDB library inventory proof. This script never patches application source.
import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawn,spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {waitForFixtureLoginBudget} from '../checkpoint5/login-budget.mjs';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1'||process.env.APP_ENV!=='local')throw Error('Isolated synthetic local runner required');
const out=process.env.CHECKPOINT_ARTIFACT_DIR;
if(!out)throw Error('CHECKPOINT_ARTIFACT_DIR required');
await mkdir(out,{recursive:true});
const base='http://127.0.0.1:8095',tag='AUTO-LIB-'+process.env.CHECKPOINT_RUN+'-'+Date.now(),results=[],books=[];
const source=await readFile('api/controllers/LibraryController.php');
await writeFile(out+'/library-source.php',source,{flag:'wx'});
const accounts=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8')),sessions={};
for(const role of ['admin','student','foreign']){
 await waitForFixtureLoginBudget(accounts[role].email);
 const r=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(accounts[role])});assert.equal(r.status,200,role+' login');sessions[role]=(await r.json()).data;
}
function sql(query,params=[]){const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout).data;}
const mode=sql('SELECT @@sql_mode AS sql_mode')[0].sql_mode;
assert.match(mode,/STRICT_(?:TRANS_TABLES|ALL_TABLES)/,'Late SQL failure case requires real strict MariaDB mode');
const borrower=sql('SELECT id FROM students WHERE school_id=? ORDER BY id LIMIT 1',[sessions.admin.user.school_id])[0];assert.ok(borrower,'Synthetic borrower required');
async function api(role,method,path,body){const r=await fetch(base+'/api'+path,{method,headers:{Authorization:'Bearer '+sessions[role].token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});let data;try{data=await r.json();}catch{throw Error('Non-JSON '+path+' '+r.status);}return {status:r.status,body:data};}
async function create(copies=3,role='admin'){
 const title=tag+'-'+books.length;const r=await api(role,'POST','/library/books',{title,total_copies:copies,author:'Synthetic inventory proof'});assert.equal(r.status,200,JSON.stringify(r));assert.notEqual(r.body.success,false);
 const book=sql('SELECT * FROM library_books WHERE title=? AND school_id=?',[title,sessions[role].user.school_id]);assert.equal(book.length,1);books.push(book[0]);return book[0];
}
const read=id=>sql('SELECT id,school_id,title,author,total_copies,available_copies,updated_at FROM library_books WHERE id=?',[id])[0];
const balance=id=>sql("SELECT b.total_copies,b.available_copies,(SELECT COUNT(*) FROM library_issues i WHERE i.book_id=b.id AND i.status='issued') AS active_loans FROM library_books b WHERE b.id=?",[id])[0];
function balanced(id){const b=balance(id);assert.equal(Number(b.total_copies)-Number(b.available_copies),Number(b.active_loans),JSON.stringify(b));assert.ok(Number(b.available_copies)>=0);return b;}
async function issue(book){assert.ok(book.title.startsWith(tag));const r=await api('admin','POST','/library/issue',{book_id:Number(book.id),student_id:Number(borrower.id),borrower_type:'student',due_date:'2099-01-01'});assert.equal(r.status,200,JSON.stringify(r));assert.notEqual(r.body.success,false);return sql('SELECT id FROM library_issues WHERE book_id=? ORDER BY id DESC LIMIT 1',[book.id])[0].id;}
async function test(name,fn){try{const evidence=await fn();results.push({name,status:'PASS',evidence});}catch(e){results.push({name,status:'FAIL',message:e.stack});}console.log(results.at(-1).status+' '+name);await writeFile(out+'/library-integrity-results.json',JSON.stringify({tag,scope:'Real API/PHP/Apache/MariaDB; only newly tagged synthetic books and loans; original failed runs retained; no source patch or migration execution',source_sha256:createHash('sha256').update(source).digest('hex'),results},null,2));}

await test('Server-owned available_copies cannot be forged',async()=>{const b=await create(),before=read(b.id);const r=await api('admin','PUT','/library/books/'+b.id,{available_copies:9999});assert.equal(r.status,422,JSON.stringify(r));assert.deepEqual(read(b.id),before);return balanced(b.id);});
await test('Even null available_copies refuses whole update',async()=>{const b=await create(),before=read(b.id);const r=await api('admin','PUT','/library/books/'+b.id,{available_copies:null,total_copies:5,title:tag+' forbidden'});assert.equal(r.status,422);assert.deepEqual(read(b.id),before);return balanced(b.id);});
for(const value of [0,-1,1.5,true,false,null,'2.5','1e1','2tail',2147483648,{},[]])await test('Invalid total '+JSON.stringify(value)+' is rejected without mutation',async()=>{const b=await create(),before=read(b.id);const r=await api('admin','PUT','/library/books/'+b.id,{total_copies:value});assert.equal(r.status,422,JSON.stringify(r));assert.deepEqual(read(b.id),before);return balanced(b.id);});
await test('Valid total and metadata update retains active loan balance',async()=>{const b=await create();await issue(b);const title=b.title+' revised';const r=await api('admin','PUT','/library/books/'+b.id,{total_copies:7,title});assert.equal(r.status,200);const after=read(b.id);assert.equal(after.title,title);assert.equal(Number(after.total_copies),7);assert.equal(Number(after.available_copies),6);return balanced(b.id);});
await test('Canonical integer string remains compatible',async()=>{const b=await create();const r=await api('admin','PUT','/library/books/'+b.id,{total_copies:'4'});assert.equal(r.status,200);assert.equal(Number(read(b.id).total_copies),4);return balanced(b.id);});
await test('Total cannot shrink below actual books on loan',async()=>{const b=await create();await issue(b);await issue(b);const before=read(b.id);const r=await api('admin','PUT','/library/books/'+b.id,{total_copies:1});assert.equal(r.status,409);assert.deepEqual(read(b.id),before);return balanced(b.id);});
await test('Real later metadata SQL failure rolls stock and metadata back together',async()=>{const b=await create();await issue(b);const before=read(b.id);const r=await api('admin','PUT','/library/books/'+b.id,{total_copies:8,author:'X'.repeat(300)});assert.deepEqual(read(b.id),before,'No separately committed available_copies update may survive the actual oversized-author SQL error');assert.ok([422,500].includes(r.status),JSON.stringify(r));assert.equal(r.body.success,false);assert.equal(r.body.message,r.status===500?'Unable to complete this request':'Invalid record data','The entrypoint must return its exact sanitized failure contract');assert.doesNotMatch(JSON.stringify(r.body),/SQLSTATE|PDOException|Data too long|library_books|VARCHAR/i);return balanced(b.id);});
await test('Metadata-only update preserves stock and existing loan',async()=>{const b=await create();await issue(b);const before=balance(b.id);const r=await api('admin','PUT','/library/books/'+b.id,{author:'Changed synthetic author'});assert.equal(r.status,200);assert.deepEqual(balance(b.id),before);return balanced(b.id);});
await test('Student update denial preserves inventory',async()=>{const b=await create(),before=read(b.id);const r=await api('student','PUT','/library/books/'+b.id,{total_copies:9});assert.equal(r.status,403);assert.deepEqual(read(b.id),before);return balanced(b.id);});
await test('Foreign-school book update is hidden and unchanged',async()=>{const b=await create(3,'foreign'),before=read(b.id);const r=await api('admin','PUT','/library/books/'+b.id,{total_copies:9});assert.equal(r.status,404);assert.deepEqual(read(b.id),before);return balanced(b.id);});
await test('Forged school field is refused',async()=>{const b=await create(),before=read(b.id);const r=await api('admin','PUT','/library/books/'+b.id,{school_id:sessions.foreign.user.school_id,total_copies:9});assert.equal(r.status,403);assert.deepEqual(read(b.id),before);return balanced(b.id);});

// Private CLI helper created inside this run's artifact directory. It only locks a tagged existing book
// or reads live process state. It performs no data writes, DDL, migration or injected application mock.
const helper=out+'/library-barrier.php';
await writeFile(helper,`<?php
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1')exit(78);
// Use the same existing least-privilege account as Apache so PROCESSLIST shows its own
// library requests without global PROCESS grants. Secret bytes never leave this process.
if(getenv('DB_NAME')!=='academixy_local_checkpoint'||!is_readable('/run/secrets/runtime_db_password'))exit(78);
try{$d=new PDO('mysql:host=127.0.0.1;port=3306;dbname=academixy_local_checkpoint;charset=utf8mb4','academixy_checkpoint_runtime',trim(file_get_contents('/run/secrets/runtime_db_password')),[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);}
catch(Throwable $e){fwrite(STDERR,'Synthetic runtime barrier connection refused');exit(78);}
if($d->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$d->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==getenv('CHECKPOINT_RUN'))exit(78);
$mode=$argv[1]??'';$id=$argv[2]??'';$tag=$argv[3]??'';
if(!ctype_digit($id)||!str_starts_with($tag,'AUTO-LIB-'.getenv('CHECKPOINT_RUN').'-'))exit(78);
$q=$d->prepare('SELECT title FROM library_books WHERE id=?');$q->execute([$id]);$title=$q->fetchColumn();if(!$title||!str_starts_with($title,$tag))exit(78);
if($mode==='hold'){$d->beginTransaction();$q=$d->prepare('SELECT id FROM library_books WHERE id=? FOR UPDATE');$q->execute([$id]);echo "LOCKED\\n";flush();fgets(STDIN);$d->rollBack();echo "RELEASED\\n";}
elseif($mode==='observe'){$q=$d->query("SELECT ID,STATE,INFO FROM information_schema.PROCESSLIST WHERE ID<>CONNECTION_ID() AND DB=DATABASE() AND INFO IS NOT NULL");echo json_encode($q->fetchAll(PDO::FETCH_ASSOC));}
else exit(78);
`,{flag:'wx'});
async function hold(book){
 const child=spawn('php',[helper,'hold',String(book.id),tag],{stdio:['pipe','pipe','pipe']});let text='',err='';child.stderr.on('data',x=>{err+=x;});
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{child.stdin.end('\n');reject(Error('Book lock acquisition timeout '+err));},10000);child.stdout.on('data',x=>{text+=x;if(text.includes('LOCKED')){clearTimeout(timer);resolve();}});child.once('exit',code=>{clearTimeout(timer);reject(Error('Book lock worker exited '+code+' '+err));});child.once('error',reject);});
 return {child,release:async()=>{const done=new Promise(resolve=>child.once('exit',resolve));child.stdin.end('\n');assert.equal(await done,0,'Lock worker clean release');}};
}
async function observe(book,minimum){
 for(let i=0;i<50;i++){
  const r=spawnSync('php',[helper,'observe',String(book.id),tag],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
  const rows=JSON.parse(r.stdout).filter(p=>/library_books/i.test(p.INFO)&&!/information_schema/i.test(p.INFO));
  if(rows.length>=minimum)return rows;
  await new Promise(resolve=>setTimeout(resolve,100));
 }
 throw Error('Cannot prove real SQL lock-wait scheduling: no sufficient visible library statements; do not credit this concurrency case');
}
async function race(name,firstCommand,secondCommand,finalCheck){await test(name,async()=>{
 const b=await create();const prepared=await firstCommand.prepare?.(b);const holder=await hold(b);let one,two,oneSettled=false,twoSettled=false,firstWait,secondWait,schedulingError;
 try{
  one=firstCommand.run(b,prepared).finally(()=>{oneSettled=true;});firstWait=await observe(b,1);assert.equal(oneSettled,false);
  two=secondCommand(b).finally(()=>{twoSettled=true;});secondWait=await observe(b,2);assert.equal(twoSettled,false);
 }catch(e){schedulingError=e;}finally{await holder.release();}
 const settled=await Promise.allSettled([one,two].filter(Boolean));if(schedulingError)throw schedulingError;for(const r of settled)assert.equal(r.status,'fulfilled',String(r.reason));
 const responses=settled.map(r=>r.value);for(const r of responses){assert.equal(r.status,200,JSON.stringify(r));assert.notEqual(r.body.success,false);}
 await finalCheck?.(b,prepared);return {first_wait:firstWait,second_wait:secondWait,balance:balanced(b.id)};
});}
await race('Book lock serializes issue followed by inventory update without losing loan',
 {run:b=>api('admin','POST','/library/issue',{book_id:Number(b.id),student_id:Number(borrower.id),borrower_type:'student',due_date:'2099-01-01'})},
 b=>api('admin','PUT','/library/books/'+b.id,{total_copies:5}),b=>{const s=balance(b.id);assert.equal(Number(s.total_copies),5);assert.equal(Number(s.available_copies),4);assert.equal(Number(s.active_loans),1);});
await race('Book lock serializes return followed by inventory update without losing returned copy',
 {prepare:issue,run:(_b,id)=>api('admin','POST','/library/return/'+id,{})},
 b=>api('admin','PUT','/library/books/'+b.id,{total_copies:5}),b=>{const s=balance(b.id);assert.equal(Number(s.total_copies),5);assert.equal(Number(s.available_copies),5);assert.equal(Number(s.active_loans),0);});
await race('Two waiting inventory updates preserve balance and each complete metadata transaction',
 {prepare:issue,run:b=>api('admin','PUT','/library/books/'+b.id,{total_copies:5,author:'Inventory A'})},
 b=>api('admin','PUT','/library/books/'+b.id,{total_copies:7,author:'Inventory B'}),b=>{const s=read(b.id);assert.ok((Number(s.total_copies)===5&&s.author==='Inventory A')||(Number(s.total_copies)===7&&s.author==='Inventory B'));});
await test('Sequential return remains idempotently guarded after inventory change',async()=>{const b=await create(),id=await issue(b);assert.equal((await api('admin','PUT','/library/books/'+b.id,{total_copies:5})).status,200);assert.equal((await api('admin','POST','/library/return/'+id,{})).status,200);const before=balance(b.id);assert.equal((await api('admin','POST','/library/return/'+id,{})).status,404);assert.deepEqual(balance(b.id),before);return balanced(b.id);});
await test('Existing concurrent return locking allows one200 and one404 with exactly one copy restored',async()=>{
 const b=await create(),id=await issue(b);
 const snapshot=()=>({book:sql('SELECT * FROM library_books WHERE id=?',[b.id]),loans:sql('SELECT * FROM library_issues WHERE book_id=? ORDER BY id',[b.id])});
 const before=snapshot();assert.equal(before.book.length,1);assert.equal(before.loans.length,1);assert.equal(before.loans[0].status,'issued');assert.equal(Number(before.loans[0].fine_amount),0);
 assert.equal(Number(sql('SELECT due_date>CURDATE() AS future_due FROM library_issues WHERE id=?',[id])[0].future_due),1,'Only the newly created future-due loan is a target');
 const returnHelper=out+'/library-return-barrier.php';
 await writeFile(returnHelper,`<?php
if(PHP_SAPI!=='cli'||getenv('APP_ENV')!=='local'||getenv('ACADEMIXY_CHECKPOINT')!=='isolated-synthetic-v1'||getenv('DB_NAME')!=='academixy_local_checkpoint'||!is_readable('/run/secrets/runtime_db_password'))exit(78);
try{$d=new PDO('mysql:host=127.0.0.1;port=3306;dbname=academixy_local_checkpoint;charset=utf8mb4','academixy_checkpoint_runtime',trim(file_get_contents('/run/secrets/runtime_db_password')),[PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_DEFAULT_FETCH_MODE=>PDO::FETCH_ASSOC,PDO::ATTR_EMULATE_PREPARES=>false]);}
catch(Throwable $e){fwrite(STDERR,'Synthetic runtime return barrier connection refused');exit(78);}
if($d->query('SELECT DATABASE()')->fetchColumn()!=='academixy_local_checkpoint'||$d->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()!==getenv('CHECKPOINT_RUN'))exit(78);
$mode=$argv[1]??'';$book=$argv[2]??'';$issue=$argv[3]??'';$tag=$argv[4]??'';
if(!ctype_digit($book)||!ctype_digit($issue)||!str_starts_with($tag,'AUTO-LIB-'.getenv('CHECKPOINT_RUN').'-'))exit(78);
$q=$d->prepare('SELECT b.title FROM library_books b JOIN library_issues i ON i.book_id=b.id WHERE b.id=? AND i.id=? AND i.due_date>CURDATE()');$q->execute([$book,$issue]);$title=$q->fetchColumn();if(!$title||!str_starts_with($title,$tag))exit(78);
if($mode==='hold'){$d->beginTransaction();$q=$d->prepare("SELECT id FROM library_issues WHERE id=? AND book_id=? AND status='issued' FOR UPDATE");$q->execute([$issue,$book]);if(!$q->fetchColumn()){$d->rollBack();exit(78);}echo "LOCKED\\n";flush();fgets(STDIN);$d->rollBack();echo "RELEASED\\n";}
elseif($mode==='observe'){$q=$d->query("SELECT ID,STATE,INFO FROM information_schema.PROCESSLIST WHERE ID<>CONNECTION_ID() AND DB=DATABASE() AND INFO IS NOT NULL");echo json_encode($q->fetchAll(PDO::FETCH_ASSOC));}
else exit(78);
`,{flag:'wx'});
 const holder=spawn('php',[returnHelper,'hold',String(b.id),String(id),tag],{stdio:['pipe','pipe','pipe']});let lockOutput='',lockErrors='';holder.stderr.on('data',chunk=>{lockErrors+=chunk;});
 await new Promise((resolve,reject)=>{const timer=setTimeout(()=>{holder.stdin.end('\n');reject(Error('Issue-row lock acquisition timed out '+lockErrors));},10000);holder.stdout.on('data',chunk=>{lockOutput+=chunk;if(lockOutput.includes('LOCKED')){clearTimeout(timer);resolve();}});holder.once('error',reject);holder.once('exit',code=>{clearTimeout(timer);reject(Error('Issue-row lock worker exited '+code+' '+lockErrors));});});
 async function waiting(minimum){for(let n=0;n<50;n++){
  const r=spawnSync('php',[returnHelper,'observe',String(b.id),String(id),tag],{encoding:'utf8'});assert.equal(r.status,0,r.stderr);
  const rows=JSON.parse(r.stdout).filter(row=>/library_issues/i.test(row.INFO)&&/FOR\s+UPDATE/i.test(row.INFO)&&!/information_schema/i.test(row.INFO));
  if(new Set(rows.map(row=>row.ID)).size>=minimum)return rows;
  await new Promise(resolve=>setTimeout(resolve,100));
 }throw Error('Two actual return statements were not observable behind the owned issue-row barrier; concurrency is not credited');}
 let one,two,firstWait,secondWait,schedulingError,oneSettled=false,twoSettled=false;
 try{
  one=api('admin','POST','/library/return/'+id,{}).finally(()=>{oneSettled=true;});firstWait=await waiting(1);assert.equal(oneSettled,false);
  two=api('admin','POST','/library/return/'+id,{}).finally(()=>{twoSettled=true;});secondWait=await waiting(2);assert.equal(oneSettled,false);assert.equal(twoSettled,false);
 }catch(e){schedulingError=e;}finally{
  const exited=new Promise(resolve=>holder.once('exit',resolve));holder.stdin.end('\n');assert.equal(await exited,0,'Owned issue-row lock releases cleanly');
 }
 const settled=await Promise.allSettled([one,two].filter(Boolean)),after=snapshot();
 const receipt={classification:'Existing return behavior, no application code repair',book_id:Number(b.id),issue_id:Number(id),before,after,first_wait:firstWait,second_wait:secondWait,responses:settled.map(r=>r.status==='fulfilled'?r.value:{error:r.reason?.message}),scheduling_error:schedulingError?.message,runner_sha256:createHash('sha256').update(await readFile(new URL(import.meta.url))).digest('hex')};
 await writeFile(out+'/library-concurrent-return-readback.json',JSON.stringify(receipt,null,2),{flag:'wx'});
 if(schedulingError)throw schedulingError;assert.equal(settled.length,2);for(const r of settled)assert.equal(r.status,'fulfilled',String(r.reason));
 const responses=settled.map(r=>r.value);assert.deepEqual(responses.map(r=>r.status).sort((a,b)=>a-b),[200,404]);assert.equal(responses.find(r=>r.status===200).body.success,true);assert.equal(responses.find(r=>r.status===404).body.success,false);
 assert.equal(after.book.length,1);assert.equal(after.loans.length,1);assert.equal(Number(after.book[0].available_copies),Number(before.book[0].available_copies)+1);assert.equal(Number(after.book[0].total_copies),Number(before.book[0].total_copies));assert.equal(after.loans[0].status,'returned');assert.equal(Number(after.loans[0].fine_amount),0);assert.equal(after.loans[0].return_date,sql("SELECT DATE_FORMAT(CURDATE(),'%Y-%m-%d') AS today")[0].today);
 const {available_copies:oldAvailable,updated_at:oldUpdated,...oldBook}=before.book[0],{available_copies:newAvailable,updated_at:newUpdated,...newBook}=after.book[0];assert.deepEqual(newBook,oldBook,'Only the single stock restoration and normal update timestamp may change');
 const {status:oldStatus,return_date:oldReturn,fine_amount:oldFine,...oldLoan}=before.loans[0],{status:newStatus,return_date:newReturn,fine_amount:newFine,...newLoan}=after.loans[0];assert.deepEqual(newLoan,oldLoan,'No other issue identity, due date, actor or history metadata may change');
 return{classification:'EXISTING_WORKING_IF_PASSED',http_statuses:[200,404],availability_increment:1,balance:balanced(b.id),first_wait:firstWait,second_wait:secondWait};
});

const readback=books.map(book=>({id:book.id,title:read(book.id).title,balance:balance(book.id)}));
await writeFile(out+'/library-synthetic-readback.json',JSON.stringify({tag,books:readback},null,2));
assert.equal(results.filter(r=>r.status!=='PASS').length,0,JSON.stringify(results.filter(r=>r.status!=='PASS')));
