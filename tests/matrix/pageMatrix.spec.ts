import {test,expect,apiToken} from '../utils/checkpoint';
import {loginAs,ROLE_CREDENTIALS} from '../utils/auth';
import {executeDbQuery,getRecord} from '../utils/db';
import {MatrixTestCoordinator} from './runMatrix';
import {readFile} from 'node:fs/promises';

test.describe('Ultimate System Verification',()=>{
 test('Complete Matrix Test Execution',async({page},testInfo)=>{
  const result=await new MatrixTestCoordinator(page).runCompleteMatrix();
  await testInfo.attach('bounded-matrix',{body:JSON.stringify(result,null,2),contentType:'application/json'});
  expect(result.passed).toBe(3);expect(result.failed).toBe(0);expect(result.blocked).toBeGreaterThan(0);
 });
 test('Role-Based Access Control Verification',async({request})=>{
  const target=ROLE_CREDENTIALS.target;
  expect((await request.put('/api/users/'+target.code,{data:{first_name:'Denied'}})).status()).toBe(401);
  for(const role of ['admin','master','developer','owner','teacher','student','parent','staff','driver']){
   const token=await apiToken(request,role);const headers={Authorization:'Bearer '+token};
   expect((await request.get('/api/users/'+target.code,{headers})).status()).toBe(['admin','master','developer','owner'].includes(role)?200:403);
   expect((await request.get('/api/rooms',{headers})).status()).toBe(['admin','master','developer','owner','teacher','student'].includes(role)?200:403);
  }
 });
 test('CRUD Operations Verification',async({request,page},testInfo)=>{
  const headers={Authorization:'Bearer '+await apiToken(request)};const target=ROLE_CREDENTIALS.target;
  const before=(await(await request.get('/api/users/'+target.code,{headers})).json()).data;
  const name='PW '+testInfo.project.name+' '+Date.now();
  const edit=await request.put('/api/users/'+target.code,{headers,data:{first_name:name,expected_revision:before.revision}});expect(edit.status()).toBe(200);
  expect((await getRecord('users',{user_code:target.code}))?.first_name).toBe(name);
  const stale=await request.put('/api/users/'+target.code,{headers,data:{first_name:'Stale',expected_revision:before.revision}});expect(stale.status()).toBe(409);
  const create=await request.post('/api/rooms',{headers,data:{name,room_type:'lab',capacity:23}});expect(create.status()).toBe(201);const room=(await create.json()).data;
  expect((await getRecord('rooms',{room_code:room.room_code}))?.capacity).toBe(23);
  expect((await request.put('/api/rooms/'+room.room_code,{headers,data:{capacity:27}})).status()).toBe(200);
  expect((await getRecord('rooms',{room_code:room.room_code}))?.capacity).toBe(27);
  expect((await request.delete('/api/rooms/'+room.room_code,{headers})).status()).toBe(200);
  expect(Number((await getRecord('rooms',{room_code:room.room_code}))?.is_available)).toBe(0);
  // Exercise the mounted shared settings -> AddUserModal dispatch, not a simulated form.
  await loginAs(page,'admin');await page.goto('/dashboard/settings');await page.getByRole('button',{name:'Users',exact:true}).click();
  await page.getByRole('button',{name:'Add user',exact:true}).click();const dialog=page.getByRole('dialog');
  await dialog.getByLabel('First Name',{exact:true}).fill('Browser');await dialog.getByLabel('Last Name',{exact:true}).fill(name);
  const email='pw-'+testInfo.project.name+'-'+Date.now()+'@checkpoint3.test';await dialog.getByLabel('Email',{exact:true}).fill(email);
  await dialog.getByLabel('Password',{exact:true}).fill('SyntheticOnlyPassword!42');await dialog.getByRole('combobox').click();await page.getByRole('option',{name:'Staff',exact:true}).click();
  const saved=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/users'&&r.request().method()==='POST');await dialog.getByRole('button',{name:'Create User',exact:true}).click();expect((await saved).status()).toBe(200);
  await expect(dialog).not.toBeVisible();expect((await getRecord('users',{email}))?.first_name).toBe('Browser');await page.reload();await page.getByRole('button',{name:'Users',exact:true}).click();await expect(page.getByRole('cell',{name:email,exact:true})).toBeVisible();
 });
 test('Interactive Elements Verification',async({page},testInfo)=>{
  await loginAs(page,'admin');await page.goto('/communications/files');
  const filename='pw-file-'+testInfo.project.name+'-'+Date.now()+'.txt',bytes=Buffer.from('Synthetic Academixy private document '+testInfo.project.name+'\n');
  await page.locator('input[type=file]').setInputFiles({name:filename,mimeType:'text/plain',buffer:bytes});
  await page.getByLabel('Entity Type',{exact:true}).selectOption('school');await page.getByLabel('Entity ID',{exact:true}).fill('1');
  await page.getByLabel('Access Level',{exact:true}).selectOption('private');
  const uploaded=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/uploads/file'&&r.request().method()==='POST');
  await page.getByRole('button',{name:'Upload Files',exact:true}).click();expect((await uploaded).status()).toBe(201);
  await expect(page.getByRole('heading',{name:filename,exact:true})).toBeVisible();await page.reload();await expect(page.getByRole('heading',{name:filename,exact:true})).toBeVisible();
  const row=await getRecord('uploaded_files',{file_name:filename});expect(row).not.toBeNull();const card=page.getByTestId('uploaded-file-'+row?.id);
  const downloadEvent=page.waitForEvent('download');await card.getByTitle('Download',{exact:true}).click();const download=await downloadEvent;expect(download.suggestedFilename()).toBe(filename);expect(await readFile((await download.path())!)).toEqual(bytes);
  page.once('dialog',dialog=>dialog.accept());const deleted=page.waitForResponse(r=>new URL(r.url()).pathname==='/api/uploads/'+row?.id&&r.request().method()==='DELETE');await card.getByTitle('Delete',{exact:true}).click();expect((await deleted).status()).toBe(200);
  await expect(card).not.toBeVisible();expect((await getRecord('uploaded_files',{id:row?.id}))?.deleted_at).not.toBeNull();
 });
 test('Error Handling and Resilience',async({page,request})=>{
  await loginAs(page,'admin');await page.goto('/dashboard/settings');await page.getByRole('button',{name:'Users',exact:true}).click();await page.getByRole('button',{name:'Add user',exact:true}).click();
  const beforeCount=Number((await executeDbQuery('SELECT COUNT(*) AS count FROM users')).data[0].count);let creates=0;page.on('request',r=>{if(new URL(r.url()).pathname==='/api/users'&&r.method()==='POST')creates++;});
  await page.getByRole('dialog').getByRole('button',{name:'Create User',exact:true}).click();await expect(page.getByText('First name is required',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Cancel',exact:true}).click();
  const count=await executeDbQuery('SELECT COUNT(*) AS count FROM users');expect(Number(count.data[0].count)).toBe(beforeCount);expect(creates).toBe(0);
  const headers={Authorization:'Bearer '+await apiToken(request)};expect((await request.post('/api/rooms',{headers,data:{name:''}})).status()).toBe(422);
  await page.goto('/nonexistent-page');await expect(page.getByText('404',{exact:true})).toBeVisible();
 });
});
