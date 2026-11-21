import assert from 'node:assert/strict';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {chromium} from 'playwright';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw Error('Isolated runner required');
const out=process.env.CHECKPOINT_ARTIFACT_DIR,base='http://127.0.0.1:8095',results=[];await mkdir(out,{recursive:true});
const accounts=JSON.parse(await readFile('/runtime/checkpoint3-accounts.json','utf8'));
async function post(path,body,token){const r=await fetch(base+'/api'+path,{method:'POST',headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)});assert.equal(r.status,200);return(await r.json()).data;}
const admin=await post('/auth/login',accounts.admin);
function sql(query,params=[]){const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0);return JSON.parse(r.stdout).data;}
const browser=await chromium.launch({executablePath:'/usr/bin/chromium',headless:true});
let context,page,user,session,errors,httpErrors,consoleErrors,writes;
async function setup(role){
 const credentials={email:'photo-browser-'+role+'-'+Date.now()+'@checkpoint4.test',password:'SyntheticPhotoBrowser!42',role,first_name:'PhotoBrowser',last_name:role};user=await post('/users',credentials,admin.token);session=await post('/auth/login',credentials);
 context=await browser.newContext();await context.addInitScript(({session})=>{if(!sessionStorage.getItem('photo-seeded')){sessionStorage.setItem('photo-seeded','1');localStorage.setItem('auth_token',session.token);localStorage.setItem('academixy_user',JSON.stringify(session.user));localStorage.setItem('academixy_school_id',String(session.user.school_id));}},{session});
 page=await context.newPage();errors=[];httpErrors=[];consoleErrors=[];writes=0;
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error')consoleErrors.push(m.text());});page.on('response',r=>{if(r.status()>=400)httpErrors.push({path:new URL(r.url()).pathname,status:r.status()});});page.on('request',r=>{if(r.method()==='POST'&&r.url().endsWith('/avatar'))writes++;});
 await page.route('**/*',r=>new URL(r.request().url()).origin===base?r.continue():r.abort());await page.goto(base+'/dashboard/settings');await page.getByRole('button',{name:'Edit Information'}).waitFor();
}
const photoRow=()=>sql('SELECT avatar,first_name FROM users WHERE id=?',[user.id])[0];
async function choose(format='png'){await page.locator('input[type=file]').setInputFiles('/runtime/avatar-fixtures/photo.'+format);await page.getByText('Ready to upload:',{exact:true}).waitFor();}
async function upload(format='png'){await choose(format);await page.getByRole('button',{name:'Upload Image',exact:true}).click();await page.getByText('Profile photo saved',{exact:true}).waitFor();assert.ok(photoRow().avatar?.startsWith('/api/users/'+user.id+'/avatar/'));}
async function test(name,fn){try{await fn();assert.deepEqual(errors,[]);assert.deepEqual(httpErrors,[]);assert.deepEqual(consoleErrors,[]);results.push({name,status:'PASS'});}catch(error){results.push({name,status:'FAIL',message:error.message,errors,httpErrors,consoleErrors});if(page&&!page.isClosed())await page.screenshot({path:out+'/avatar-browser-failed-'+results.length+'.png'});}console.log(results.at(-1).status+' '+name+(results.at(-1).message?' '+results.at(-1).message:''));await writeFile(out+'/avatar-browser-results.json',JSON.stringify({scope:'Compiled app, real Apache and MariaDB; dedicated synthetic users, no mocked persistence. Expected file cancellation does not cancel a committed server write.',results},null,2));}
try{
for(const role of ['staff','driver','parent']){
 await setup(role);
 await test(role+' preview cancellation sends no write and leaves the persisted photo untouched',async()=>{const before=photoRow().avatar;await choose();await page.getByRole('button',{name:'Cancel',exact:true}).click();await page.getByRole('button',{name:'Click to upload a new picture',exact:false}).waitFor();assert.equal(photoRow().avatar,before);assert.equal(writes,0);});
 await test(role+' photo upload persists immediately and reloads through an authenticated private blob',async()=>{await upload();assert.equal(writes,1);await page.reload();await page.locator('main img[src^="blob:"]').waitFor();assert.equal(await page.locator('main img[src^="blob:"]').evaluate(img=>img.naturalWidth),32);});
 if(role==='staff'){
  await test('Replacing a photo persists the new link and retires only the prior managed photo',async()=>{const old=photoRow().avatar,oldId=Number(old.split('/').at(-1));await upload('webp');assert.notEqual(photoRow().avatar,old);assert.ok(sql('SELECT deleted_at FROM uploaded_files WHERE id=?',[oldId])[0].deleted_at);await page.reload();await page.locator('main img[src^="blob:"]').waitFor();});
  await test('SVG and oversized selections fail client validation without submitting or changing the photo',async()=>{const before=photoRow().avatar,count=writes;await page.locator('input[type=file]').setInputFiles({name:'not-a-photo.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg/>')});await page.getByText('Please upload a valid image file (JPG, PNG, GIF, WebP)',{exact:true}).waitFor();await page.locator('input[type=file]').setInputFiles({name:'too-big.png',mimeType:'image/png',buffer:Buffer.alloc(5242881)});await page.getByText('Image file must be less than 5MB',{exact:true}).waitFor();assert.equal(writes,count);assert.equal(photoRow().avatar,before);});
 }
 await context.close();
}
await setup('staff');
await test('Logout during a committed photo response prevents stale success; unrelated unsaved fields remain unchanged',async()=>{
 await page.evaluate(()=>{const original=window.fetch.bind(window);let release;const held=new Promise(resolve=>release=resolve);window.releasePhotoResponse=()=>release();window.photoCommitted=false;window.fetch=async(input,options)=>{const response=await original(input,options);if(String(input).endsWith('/avatar')&&options?.method==='POST'){const body=await response.clone().json();window.photoCommitted=response.status===201&&body.success;await held;}return response;};});
 await page.getByRole('button',{name:'Edit Information'}).click();await page.locator('#first_name').fill('UnsavedPhotoField');await choose();await page.getByRole('button',{name:'Upload Image',exact:true}).click();await page.waitForFunction(()=>window.photoCommitted===true);assert.ok(photoRow().avatar);assert.equal(photoRow().first_name,'PhotoBrowser');assert.equal(await page.getByRole('button',{name:'Save Changes',exact:true}).isDisabled(),true);assert.equal(await page.locator('input[type=file]').isDisabled(),true);
 await page.getByRole('button',{name:'Logout',exact:true}).first().click();await page.waitForURL('**/login');await page.evaluate(()=>window.releasePhotoResponse());await page.waitForFunction(()=>location.pathname==='/login');assert.equal(await page.evaluate(()=>localStorage.getItem('auth_token')),null);assert.equal(await page.getByText('Profile photo saved',{exact:true}).count(),0);assert.equal(photoRow().first_name,'PhotoBrowser');
});await context.close();
}finally{await browser.close();}
if(results.length!==9||results.some(r=>r.status!=='PASS'))process.exitCode=1;
