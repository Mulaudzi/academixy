import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { chromium, firefox, webkit } from 'playwright';
import { waitForFixtureLoginBudget } from '../checkpoint5/login-budget.mjs';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1'||process.env.APP_ENV!=='local')throw Error('Synthetic runner only');
const out=process.env.CHECKPOINT_ARTIFACT_DIR,base='http://127.0.0.1:8095';assert.ok(out);await mkdir(out,{recursive:true});
const actors=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8')),core=JSON.parse(await readFile('/runtime/security-fixtures.json','utf8')),results=[];
await waitForFixtureLoginBudget(actors.admin.email);const login=await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(actors.admin)});assert.equal(login.status,200);const session=(await login.json()).data;
function sql(query,params=[]){const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout).data;}
const subject=sql('SELECT id FROM subjects WHERE school_id=? ORDER BY id LIMIT 1',[session.user.school_id])[0];assert.ok(subject);
for(const [engine,type]of Object.entries({chromium,firefox,webkit})){
 const browser=await type.launch({headless:true,...(engine==='chromium'?{executablePath:'/usr/bin/chromium'}:{})}),context=await browser.newContext(),errors=[];
 context.on('weberror',e=>errors.push({message:e.error().message,url:e.page()?.url()}));await context.tracing.start({screenshots:true,snapshots:true});
 await context.addInitScript(({session,origin})=>{if(location.origin!==origin)return;localStorage.setItem('auth_token',session.token);localStorage.setItem('academixy_user',JSON.stringify(session.user));localStorage.setItem('academixy_school_id',String(session.user.school_id));},{session,origin:base});
 const page=await context.newPage();await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());
 const title='ASDEC-'+process.env.CHECKPOINT_RUN+'-'+engine+'-'+Date.now();let inputValidity;
 try{
  await page.goto(base+'/dashboard/assignments');await page.getByRole('button',{name:'Add Assignment',exact:true}).click();await page.locator('#core-total_marks').fill('50.25');inputValidity=await page.locator('#core-total_marks').evaluate(input=>({valid:input.checkValidity(),step:input.step,value:input.value}));assert.equal(inputValidity.valid,true,'Existing two-decimal API totals must be enterable in the actual form');
  await page.locator('#core-title').fill(title);await page.locator('#core-due_date').fill('2099-01-04');
  for(const [field,id]of Object.entries({subject_id:subject.id,class_id:core.class,teacher_id:core.teacher})){assert.ok(Number(id)>0);await page.locator('#core-'+field+' option[value="'+id+'"]').waitFor({state:'attached'});await page.locator('#core-'+field).selectOption(String(id));}
  await page.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});const row=page.locator('tbody tr').filter({has:page.getByRole('cell',{name:title,exact:true})});await row.waitFor();
  const saved=sql('SELECT id,total_marks FROM assignments WHERE title=? AND school_id=?',[title,session.user.school_id]);assert.equal(saved.length,1);assert.equal(Number(saved[0].total_marks),50.25);
  await row.getByRole('button',{name:'Edit',exact:true}).click();await page.locator('#core-total_marks').fill('50.75');await page.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});assert.equal(Number(sql('SELECT total_marks FROM assignments WHERE id=?',[saved[0].id])[0].total_marks),50.75);
  await page.reload();await row.getByRole('button',{name:'Edit',exact:true}).click();assert.equal(Number(await page.locator('#core-total_marks').inputValue()),50.75);assert.deepEqual(errors,[]);results.push({engine,status:'PASS',name:'Actual form creates and edits two-decimal totals with SQL persistence and reload',input_validity:inputValidity,browser_version:browser.version()});
 }catch(e){results.push({engine,status:'FAIL',name:'Actual form creates and edits two-decimal totals with SQL persistence and reload',message:e.stack,input_validity:inputValidity,errors});}
 finally{await page.screenshot({path:out+'/'+engine+'-decimal-input.png',fullPage:true});await context.tracing.stop({path:out+'/'+engine+'-decimal-input-trace.zip'});await context.close();await browser.close();await writeFile(out+'/assignment-total-input-results.json',JSON.stringify({scope:'Compiled real assignment form/native input validation; actual PHP/MariaDB create/edit/reload, no fixture or persistence mocks',results},null,2));}
 console.log(results.at(-1).status+' '+engine+' decimal assignment form');
}
assert.equal(results.length,3);if(results.some(r=>r.status!=='PASS'))process.exitCode=1;
