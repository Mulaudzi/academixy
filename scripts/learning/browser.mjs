import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const base=process.env.ACADEMIXY_TEST_BASE||'http://127.0.0.1:8092';
const accountPath=process.env.ACADEMIXY_TEST_ACCOUNTS;
if(!accountPath)throw new Error('ACADEMIXY_TEST_ACCOUNTS is required');
const accounts=JSON.parse(await readFile(accountPath,'utf8'));
const artifactDir=root+'test-results/learning-system';await mkdir(artifactDir,{recursive:true});
const results=[];const diagnostics=[];
const browser=await chromium.launch({channel:'msedge',headless:true});

async function login(role){
 const account=accounts.find(item=>item.role===role);assert.ok(account,`missing ${role} fixture`);
 const context=await browser.newContext({viewport:{width:1440,height:1000}});
 await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
 const page=await context.newPage();page.setDefaultTimeout(12000);
 page.on('pageerror',error=>diagnostics.push({role,type:'pageerror',message:error.message}));
 page.on('response',response=>{if(response.url().includes('/api/')&&response.status()>=500)diagnostics.push({role,type:'api',path:new URL(response.url()).pathname,status:response.status()});});
 await page.goto(base+'/login');await page.locator('input[type=email]').fill(account.email);await page.locator('input[type=password]').fill(account.password);await Promise.all([page.waitForURL(/\/dashboard(?:$|\/)/),page.locator('button[type=submit]').click()]);
 return{context,page};
}
async function test(name,operation){
 try{await operation();results.push({name,status:'PASS'});console.log(`PASS ${name}`);}catch(error){results.push({name,status:'FAIL',message:error.message});console.error(`FAIL ${name}: ${error.message}`);}
}

let guideSession;let leaderSession;
await test('first login offers the role-aware guided tour',async()=>{
 guideSession=await login('teacher');const{page}=guideSession;
 const welcome=page.getByRole('dialog').filter({hasText:'Welcome—would you like a quick tour?'});await welcome.waitFor();
 assert.match(await welcome.textContent(),/progress is saved to your account/i);
 const save=page.waitForResponse(response=>response.url().endsWith('/api/tutorials/progress')&&response.request().method()==='PUT'&&response.status()===200);
 await welcome.getByRole('button',{name:'Start tutorial'}).click();await save;
 await page.getByRole('dialog',{name:'Active tutorial'}).getByText('Step 1 of 4').waitFor();
 await page.screenshot({path:artifactDir+'/first-login-tour.png',fullPage:true});
});
await test('tutorial movement persists and resumes in a new browser context',async()=>{
 const{page,context}=guideSession;const active=page.getByRole('dialog',{name:'Active tutorial'});
 const save=page.waitForResponse(response=>response.url().endsWith('/api/tutorials/progress')&&response.request().method()==='PUT'&&response.status()===200);
 await active.getByRole('button',{name:/^Next/}).click();await save;await active.getByText('Step 2 of 4').waitFor();await context.close();
 guideSession=await login('teacher');await guideSession.page.getByRole('dialog',{name:'Active tutorial'}).getByText('Step 2 of 4').waitFor();
});
await test('page help is globally visible and opens contextual guidance',async()=>{
 const{page}=guideSession;await page.getByRole('dialog',{name:'Active tutorial'}).getByRole('button',{name:'Pause tutorial'}).click();
 await page.getByRole('button',{name:'Help for this page'}).click();const help=page.getByRole('dialog').filter({hasText:'Dashboard help'});await help.waitFor();await help.getByRole('button',{name:'Learning Center'}).click();await page.waitForURL(/\/communications\/onboarding$/);await page.getByRole('heading',{name:'Learning Center'}).waitFor();
});
await test('school-tailored workflow guides and visual tutorial controls work',async()=>{
 leaderSession=await login('admin');const{page}=leaderSession;const active=page.getByRole('dialog',{name:'Active tutorial'});if(await active.count())await active.getByRole('button',{name:'Pause tutorial'}).click();await page.goto(base+'/communications/onboarding');await page.getByText(/Adapted for primary and high-school phases/).first().waitFor();
 for(const title of ['Admissions and Enrollment','Attendance Workflow','Grades and Results','Import People from Excel or CSV','School Branding','Users and Access'])await page.getByRole('heading',{name:title}).waitFor();
 const intro=page.getByRole('heading',{name:'Getting Started with Academixy',exact:true});await intro.locator('..').getByText('Preview steps',{exact:true}).click();
 const player=page.getByRole('region',{name:'Getting Started with Academixy video tutorial',exact:true});await player.getByRole('button',{name:'Play',exact:true}).click();await player.getByText('Use the sidebar to open authorized work').waitFor({timeout:6000});await player.getByRole('button',{name:'Pause',exact:true}).click();await player.getByRole('button',{name:'Restart',exact:true}).click();await player.getByText('Meet your role-aware dashboard').waitFor();
 await page.screenshot({path:artifactDir+'/learning-center.png',fullPage:true});
});
await test('Help Center shortcut cards change context and open tutorials',async()=>{
 const{page}=leaderSession;await page.goto(base+'/help-center');await page.getByRole('button',{name:/User Guides/}).click();await page.getByRole('heading',{name:'User Guides'}).waitFor();await page.getByRole('button',{name:/FAQs/}).click();await page.getByRole('heading',{name:'Frequently Asked Questions'}).waitFor();await page.getByRole('button',{name:/Video Tutorials/}).click();await page.waitForURL(/\/communications\/onboarding$/);
});
await test('field hints are keyboard accessible beside form labels',async()=>{
 const{page}=leaderSession;await page.goto(base+'/dashboard/settings');const hint=page.locator('[aria-label^="Help:"]').first();await hint.waitFor();await hint.focus();await page.getByRole('tooltip').waitFor();
});
await test('student guidance is simplified and excludes admin workflows',async()=>{
 const{context,page}=await login('student');await page.goto(base+'/communications/onboarding');await page.getByRole('heading',{name:'My Simple Student Guide'}).waitFor();assert.equal(await page.getByRole('heading',{name:'Admissions and Enrollment'}).count(),0);await page.screenshot({path:artifactDir+'/student-learning-center.png',fullPage:true});await context.close();
});

if(guideSession)await guideSession.context.close();if(leaderSession)await leaderSession.context.close();await browser.close();
const receipt={at:new Date().toISOString(),synthetic:true,base,results,diagnostics};await writeFile(root+'storage/local/learning-browser-regression.json',JSON.stringify(receipt,null,2));
if(results.some(item=>item.status==='FAIL'))process.exitCode=1;
