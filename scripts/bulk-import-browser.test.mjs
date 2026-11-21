import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';
const stamp=new Date().toISOString().replaceAll(/[-:.]/g,'');
const out=path.resolve('storage','checkpoints',`${stamp}-bulk-import-browser`);
const app=path.join(out,'app');await mkdir(out,{recursive:false});
const build=spawnSync('node',['node_modules/vite/bin/vite.js','build','--config','tests/import/vite.config.ts'],{encoding:'utf8',env:{...process.env,IMPORT_TEST_OUT:app}});
await writeFile(path.join(out,'build.log'),build.stdout+build.stderr);assert.equal(build.status,0,'import harness build failed');
const server=createServer(async(req,res)=>{try{const target=path.join(app,req.url==='/'?'index.html':req.url.slice(1));const bytes=await readFile(target);res.writeHead(200,{'Content-Type':target.endsWith('.js')?'text/javascript':target.endsWith('.css')?'text/css':'text/html'});res.end(bytes);}catch{res.writeHead(404);res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const port=server.address().port;
const browser=await chromium.launch({headless:true});const page=await browser.newPage();const results=[];
try{
 await page.goto(`http://127.0.0.1:${port}`);await page.getByRole('button',{name:'Import CSV'}).click();
 await page.getByLabel('Choose Students CSV').setInputFiles({name:'students.csv',mimeType:'text/csv',buffer:Buffer.from('first_name,last_name,email,password,grade\nAda,Lovelace,ada@example.test,LocalOnly!42,10\nGrace,Hopper,grace@example.test,LocalOnly!43,11\n')});
 await page.getByText('2 records ready.').waitFor();assert.equal(await page.getByText('LocalOnly!42').count(),0);results.push('preview masks password values');
 await page.getByRole('button',{name:'Import reviewed records'}).click();await page.getByText('2 created; 0 failed.').waitFor();
 const posts=await page.evaluate(()=>window.importUnit.posts);assert.deepEqual(posts,[{first_name:'Ada',last_name:'Lovelace',email:'ada@example.test',password:'LocalOnly!42',grade:'10'},{first_name:'Grace',last_name:'Hopper',email:'grace@example.test',password:'LocalOnly!43',grade:'11'}]);results.push('two reviewed rows posted exactly once');
 await writeFile(path.join(out,'result.json'),JSON.stringify({status:'PASS',results},null,2));console.log(JSON.stringify({evidence:out,status:'PASS',results},null,2));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
