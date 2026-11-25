import assert from 'node:assert/strict';import{chromium}from'playwright';import{readFile,writeFile}from'node:fs/promises';import{fileURLToPath}from'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url)),base=process.env.ACADEMIXY_TEST_BASE||'http://127.0.0.1:8090';const accounts=JSON.parse(await readFile(root+'storage/local/test-accounts.json','utf8'));const fixtures=JSON.parse(await readFile(root+'storage/local/core-workflows.json','utf8')).ids;
const browser=await chromium.launch({channel:'msedge',headless:true});const results=[];const tag='UI'+Date.now().toString(36);
try{const context=await browser.newContext();await context.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base)return r.abort();return r.continue();});const page=await context.newPage();await page.goto(base+'/login');const a=accounts.find(a=>a.role==='admin');await page.locator('input[type=email]').fill(a.email);await page.locator('input[type=password]').fill(a.password);await page.locator('button[type=submit]').click();await page.waitForURL(base+'/dashboard');const dismissTutorial=page.getByRole('button',{name:'Not now',exact:true});if(await dismissTutorial.isVisible({timeout:5000}).catch(()=>false))await dismissTutorial.click();
const specs=[
 ['students',{first_name:'Form Student',last_name:'Browser',email:tag+'student@example.test',password:'LocalBrowserOnly!42',class_id:String(fixtures.class),date_of_birth:'2012-03-04',gender:'female'},'first_name'],
 ['teachers',{first_name:'Form Teacher',last_name:'Browser',email:tag+'teacher@example.test',password:'LocalBrowserOnly!42',hire_date:'2020-03-04'},'first_name'],
 ['parents',{first_name:'Form Parent',last_name:'Browser',email:tag+'parent@example.test',phone:'+27820000000',password:'LocalBrowserOnly!42'},'first_name'],
 ['staff',{first_name:'Form Staff',last_name:'Browser',email:tag+'staff@example.test',password:'LocalBrowserOnly!42',position:'Assistant'},'first_name'],
 ['classes',{name:tag+' Class',grade:'8',capacity:'30',academic_year:'2026'},'name'],
 ['subjects',{name:tag+' Subject',code:tag},'name'],
 ['events',{title:tag+' Event',start_date:'2026-11-25',location:'Test hall'},'title'],
 ['alumni',{first_name:'Form Alumni',last_name:'Graduate',graduation_year:'2025'},'first_name'],
 ['assignments',{title:tag+' Assignment',subject_id:String(fixtures.subject),class_id:String(fixtures.class),teacher_id:String(fixtures.teacher),due_date:'2026-11-25'},'title'],
 ['health',{student_id:String(fixtures.student),record_type:'checkup',record_date:'2026-11-10',description:tag+' Checkup'},'description'],
 ['attendance',{student_id:String(fixtures.student),date:'2026-11-12',status:'present',remarks:tag},'remarks'],
];
for(const[route,values,editable]of specs){try{
 await page.goto(base+'/dashboard/'+route);await page.getByRole('button',{name:/^Add /}).click();const dialog=page.getByRole('dialog').filter({has:page.locator('form')});
 for(const[key,value]of Object.entries(values)){const field=dialog.locator('#core-'+key);if(await field.evaluate(e=>e.tagName==='SELECT'))await field.selectOption(value);else await field.fill(value);}
 await dialog.getByRole('button',{name:'Save',exact:true}).click();await dialog.waitFor({state:'hidden',timeout:15000});await page.reload();await page.getByRole('textbox',{name:'Search records'}).fill(values[editable]);const row=page.locator('tbody tr').filter({hasText:values[editable]}).first();await row.waitFor();await row.getByRole('button',{name:'Edit',exact:true}).click();const edited=values[editable]+' Edited';await page.locator('#core-'+editable).fill(edited);await page.getByRole('dialog').getByRole('button',{name:'Save',exact:true}).click();await page.getByRole('dialog').waitFor({state:'hidden'});await page.reload();await page.getByRole('textbox',{name:'Search records'}).fill(edited);await page.locator('tbody tr').filter({hasText:edited}).first().waitFor({timeout:10000});results.push({route,status:'PASS',flow:'create, reload, edit, reload persisted'});console.log('PASS '+route+' persisted browser create/edit');
}catch(e){results.push({route,status:'FAIL',message:e.message,alerts:await page.locator('[role=alert]').allTextContents(),invalid:await page.locator('form :invalid').evaluateAll(es=>es.map(e=>({id:e.id,value:e.value,message:e.validationMessage})))});console.log('FAIL '+route+' '+e.message+' '+JSON.stringify(results.at(-1))); }}
}finally{await browser.close();}await writeFile(root+'storage/local/core-forms.json',JSON.stringify({at:new Date().toISOString(),results},null,2));if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
