import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { chromium, firefox, webkit } from 'playwright';
import { waitForFixtureLoginBudget } from '../checkpoint5/login-budget.mjs';
if (process.env.ACADEMIXY_CHECKPOINT !== 'isolated-synthetic-v1' || process.env.APP_ENV !== 'local') throw Error('Synthetic local runner required');
const base = 'http://127.0.0.1:8095', out = process.env.CHECKPOINT_ARTIFACT_DIR;
assert.ok(out); await mkdir(out, { recursive: true });
const actors = JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8')), accounts = JSON.parse(await readFile('/runtime/test-accounts.json','utf8'));
const core = JSON.parse(await readFile('/runtime/security-fixtures.json','utf8')), sessions = {}, results = [], evidence = {};
for (const role of ['admin','teacher','student','parent','unlinked']) {
  const credentials = role === 'admin' ? actors.admin : role === 'unlinked' ? actors.student : accounts.find(a => a.role === role);
  await waitForFixtureLoginBudget(credentials.email);
  const response = await fetch(base + '/api/auth/login', { method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(credentials) });
  assert.equal(response.status,200,role+' login'); sessions[role]=(await response.json()).data;
}
const sql = (query,params=[]) => { const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout).data; };
core.subject=Number(sql('SELECT id FROM subjects WHERE school_id=? ORDER BY id LIMIT 1',[sessions.admin.user.school_id])[0]?.id);
for(const key of ['class','teacher','student','subject'])assert.ok(Number.isInteger(Number(core[key]))&&Number(core[key])>0,'Verified synthetic fixture '+key+' required before UI writes');
async function call(role, method, path, body) { const response=await fetch(base+'/api'+path,{method,headers:{Authorization:'Bearer '+sessions[role].token,'Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});return {status:response.status,body:await response.json()}; }
async function ok(role,method,path,body) { const r=await call(role,method,path,body);assert.equal(r.status,200,JSON.stringify(r));assert.notEqual(r.body.success,false);return r.body.data; }
const deferred=()=>{let resolve;const promise=new Promise(r=>resolve=r);return{promise,resolve};};
async function bounded(promise, name) { let timer; try{return await Promise.race([promise,new Promise((_,reject)=>timer=setTimeout(()=>reject(Error('Timed out '+name)),20000))]);}finally{clearTimeout(timer);} }
let browser;
for (const [engine,type] of Object.entries({chromium,firefox,webkit})) {
  browser=await type.launch({headless:true,...(engine==='chromium'?{executablePath:'/usr/bin/chromium'}:{})}); const contexts=[], errors=[], observations=[], plans=[], releases=[], pendingCompletions=[];
  const title='ASW-'+process.env.CHECKPOINT_RUN+'-'+engine+'-'+Date.now(); let assignmentId, submissionId, admin, student, teacher, parent;
  async function pageFor(role) {
    const context=await browser.newContext();contexts.push({role,context});
    context.on('weberror',event=>errors.push({role,message:event.error().message,url:event.page()?.url()}));
    await context.tracing.start({screenshots:true,snapshots:true});
    await context.addInitScript(({session,origin})=>{if(location.origin!==origin||sessionStorage.getItem('workflow-seeded'))return;sessionStorage.setItem('workflow-seeded','1');localStorage.setItem('auth_token',session.token);localStorage.setItem('academixy_user',JSON.stringify(session.user));localStorage.setItem('academixy_school_id',String(session.user.school_id));},{session:sessions[role],origin:base});
    const page=await context.newPage();await page.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
    await page.goto(base+'/dashboard/assignments');await page.getByRole('heading',{name:'Assignments',exact:true}).waitFor();
    return page;
  }
  const row = page=>page.locator('tbody tr').filter({has:page.getByRole('cell',{name:title,exact:true})});
  const snapshot=()=>sql('SELECT * FROM assignment_submissions WHERE assignment_id=? ORDER BY id',[assignmentId]);
  const currentTotal=()=>String(sql('SELECT total_marks FROM assignments WHERE id=?',[assignmentId])[0].total_marks);
  async function open(page) { await row(page).getByRole('button',{name:'Submissions',exact:true}).click();await page.getByRole('dialog').waitFor(); }
  async function close(page) { await page.getByRole('dialog').getByRole('button',{name:'Close',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'}); }
  async function test(name,fn) {
    try { await fn(); assert.deepEqual(errors,[]);results.push({engine,name,status:'PASS'}); }
    catch(error) { results.push({engine,name,status:'FAIL',message:error.stack,errors:[...errors]});for(const release of releases)release.resolve();await Promise.all(pendingCompletions.map(p=>bounded(p,'failed case held-request cleanup'))); }
    for(const [name,page]of Object.entries({admin,student,teacher,parent}))if(page)await page.screenshot({path:out+'/'+engine+'-'+results.length+'-'+name+'.png',fullPage:true});
    evidence[engine]={browser_version:browser.version(),observed_http:observations,errors,assignment_id:assignmentId,submission_id:submissionId};
    console.log(results.at(-1).status+' '+engine+' '+name);
    await writeFile(out+'/assignment-browser-results.json',JSON.stringify({scope:'Actual compiled assignment UI, PHP/Apache/MariaDB and independent SQL; real response scheduling only, no persistence mock or publication/retention policy changes',results,evidence},null,2));
    return results.at(-1).status==='PASS';
  }
  try {
    if(!await test('Admin creates published assignment through actual UI and SQL survives reload',async()=>{
      admin=await pageFor('admin');await admin.getByRole('button',{name:'Add Assignment',exact:true}).click();
      await admin.locator('#core-title').fill(title);await admin.locator('#core-description').fill('Synthetic real assignment workflow');await admin.locator('#core-due_date').fill('2099-01-01');await admin.locator('#core-total_marks').fill('50');
      await admin.locator('#core-subject_id option[value="'+core.subject+'"]').waitFor({state:'attached'});await admin.locator('#core-class_id option[value="'+core.class+'"]').waitFor({state:'attached'});await admin.locator('#core-teacher_id option[value="'+core.teacher+'"]').waitFor({state:'attached'});
      await admin.locator('#core-subject_id').selectOption(String(core.subject));await admin.locator('#core-class_id').selectOption(String(core.class));await admin.locator('#core-teacher_id').selectOption(String(core.teacher));
      await admin.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click();await admin.getByRole('dialog').waitFor({state:'hidden'});await row(admin).waitFor();
      const rows=sql('SELECT * FROM assignments WHERE title=? AND school_id=?',[title,sessions.admin.user.school_id]);assert.equal(rows.length,1);assignmentId=Number(rows[0].id);assert.equal(rows[0].status,'published');assert.equal(Number(rows[0].total_marks),50);assert.equal(Number(rows[0].teacher_id),core.teacher);await admin.reload();await row(admin).waitFor();
    }))continue;
    const submitted=await test('Student submits once through UI and duplicate submit event persists one answer',async()=>{
      student=await pageFor('student');await open(student);await student.locator('#assignment-answer').fill('ANSWER '+title);
      const beforeSubmitMatches=await student.getByRole('dialog').getByText('ANSWER '+title,{exact:true}).evaluateAll(nodes=>nodes.map(node=>node.tagName));
      assert.equal(await student.getByRole('dialog').locator('article').getByText('ANSWER '+title,{exact:true}).count(),0);assert.equal(snapshot().length,0);
      observations.push({phase:'before-submit',broad_text_match_tags:beforeSubmitMatches,rendered_submission_articles:0,SQL_submission_rows:0});
      let writes=0;student.on('request',request=>{if(request.method()==='POST'&&new URL(request.url()).pathname==='/api/assignments/'+assignmentId+'/submit')writes++;});
      await student.locator('#assignment-answer').evaluate(element=>{element.form.requestSubmit();element.form.requestSubmit();});
      await student.getByRole('dialog').locator('article').getByText('ANSWER '+title,{exact:true}).waitFor();const rows=snapshot();assert.equal(rows.length,1);submissionId=Number(rows[0].id);assert.equal(Number(rows[0].student_id),core.student);assert.equal(rows[0].submission_text,'ANSWER '+title);assert.equal(writes,1);await close(student);await student.reload();await open(student);await student.getByRole('dialog').locator('article').getByText('ANSWER '+title,{exact:true}).waitFor();assert.equal(await student.locator('#assignment-answer').count(),0);
    });if(!submitted&&!submissionId)continue;
    await test('Authorized learner can read current assignment instructions and due date in the modal',async()=>{
      if(!(await student.getByRole('dialog').count()))await open(student);
      await student.getByText('Synthetic real assignment workflow',{exact:true}).waitFor();await student.getByText('Due: 2099-01-01',{exact:true}).waitFor();assert.deepEqual(errors,[]);
    });
    await test('Teacher grades with fresh current denominator and exact persisted feedback',async()=>{
      teacher=await pageFor('teacher');await row(teacher).waitFor();await ok('admin','PUT','/assignments/'+assignmentId,{total_marks:40});await open(teacher);
      const marks=teacher.getByRole('dialog').locator('input[name=marks]');await marks.waitFor();assert.equal(await marks.getAttribute('max'),'40');await marks.fill('10.25');await teacher.getByRole('dialog').locator('textarea[name=feedback]').fill('FEEDBACK '+title);await teacher.getByRole('button',{name:'Save grade',exact:true}).click();await teacher.getByText('Marks: 10.25 / '+currentTotal(),{exact:true}).waitFor();const saved=snapshot()[0];assert.equal(Number(saved.marks_obtained),10.25);assert.equal(saved.feedback,'FEEDBACK '+title);assert.equal(Number(saved.graded_by),Number(sessions.teacher.user.id));
    });
    // Create a real grade for remaining independent privacy/race cases even if the
    // earlier old UI denominator assertion failed; this does not turn that case green.
    await ok('teacher','POST','/assignments/submissions/'+submissionId+'/grade',{marks_obtained:10.25,feedback:'FEEDBACK '+title});
    await test('Parent sees own child result and cannot submit or grade after browser reload',async()=>{
      parent=await pageFor('parent');await open(parent);await parent.getByText('ANSWER '+title,{exact:true}).waitFor();await parent.getByText('Marks: 10.25 / '+currentTotal(),{exact:true}).waitFor();assert.equal(await parent.getByRole('button',{name:'Save grade',exact:true}).count(),0);assert.equal(await parent.locator('#assignment-answer').count(),0);const before=snapshot();assert.equal((await call('parent','POST','/assignments/submissions/'+submissionId+'/grade',{marks_obtained:30})).status,403);assert.deepEqual(snapshot(),before);
    });
    if(teacher){await teacher.goto(base+'/dashboard/assignments');await row(teacher).waitFor();}
    else teacher=await pageFor('teacher');
    await teacher.route(base+'/api/assignments/'+assignmentId,async route=>{
      if(route.request().method()!=='GET'){await route.continue();return;}
      const plan=plans.shift()??{};const response=await route.fetch(plan.denied?{headers:{...route.request().headers(),authorization:'Bearer '+sessions.unlinked.token}}:{});const body=await response.json();observations.push({status:response.status(),feedback:body.data?.submissions?.[0]?.feedback});plan.arrived?.resolve();
      try{if(plan.release)await bounded(plan.release.promise,'held detail release');await route.fulfill({response});}catch(e){if(!route.request().failure())throw e;}finally{plan.completed?.resolve();}
    });
    await test('A denied reopen clears previous submissions and grading fields, retry recovers actual authorized data',async()=>{
      await open(teacher);await teacher.getByText('ANSWER '+title,{exact:true}).waitFor();await close(teacher);const before=snapshot();plans.push({denied:true});await open(teacher);await teacher.getByRole('alert').waitFor();assert.equal(await teacher.getByRole('dialog').locator('article').count(),0);assert.equal(await teacher.getByRole('button',{name:'Save grade',exact:true}).count(),0);assert.deepEqual(snapshot(),before);await teacher.getByRole('button',{name:'Retry',exact:true}).click();await teacher.getByText('ANSWER '+title,{exact:true}).waitFor();await close(teacher);
    });
    await test('Held older detail success cannot overwrite a newly reopened current grading response',async()=>{
      if(await teacher.getByRole('dialog').count())await close(teacher);const arrived=deferred(),release=deferred(),completed=deferred();releases.push(release);pendingCompletions.push(completed.promise);plans.push({arrived,release,completed});await open(teacher);await bounded(arrived.promise,'old detail fetched');await close(teacher);await ok('teacher','POST','/assignments/submissions/'+submissionId+'/grade',{marks_obtained:11.25,feedback:'NEW '+title});await open(teacher);await teacher.getByText('NEW '+title,{exact:true}).waitFor();release.resolve();await bounded(completed.promise,'old detail delivered');assert.equal(await teacher.getByText('FEEDBACK '+title,{exact:true}).count(),0);assert.equal(await teacher.getByRole('dialog').locator('textarea[name=feedback]').inputValue(),'NEW '+title);assert.equal(Number(snapshot()[0].marks_obtained),11.25);await close(teacher);
    });
    await test('A committed but held grade response blocks reopening until settlement, then reloads persisted data',async()=>{
      if(await teacher.getByRole('dialog').count())await close(teacher);const arrived=deferred(),release=deferred(),completed=deferred();releases.push(release);pendingCompletions.push(completed.promise);
      await teacher.route(base+'/api/assignments/submissions/'+submissionId+'/grade',async route=>{const response=await route.fetch();assert.equal(response.status(),200);arrived.resolve();try{await bounded(release.promise,'grade release');await route.fulfill({response});}catch(e){if(!route.request().failure())throw e;}finally{completed.resolve();}});
      await open(teacher);await teacher.getByRole('dialog').locator('input[name=marks]').fill('12.25');await teacher.getByRole('dialog').locator('textarea[name=feedback]').fill('COMMITTED '+title);await teacher.getByRole('button',{name:'Save grade',exact:true}).click();await bounded(arrived.promise,'grade committed');assert.equal(Number(snapshot()[0].marks_obtained),12.25);await close(teacher);assert.equal(await row(teacher).getByRole('button',{name:'Submissions',exact:true}).isDisabled(),true);release.resolve();await bounded(completed.promise,'grade response delivered');await open(teacher);await teacher.getByText('COMMITTED '+title,{exact:true}).waitFor();assert.equal(snapshot()[0].feedback,'COMMITTED '+title);await close(teacher);
    });
    await test('A grade held before dispatch cannot permit a precommit reopen or blind retry',async()=>{
      if(await teacher.getByRole('dialog').count())await close(teacher);
      await teacher.unroute(base+'/api/assignments/submissions/'+submissionId+'/grade');
      const arrived=deferred(),release=deferred(),completed=deferred();releases.push(release);pendingCompletions.push(completed.promise);const before=snapshot();let writes=0;
      await teacher.route(base+'/api/assignments/submissions/'+submissionId+'/grade',async route=>{arrived.resolve();try{await bounded(release.promise,'precommit dispatch release');const response=await route.fetch();writes++;assert.equal(response.status(),200);await route.fulfill({response});}catch(e){if(!route.request().failure())throw e;}finally{completed.resolve();}});
      await open(teacher);await teacher.getByRole('dialog').locator('input[name=marks]').fill('13.25');await teacher.getByRole('dialog').locator('textarea[name=feedback]').fill('DISPATCHED '+title);await teacher.getByRole('button',{name:'Save grade',exact:true}).click();await bounded(arrived.promise,'request intercepted before server');assert.deepEqual(snapshot(),before);await close(teacher);assert.equal(await row(teacher).getByRole('button',{name:'Submissions',exact:true}).isDisabled(),true);release.resolve();await bounded(completed.promise,'grade reached actual server');await open(teacher);await teacher.getByText('DISPATCHED '+title,{exact:true}).waitFor();assert.equal(Number(snapshot()[0].marks_obtained),13.25);assert.equal(writes,1);await close(teacher);
    });
    await test('Student modal follows refreshed closed state rather than stale published list row',async()=>{
      if(await student.getByRole('dialog').count())await close(student);
      const fresh=await ok('admin','POST','/assignments',{title:title+'-closed',subject_id:core.subject,class_id:core.class,teacher_id:core.teacher,due_date:'2099-01-02',total_marks:20,status:'published'});await student.reload();const target=student.locator('tbody tr').filter({has:student.getByRole('cell',{name:title+'-closed',exact:true})});await target.waitFor();await ok('admin','PUT','/assignments/'+fresh.id,{status:'closed'});await target.getByRole('button',{name:'Submissions',exact:true}).click();await student.getByText('No submissions recorded.',{exact:true}).waitFor();assert.equal(await student.locator('#assignment-answer').count(),0);assert.equal(sql('SELECT id FROM assignment_submissions WHERE assignment_id=?',[fresh.id]).length,0);
    });
  } finally {
    for(const release of releases)release.resolve();
    for(const{role,context}of contexts){await context.tracing.stop({path:out+'/'+engine+'-'+role+'-assignment-trace.zip'});await context.close();}
    await browser.close();
  }
}
assert.equal(results.length,30,'Ten workflow cases in each of three engines');
if(results.some(row=>row.status!=='PASS'))process.exitCode=1;
