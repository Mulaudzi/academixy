import assert from 'node:assert/strict';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {chromium} from 'playwright';

const root=fileURLToPath(new URL('../../',import.meta.url));
const base='http://127.0.0.1:8097';
const state=root+'storage/local/auth-rbac-20261124/';
const password=(await readFile(state+'fixture-password.txt','utf8')).trim();
const results=[];
const browser=await chromium.launch({channel:'msedge',headless:true});
const context=await browser.newContext();
const page=await context.newPage();
page.setDefaultTimeout(8000);
page.setDefaultNavigationTimeout(15000);
const errors=[];
page.on('pageerror',error=>errors.push(error.message));

async function test(name,action){
  try{await action();results.push({name,status:'PASS'});console.log('PASS '+name);}
  catch(error){const message=error instanceof Error?error.message:String(error);results.push({name,status:'FAIL',message});console.log('FAIL '+name+': '+message);await page.screenshot({path:state+'browser-failure-'+Date.now()+'.png',fullPage:true}).catch(()=>{});}
}

try{
  await test('login offers central IEOSUIA authorization',async()=>{
    await page.goto(base+'/login');
    const central=page.getByRole('link',{name:/Continue with IEOSUIA Auth/i});
    await central.waitFor();
    assert.equal(await central.getAttribute('href'),'/api/auth/ieosuia/start');
  });
  await test('synthetic administrator opens the role editor',async()=>{
    await page.locator('input[type=email]').fill('synthetic-auth-rbac@example.invalid');
    await page.locator('input[type=password]').fill(password);
    await page.locator('button[type=submit]').click();
    await page.waitForURL(base+'/dashboard');
    await page.goto(base+'/dashboard/settings?tab=roles');
    const tutorialDismiss=page.getByRole('button',{name:'Not now'});
    try{
      await tutorialDismiss.waitFor({state:'visible',timeout:3000});
      await tutorialDismiss.click();
      await tutorialDismiss.waitFor({state:'hidden'});
    }catch{/* The prompt is optional after progress has been saved. */}
    await page.getByRole('heading',{name:'Custom school roles'}).waitFor();
    await page.getByRole('button',{name:'Viewer preset'}).waitFor();
  });
  const roleName='Browser admissions reviewer '+new Date().toISOString().replace(/\D/g,'').slice(0,14);
  await test('administrator creates and edits a custom role',async()=>{
    await page.locator('#role-name').fill(roleName);
    await page.getByRole('button',{name:'Viewer preset'}).click();
    await page.getByRole('button',{name:'Create role'}).click();
    await page.getByRole('status').filter({hasText:'Role created.'}).waitFor();
    const card=page.locator('article').filter({hasText:roleName});
    await card.getByRole('button',{name:'Edit'}).click();
    await page.locator('#role-description').fill('Updated by the isolated browser workflow');
    await page.getByRole('button',{name:'Save role'}).click();
    await page.getByRole('status').filter({hasText:'Role updated.'}).waitFor();
    await page.locator('article').filter({hasText:'Updated by the isolated browser workflow'}).waitFor();
  });
  await test('administrator archives the custom role',async()=>{
    page.once('dialog',dialog=>dialog.accept());
    const card=page.locator('article').filter({hasText:roleName});
    await card.getByRole('button',{name:'Archive'}).click();
    await page.getByRole('status').filter({hasText:'Role archived.'}).waitFor();
    await page.locator('article').filter({hasText:roleName}).filter({hasText:'archived'}).waitFor();
  });
  await test('role workflow has no uncaught browser errors',async()=>assert.deepEqual(errors,[]));
}finally{
  await browser.close();
}

const report={verified_at:new Date().toISOString(),base,production_accessed:false,results};
await writeFile(state+'browser-report.json',JSON.stringify(report,null,2));
console.log(JSON.stringify(report,null,2));
if(results.some(result=>result.status==='FAIL'))process.exitCode=1;
