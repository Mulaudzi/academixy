import {waitForAdminLoginBudget} from './login-budget.mjs';
await waitForAdminLoginBudget(1);
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {readFile,writeFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const base=process.env.ACADEMIXY_TEST_BASE||'http://127.0.0.1:8090';
const accounts=JSON.parse(await readFile(root+'storage/local/test-accounts.json','utf8'));
const results=[];
const tag=Date.now().toString(36);
const password='LocalOnlyRoleBrowser!42';
const auth=await(await fetch(base+'/api/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(accounts.find(item=>item.role==='admin'))})).json();
assert.ok(auth.data?.token);

async function create(path,data){
 const response=await fetch(base+'/api'+path,{method:'POST',headers:{Authorization:'Bearer '+auth.data.token,'Content-Type':'application/json'},body:JSON.stringify(data)});
 const json=await response.json();
 assert.ok(response.ok&&json.success,`${path}: ${response.status} ${json.message}`);
 return json.data;
}

for(const role of ['staff','driver']){
 const email=`role-${role}-${tag}@example.test`;
 const user=await create('/users',{first_name:'Role',last_name:'Browser',email,password,role});
 if(role==='staff')await create('/staff',{first_name:'Role',last_name:'Browser',email,position:'Assistant'});
 else await create('/drivers',{user_id:user.id,license_number:'Synthetic-'+tag,license_expiry_date:'2030-12-31',emergency_contact_name:'Synthetic Contact',emergency_contact_phone:'+27820000000'});
 accounts.push({role,email,password});
}

const browser=await chromium.launch({channel:'msedge',headless:true});
try{
 for(const role of (process.env.CORE_ROLE?[process.env.CORE_ROLE]:['student','parent','teacher','staff','driver','developer'])){
  const context=await browser.newContext({viewport:{width:390,height:844}});
  await context.route('**/*',route=>new URL(route.request().url()).origin===base?route.continue():route.abort());
  const page=await context.newPage();
  const errors=[];
  page.on('pageerror',error=>errors.push(error.message));
  try{
   await page.goto(base+'/login');
   const tutorialProgress=page.waitForResponse(response=>response.request().method()==='GET'&&new URL(response.url()).pathname==='/api/tutorials/progress',{timeout:15000}).catch(()=>null);
   const account=accounts.find(item=>item.role===role);
   await page.locator('input[type=email]').fill(account.email);
   await page.locator('input[type=password]').fill(account.password);
   await page.locator('button[type=submit]').click();
   await page.waitForURL(base+'/dashboard');
   await page.waitForLoadState('networkidle');
   await tutorialProgress;
   const dismissTutorial=page.getByRole('button',{name:'Not now',exact:true});
   if(await dismissTutorial.isVisible())await dismissTutorial.click();
   await page.locator('h1').first().waitFor();
   assert.ok(await page.locator('h1').count());
   if(role==='developer'){
    await page.goto(base+'/dashboard/developer');
    await page.getByRole('heading',{name:'Core verification',exact:true}).waitFor();
    await page.getByRole('heading',{name:'core-auth',exact:true}).waitFor();
   }else{
    await page.goto(base+'/dashboard/'+role+'-profile');
    await page.waitForURL(new RegExp('/dashboard/'+(role==='staff'?'staff':role+'s')+'/\\d+$'));
    await page.waitForLoadState('networkidle');
    await page.locator('h1').first().waitFor();
    assert.ok(await page.locator('h1').count());
    assert.equal(await page.getByRole('button',{name:/^(Edit Profile|Edit|Delete)$/}).count(),0);
    await page.goto(base+'/dashboard/admissions');
    await page.waitForURL(base+'/dashboard');
   }
   assert.deepEqual(errors,[]);
   results.push({name:role+' mobile dashboard, own profile and route guard',status:'PASS'});
   console.log('PASS '+role+' mobile role journey');
  }catch(error){
   results.push({name:role+' mobile role journey',status:'FAIL',message:error.message});
   console.log('FAIL '+role+': '+error.message+' '+JSON.stringify({url:page.url(),errors}));
   await page.screenshot({path:root+'storage/local/role-'+role+'-failure.png'});
  }finally{
   await context.close();
  }
 }
}finally{
 await browser.close();
}

await writeFile(root+'storage/local/core-role-browser.json',JSON.stringify({at:new Date().toISOString(),results},null,2));
if(results.some(result=>result.status==='FAIL'))process.exitCode=1;
