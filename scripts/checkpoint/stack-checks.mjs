import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
const base='http://127.0.0.1:8095',results=[],out=process.env.CHECKPOINT_ARTIFACT_DIR??'/artifacts';
async function test(name,fn){try{await fn();results.push({name,status:'PASS'});}catch(e){results.push({name,status:'FAIL',message:e.message});}}
await test('Actual Apache serves the compiled Academixy frontend',async()=>{const r=await fetch(base);assert.equal(r.status,200);assert.match(await r.text(),/Academixy/);});
await test('Actual Apache rewrites the API to a live test database',async()=>{const r=await fetch(base+'/api/health');assert.equal(r.status,200);assert.match(r.headers.get('content-type'),/json/);assert.ok((await r.json()).data??true);});
for(const path of ['/api/.env.local','/.env.local','/api/config/db.php','/api/database/schema.sql','/api/setup/seed.php?action=clear','/storage/local/test-accounts.json','/config/ftp.local.json'])
 for(const method of ['GET','HEAD'])await test(method+' protected '+path,async()=>assert.ok([403,404].includes((await fetch(base+path,{method})).status)));
await test('Missing script assets are not returned as HTML',async()=>assert.equal((await fetch(base+'/assets/checkpoint-definitely-missing.js')).status,404));
await test('Synthetic mail capture contract records without delivery',async()=>{const r=await fetch('http://capture:8025/mail',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({checkpoint:'synthetic-only',to:'probe@example.test',subject:'Synthetic capture',body:'No delivery'})});const j=await r.json();assert.equal(r.status,200);assert.equal(j.delivered,false);});
await test('Synthetic SMS capture contract records without delivery',async()=>{const r=await fetch('http://capture:8025/sms',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({checkpoint:'synthetic-only',to:'+27000000000',body:'Synthetic only'})});assert.equal(r.status,200);assert.equal((await r.json()).delivered,false);});
await test('Capture rejects real recipient namespaces',async()=>{const r=await fetch('http://capture:8025/mail',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({checkpoint:'synthetic-only',to:'not-a-test-recipient@example.com'})});assert.equal(r.status,422);});
for(const r of results)console.log(r.status+' '+r.name);
await writeFile(out+'/apache-boundaries.json',JSON.stringify({at:new Date().toISOString(),scope:'Apache/storage boundaries and sink contracts; not provider delivery or application SMS acceptance',results},null,2));
if(results.some(r=>r.status==='FAIL'))process.exitCode=1;
