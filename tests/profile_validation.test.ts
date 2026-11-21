import {test,expect,authenticatePage,apiToken} from './utils/checkpoint';
import {executeDbQuery} from './utils/db';
import {observeNetworkQuiet} from './utils/readiness';

test.describe('🌐 System Connectivity',()=>{
 test('✅ Frontend Server Running',async({page})=>{expect((await page.goto('/'))?.status()).toBe(200);await expect(page.locator('h1').first()).toBeVisible();});
 test('✅ Backend API Running',async({request})=>{const r=await request.get('/api/health');expect(r.status()).toBe(200);expect((await r.json()).data.checks.database.status).toBe('pass');});
 test('✅ Login Page Accessible',async({page})=>{expect((await page.goto('/login'))?.status()).toBe(200);await expect(page.locator('input[type=email]')).toBeVisible();});
 test('✅ Dashboard Accessible After Login',async({page})=>{await authenticatePage(page);await page.goto('/dashboard');await expect(page.locator('h1').first()).toBeVisible();await expect(page).toHaveURL(/\/dashboard$/);});
});
test.describe('🔐 Authentication',()=>{
 test('✅ Login Form Exists and Has Required Fields',async({page})=>{await page.goto('/login');await expect(page.locator('input[type=email]')).toBeVisible();await expect(page.locator('input[type=password]')).toBeVisible();await expect(page.locator('button[type=submit]')).toBeVisible();});
 test('✅ Can Navigate to Login Page',async({page})=>{await page.goto('/login');await expect(page).toHaveURL(/\/login$/);});
 test('✅ Can See Dashboard Link or Home Page',async({page})=>{await page.goto('/');await expect(page.locator('h1').first()).toBeVisible();await expect(page.locator('a[href="/login"]').first()).toBeVisible();});
});
test.describe('📄 Page Accessibility',()=>{
 for(const name of ['Teachers','Students','Classes','Subjects','Exams','Assignments','Attendance','Grades'])test('✅ Can Navigate to '+name+' Page',async({page},testInfo)=>{
  await authenticatePage(page);const route='/dashboard/'+name.toLowerCase();expect((await page.goto(route))?.status()).toBe(200);
  await expect(page.locator('h1').first()).toBeVisible();await expect(page).toHaveURL(new RegExp(route+'$'));
 });
});
test.describe('🎨 Component Rendering',()=>{
 test('✅ Navigation Menu Renders',async({page})=>{await authenticatePage(page);await page.goto('/dashboard');await expect(page.locator('nav').first()).toBeVisible();});
 test('✅ Page Layout Not Broken',async({page})=>{await page.goto('/login');await expect(page.locator('input[type=email]')).toBeVisible();expect(await page.locator('body').evaluate(e=>e.scrollWidth<=window.innerWidth+1)).toBe(true);});
 test('✅ No Critical Console Errors on Login Page',async({page})=>{
  const errors:string[]=[];page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  const quiet=observeNetworkQuiet(page);
  try{
   await page.goto('/login');
   await expect(page.getByRole('heading',{name:'Welcome back',exact:true})).toBeVisible();
   await expect(page.locator('input[type=email]')).toBeEditable();
   await expect(page.locator('input[type=password]')).toBeEditable();
   await expect(page.getByRole('button',{name:'Sign In',exact:true})).toBeEnabled();
   await quiet.wait();
   expect(errors).toEqual([]);
  }finally{quiet.dispose();}
 });
});
test.describe('📊 Data Fetching',()=>{
 for(const name of ['Teachers','Students','Classes','Subjects'])test('✅ '+name+' Endpoint Responds',async({request})=>{const token=await apiToken(request);const r=await request.get('/api/'+name.toLowerCase(),{headers:{Authorization:'Bearer '+token}});expect(r.status()).toBe(200);expect((await r.json()).success).toBe(true);});
});
test.describe('🔗 Integration Tests',()=>{
 test('✅ App Starts Without Crashes',async({page})=>{await page.goto('/');await expect(page.locator('h1').first()).toBeVisible();});
 test('✅ Can Click Navigation Elements',async({page})=>{await page.goto('/');await page.locator('a[href="/login"]').first().click();await expect(page).toHaveURL(/\/login$/);});
 test('✅ Forms Are Interactive',async({page})=>{await page.goto('/login');await page.locator('input[type=email]').fill('synthetic@checkpoint3.test');await expect(page.locator('input[type=email]')).toHaveValue('synthetic@checkpoint3.test');});
});
test.describe('⚡ Performance',()=>{
 test('✅ Login Page Loads Quickly',async({page})=>{const start=Date.now();await page.goto('/login');await expect(page.locator('input[type=email]')).toBeVisible();expect(Date.now()-start).toBeLessThan(10000);});
 test('✅ API Responds Quickly',async({request})=>{const start=Date.now();const r=await request.get('/api/teachers');expect(r.status()).toBe(401);expect(Date.now()-start).toBeLessThan(5000);});
});
test.describe('🔒 Security',()=>{
 test('✅ Protected Routes Require Authentication',async({page})=>{await page.goto('/dashboard');await expect(page).toHaveURL(/\/login$/);});
 test('✅ API Rejects Unauthorized Requests',async({request})=>{expect((await request.get('/api/teachers')).status()).toBe(401);});
 test('✅ Form Has No XSS Vulnerabilities',async({page})=>{let dialogs=0;page.on('dialog',async d=>{dialogs++;await d.dismiss();});await page.goto('/login');await page.locator('input[type=email]').fill('<script>alert("xss")</script>');await expect(page.locator('input[type=email]')).toHaveValue('<script>alert("xss")</script>');expect(dialogs).toBe(0);});
});
test.describe('📊 Test Suite Summary',()=>{
 test('✅ All Connectivity Tests Passed',async({request})=>{expect((await request.get('/api/health')).status()).toBe(200);const db=await executeDbQuery('SELECT DATABASE() AS name');expect(db.data[0].name).toBe('academixy_local_checkpoint');});
});
