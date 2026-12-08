import assert from 'node:assert/strict';
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {chromium} from 'playwright';

const assets = new Map(await Promise.all([
  ['qr-pilot.html','text/html'], ['qr-pilot-v1.js','text/javascript'], ['qr-pilot-v1.css','text/css']
].map(async ([name,type]) => ['/'+name,{type,body:await readFile(new URL('../../public/'+name, import.meta.url))}])));
let mode = 'disabled';
const writes = [];
const policy = {school_name:'Synthetic school',school_code:'ABCdef0000123',policy:'qr-grant-v1',
  operations:['qr:school:create','qr:school:read']};
const server = http.createServer(async (req,res) => {
  if (assets.has(req.url)) {
    const asset = assets.get(req.url);
    res.writeHead(200, {'Content-Type':asset.type}); res.end(asset.body); return;
  }
  if (req.url === '/api/integrations/qr/pilot' || req.url === '/api/integrations/qr/grants') {
    if (req.headers.authorization !== 'Bearer synthetic-session') {res.writeHead(401); res.end(); return;}
    if (req.method === 'POST') {
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      writes.push({key:req.headers['idempotency-key'],body:JSON.parse(Buffer.concat(chunks))});
      res.writeHead(writes.length===1?503:200,{'Content-Type':'application/json'});
      res.end(JSON.stringify(writes.length===1?{}:{data:{
        status:writes.at(-1).body.command==='revoke'?'revoked':'active',
        grant_id:'0123456789abcdef0123456789abcdef',grant_version:1}}));
      return;
    }
    res.writeHead(200,{'Content-Type':'application/json'});
    res.end(JSON.stringify({data:{...policy,consent_available:mode!=='disabled',fresh_sign_in:mode==='enabled'}}));
    return;
  }
  res.writeHead(404); res.end();
});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
const origin = 'http://127.0.0.1:'+server.address().port;
let browser;
try {
  browser = await chromium.launch({args:['--disable-background-networking']});
  const page = await browser.newPage({viewport:{width:390,height:790}});
  await page.route('**/*', route=>route.request().url().startsWith(origin+'/')?route.continue():route.abort());
  const open = ()=>page.goto(origin+'/qr-pilot.html');
  await open();
  assert.equal(await page.getByRole('link',{name:'Sign in with IEOSUIA'}).isVisible(),true);
  assert.equal(await page.getByRole('button',{name:'Approve QR access'}).isVisible(),false);
  await page.evaluate(()=>localStorage.setItem('auth_token','synthetic-session'));
  await open();
  await page.getByText('QR is currently disabled.',{exact:false}).waitFor();
  assert.equal(await page.locator('#school-code').textContent(),policy.school_code);
  assert.equal(await page.getByRole('button',{name:'Approve QR access'}).isVisible(),false);
  mode='stale';
  await open();
  await page.getByText('Sign in again with IEOSUIA',{exact:false}).waitFor();
  assert.equal(await page.getByRole('link',{name:'Sign in with IEOSUIA'}).isVisible(),true);
  mode='enabled';
  await open();
  const button=page.getByRole('button',{name:'Approve QR access'});
  await button.waitFor();
  assert.equal(await button.isEnabled(),false);
  await page.getByRole('checkbox',{name:'I approve',exact:false}).check();
  assert.equal(await button.isEnabled(),true);
  await button.click();
  await page.getByText('Consent could not be confirmed.',{exact:false}).waitFor();
  await button.click();
  await page.getByText('School consent recorded.',{exact:false}).waitFor();
  assert.equal(writes.length,2);
  assert.equal(writes[0].key,writes[1].key);
  assert.deepEqual(writes[1].body,{command:'issue',consent:true,policy:policy.policy,operations:policy.operations});
  const revoke=page.getByRole('button',{name:'Revoke QR access'});
  assert.equal(await revoke.isEnabled(),false);
  await page.getByRole('checkbox',{name:'I want to revoke',exact:false}).check();
  await revoke.click();
  await page.getByText('School QR access revoked.',{exact:true}).waitFor();
  assert.deepEqual(writes[2].body,{command:'revoke',grant_id:'0123456789abcdef0123456789abcdef',grant_version:1});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),390);
  console.log(JSON.stringify({passed:6,viewport:390,synthetic_http:true,live_requests:0}));
} finally {
  await browser?.close();
  await new Promise(resolve=>server.close(resolve));
}
