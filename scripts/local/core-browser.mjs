import {chromium} from 'playwright';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../../',import.meta.url));
const base=process.env.ACADEMIXY_TEST_BASE||'http://127.0.0.1:8090';
const accounts=JSON.parse(await readFile(root+'storage/local/test-accounts.json','utf8'));
const browser=await chromium.launch({channel:'msedge',headless:true});const results=[];
try{
 const context=await browser.newContext();await context.route('**/*',r=>{const u=new URL(r.request().url());if(u.origin!==base||/^\/api\/(?:invoices|payments|payroll|credits|accounting|chat|notifications|messages|messaging|templates|campaigns|contacts)(?:\/|$)/.test(u.pathname))return r.abort();return r.continue();});
 const page=await context.newPage();let errors=[];let failures=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.url().includes('/api/')&&r.status()>=500)failures.push({path:new URL(r.url()).pathname,status:r.status()});});
 await page.goto(base+'/dashboard/attendance');await page.waitForURL(base+'/login');results.push({name:'Anonymous dashboard route redirects',status:'PASS'});
 await page.locator('input[type=email]').fill(accounts.find(a=>a.role==='admin').email);await page.locator('input[type=password]').fill(accounts.find(a=>a.role==='admin').password);await page.locator('button[type=submit]').click();await page.waitForURL(base+'/dashboard');
 for(const name of ['students','teachers','parents','staff','classes','subjects','exams','assignments','timetable','attendance','tasks','library','health','discipline','events','alumni','admissions','schools','transport','drivers','reports','analytics','settings','activity/full']){
  errors=[];failures=[];
  try{await page.goto(base+'/dashboard/'+name);await page.waitForLoadState('networkidle');const headings=await page.locator('h1').allTextContents();const alerts=await page.locator('[role=alert]').allTextContents();const pass=headings.length>0&&errors.length===0&&failures.length===0&&alerts.length===0;results.push({name,status:pass?'PASS':'FAIL',headings,errors,failures,alerts});console.log(`${pass?'PASS':'FAIL'} ${name} ${JSON.stringify({headings,errors,failures,alerts})}`);}catch(e){results.push({name,status:'FAIL',message:e.message});console.log('FAIL '+name+' '+e.message);}
 }
 await page.goto(base+'/dashboard/developer');await page.waitForURL(base+'/dashboard');results.push({name:'Admin cannot open developer dashboard',status:'PASS'});
}finally{await browser.close();}
await writeFile(root+'storage/local/core-browser.json',JSON.stringify({at:new Date().toISOString(),scope:'Core pages; accounting and communications requests blocked',results},null,2));
if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
