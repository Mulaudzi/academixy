import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve, extname} from 'node:path';
import {chromium} from 'playwright';

const root = resolve(process.argv[2] ?? 'storage/login-central-only-build');
const types = {'.html':'text/html','.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png'};
const server = http.createServer(async (req, res) => {
  const path = new URL(req.url,'http://127.0.0.1').pathname;
  if (path === '/api/auth/ieosuia/start') { res.writeHead(302,{Location:'/identity-test'});res.end();return; }
  if (path === '/identity-test') { res.writeHead(200,{'Content-Type':'text/html'});res.end('<h1>IEOSUIA fixture</h1>');return; }
  if (path.startsWith('/api/')) {res.writeHead(404);res.end();return;}
  const file = resolve(root, path.includes('.') ? '.'+path : 'index.html');
  if (!file.startsWith(root+'/') && !file.startsWith(root+'\\')) {res.writeHead(404);res.end();return;}
  try {const body=await readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)]??'application/octet-stream'});res.end(body);}
  catch {res.writeHead(404);res.end();}
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin = 'http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser = await chromium.launch({args:['--disable-background-networking']});
  const page = await browser.newPage({viewport:{width:1280,height:800}});
  await page.route('**/*',route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  await page.goto(origin+'/'); await page.getByRole('link',{name:'Sign In',exact:true}).click();
  await page.getByRole('heading',{name:'IEOSUIA fixture'}).waitFor();
  await page.goto(origin+'/login'); await page.getByRole('heading',{name:'IEOSUIA fixture'}).waitFor();
  await page.goto(origin+'/login?sso=failed&reason=state_mismatch');
  await page.getByRole('heading',{name:'Sign-in didn’t complete'}).waitFor();
  assert.equal(await page.locator('form, input[type=password]').count(),0);
  await page.getByRole('link',{name:'Try again with IEOSUIA'}).click();
  await page.getByRole('heading',{name:'IEOSUIA fixture'}).waitFor();
  await page.setViewportSize({width:390,height:820});
  await page.goto(origin+'/');
  // The landing header's only standalone button at this viewport is the menu.
  await page.locator('nav button:visible').first().click();
  await page.getByRole('link',{name:'Sign In',exact:true}).click();
  await page.getByRole('heading',{name:'IEOSUIA fixture'}).waitFor();
  console.log(JSON.stringify({passed:4,synthetic_provider:true,credentials_entered:false}));
} finally {await browser?.close(); await new Promise(resolve=>server.close(resolve));}
