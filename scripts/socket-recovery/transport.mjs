import assert from 'node:assert/strict';
import {forwardProfileRequest} from '../profile-scope/forward.mjs';
import net from 'node:net';
import {chromium,firefox,webkit} from 'playwright';
import {writeFile} from 'node:fs/promises';
const out=process.env.PROBE_OUT;assert.ok(out);
const results=[];
for(const [engine,type] of Object.entries({chromium,firefox,webkit})){
 for(const mode of ['legacy','single-use','fresh-reset','committed-reset','redirect']){
  const fresh=mode!=='legacy';
  let connections=0,handledDeletes=0,attemptedDeletes=0,reset=0;const sockets=new Set();const servedConnections=new Set();
  const server=net.createServer(socket=>{connections++;const connectionId=connections;sockets.add(socket);socket.on('close',()=>sockets.delete(socket));socket.on('error',()=>{});let buffer=Buffer.alloc(0),served=0;
   socket.on('data',chunk=>{buffer=Buffer.concat([buffer,chunk]);const end=buffer.indexOf('\r\n\r\n');if(end<0)return;const head=buffer.subarray(0,end).toString();const size=Number(head.match(/content-length: (\d+)/i)?.[1]??0);if(buffer.length<end+4+size)return;buffer=buffer.subarray(end+4+size);served++;servedConnections.add(connectionId);const method=head.split(' ')[0];if(method==='DELETE')attemptedDeletes++;
    if(method==='DELETE'){assert.equal(head.match(/x-probe: ([^\r\n]+)/i)?.[1],'scope');assert.equal(buffer.length,0);}
    if(served>1||(method==='DELETE'&&['fresh-reset','committed-reset'].includes(mode))){if(mode==='committed-reset')handledDeletes++;reset++;socket.resetAndDestroy();return;}
    if(method==='DELETE'&&mode==='redirect'){socket.end('HTTP/1.1 307 Temporary Redirect\r\nLocation: /replay\r\nContent-Length: 0\r\nConnection: close\r\n\r\n');return;}
    if(method==='DELETE')handledDeletes++;
    const body='<html><body>transport fixture</body></html>';const close=/connection: close/i.test(head);socket.write('HTTP/1.1 200 OK\r\nContent-Type: text/html\r\nContent-Length: '+Buffer.byteLength(body)+'\r\nConnection: '+(close?'close':'keep-alive')+'\r\nKeep-Alive: timeout=5\r\n\r\n'+body);if(close)socket.end();
   });
  });await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
  const browser=await type.launch({headless:true,...(engine==='chromium'?{executablePath:'/usr/bin/chromium'}:{})});const context=await browser.newContext();const page=await context.newPage();let failure=null,forwards=0;
  await page.route(base+'/**',async route=>{forwards++;try{const response=fresh?await forwardProfileRequest(route):await route.fetch({maxRetries:0,timeout:5000});assert.equal(response.status(),200);await route.fulfill({response});}catch(error){failure=String(error.message).split('\n')[0];await route.abort();}});
  await page.goto(base+'/warm');let ok=false;try{ok=await page.evaluate(async()=>{const r=await fetch('/delete',{method:'DELETE',headers:{'X-Probe':'scope'}});return r.ok;});}catch{}
  assert.equal(forwards,2);assert.equal(attemptedDeletes,1);assert.equal(ok,mode==='single-use');assert.equal(handledDeletes,['single-use','committed-reset'].includes(mode)?1:0);assert.equal(reset,['legacy','fresh-reset','committed-reset'].includes(mode)?1:0);assert.equal(servedConnections.size,fresh?2:1);if(mode==='legacy')assert.match(failure,/socket hang up|ECONNRESET/);
  results.push({engine,mode,status:'PASS',connections,servedConnections:servedConnections.size,forwards,attemptedDeletes,handledDeletes,reset,error:failure});
  await context.close();await browser.close();for(const socket of sockets)socket.destroy();await new Promise(r=>server.close(r));
 }
}
assert.equal(results.length,15);await writeFile(out,JSON.stringify({scope:'Controlled loopback HTTP transport fixture, NOT database integration or proof of the historical packet cause',results},null,2),{flag:'wx'});console.log('PASS15 controlled actual-route transport probes; legacy reset reproduced; unavoidable resets/redirects rejected without retry');
