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
    if (path === '/api/tutorials/progress') {
      if (req.method === 'PUT') {
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        writes.push(JSON.parse(Buffer.concat(chunks)));
      }
      data = {tutorials:{'getting-started':{status:'completed',step:3},'student-quick-start':{status:'completed',step:3}}};
    }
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
  async function pageFor(role) {
    const page = await browser.newPage();
    await page.route('**/*', route => route.request().url().startsWith(origin+'/') ? route.continue() : route.abort());
    await page.addInitScript(roleName => {
      localStorage.setItem('auth_token','fixture-'+roleName);
      localStorage.setItem('academixy_view_role',roleName);
    }, role);
    await page.goto(origin+'/communications/onboarding');
    await page.getByRole('heading',{name:'Learning Center',exact:true}).waitFor();
    return page;
  }
  const admin = await pageFor('admin');
  await admin.getByLabel('Topic').selectOption('Campus life');
  await admin.getByLabel('Search guides').fill('publish opportunity');
  await admin.getByRole('heading',{name:'Publish an opportunity'}).waitFor();
  const start = admin.getByRole('button',{name:'Start guide',exact:true});
  assert.equal(await start.count(),1);
  await start.click();
  const active = admin.getByRole('dialog',{name:'Active tutorial'});
  const savedStep = admin.waitForResponse(response => response.url().endsWith('/api/tutorials/progress') &&
    response.request().method()==='PUT' && response.request().postDataJSON().step===1);
  await active.getByRole('button',{name:'Open Opportunities'}).click();
  await admin.getByRole('heading',{name:'Opportunities',exact:true}).waitFor();
  await active.getByText('Step 2 of 3').waitFor();
  await savedStep;
  assert(writes.some(write => write.tutorial_key === 'publish-opportunities' && write.step === 1));
  await admin.getByRole('button',{name:'Help for this page'}).click();
  await admin.getByRole('dialog').getByText('Archive retired listings. Archiving is permanent.').waitFor();
  await admin.goto(origin+'/dashboard/settings?tab=roles');
  await admin.getByRole('button',{name:'Security',exact:true}).click();
  assert.equal(new URL(admin.url()).searchParams.get('tab'),'security');
  await admin.getByRole('button',{name:/Help: Use minutes/}).waitFor();
  await admin.goto(origin+'/help-center');
  await admin.getByLabel('Search guides').waitFor();
  await admin.getByRole('button',{name:'FAQs',exact:true}).click();
  assert.equal(await admin.locator(':focus').textContent(),'Frequently Asked Questions');
  await admin.getByRole('button',{name:'User Guides',exact:true}).click();
  assert.equal(await admin.locator(':focus').textContent(),'User Guides');
  await admin.getByRole('button',{name:'Video Tutorials',exact:true}).click();
  await admin.getByRole('heading',{name:'Learning Center',exact:true}).waitFor();
  await admin.close();

  const student = await pageFor('student');
  await student.setViewportSize({width:390,height:844});
  await student.getByRole('heading',{name:'Plan your school day'}).waitFor();
  assert.equal(await student.getByRole('heading',{name:'Publish an opportunity'}).count(),0);
  assert.equal(await student.getByRole('button',{name:'Help for this page'}).isVisible(),true);
  await student.close();
  console.log('Tutorial library browser checks passed for admin and student roles');
} finally {
  await browser?.close();
  await new Promise(close => server.close(close));
}
