import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(process.argv[2] ?? 'dist');
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.woff2':'font/woff2'};
const writes = [];
const school = {id:1, name:'Fixture School', school_type:'primary'};
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://127.0.0.1').pathname;
  if (path.startsWith('/api/')) {
    const role = req.headers.authorization === 'Bearer fixture-student' ? 'student' : 'admin';
    let data = [];
    if (path === '/api/auth/me') data = {
      id:role==='admin'?1:2, school_id:1, school_type:'primary', school_name:school.name,
      first_name:'Fixture', last_name:'Person', email:'fixture@example.invalid', role,
    };
    if (path === '/api/auth/schools') data = [school];
    if (path === '/api/notifications' && req.method === 'GET') data = [{
      id:7,title:'Fixture notice',message:'For this test only',type:'info',read:true,created_at:'2026-11-28T09:00:00Z',
    }];
    if (path === '/api/notifications/7' && req.method === 'DELETE') writes.push(path);
    if (path === '/api/opportunities' && !writes.includes('/api/opportunities/demo1')) {
      data = [{id:'demo1',title:'Fixture opportunity',status:'draft',category:'workshop'}];
    }
    if (path === '/api/opportunities/demo1' && req.method === 'DELETE') writes.push(path);
    res.writeHead(200, {'Content-Type':'application/json'});
    res.end(JSON.stringify({success:true,data}));
    return;
  }
  const file = resolve(root, extname(path) ? '.'+path : 'index.html');
  if (!file.startsWith(root+sep)) { res.writeHead(404); res.end(); return; }
  try {
    const content = await readFile(file);
    res.writeHead(200, {'Content-Type':types[extname(file)] ?? 'application/octet-stream'});
    res.end(content);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise(resolveListen => server.listen(0,'127.0.0.1',resolveListen));
const origin = 'http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser = await chromium.launch({ executablePath:process.env.CHROME_PATH ?? 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    args:['--disable-background-networking'] });
  const page = await browser.newPage({viewport:{width:390,height:844}});
  page.on('dialog', dialog => { void dialog.dismiss(); throw Error('Native dialog'); });
  await page.route('**/*', route => route.request().url().startsWith(origin+'/') ? route.continue() : route.abort());
  await page.addInitScript(() => {
    localStorage.setItem('auth_token','fixture-admin');
    localStorage.setItem('academixy_view_role','admin');
  });
  await page.goto(origin+'/dashboard/notifications');
  const trigger=page.getByRole('button',{name:'Delete Fixture notice'});
  await trigger.click();
  const confirmation=page.getByRole('alertdialog');
  await confirmation.waitFor();
  const bounds=await confirmation.boundingBox();
  assert(bounds && bounds.x >= 0 && bounds.x+bounds.width <= 390);
  const cancel=confirmation.getByRole('button',{name:'Cancel',exact:true});
  assert.equal(await cancel.evaluate(node=>document.activeElement===node),true);
  await page.keyboard.press('Escape');
  await confirmation.waitFor({state:'detached'});
  await page.waitForFunction(()=>document.activeElement?.getAttribute('aria-label')==='Delete Fixture notice');
  assert.deepEqual(writes,[]);
  await trigger.click();
  await cancel.click();
  await confirmation.waitFor({state:'detached'});
  assert.deepEqual(writes,[]);
  await trigger.click();
  await confirmation.getByRole('button',{name:'Delete notification',exact:true}).click();
  await page.getByText('No notifications yet').waitFor();
  assert.deepEqual(writes,['/api/notifications/7']);
  await page.setViewportSize({width:1280,height:900});
  await page.goto(origin+'/dashboard/opportunities');
  const deleteRecord = page.getByRole('row',{name:/Fixture opportunity/}).getByRole('button',{name:'Delete',exact:true});
  await deleteRecord.click();
  await confirmation.getByRole('button',{name:'Cancel',exact:true}).click();
  assert.deepEqual(writes,['/api/notifications/7']);
  await deleteRecord.click();
  await confirmation.getByRole('button',{name:'Delete record',exact:true}).click();
  await page.getByText('No records found.').waitFor();
  assert.deepEqual(writes,['/api/notifications/7','/api/opportunities/demo1']);
  console.log('Mobile and desktop layout, safe focus, Escape, Cancel and one explicit deletion per resource passed.');
} finally {
  await browser?.close();
  await new Promise(resolveClose => server.close(resolveClose));
}
