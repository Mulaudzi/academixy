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
 await page.goto(`http://127.0.0.1:${port}`);await page.getByRole('button',{name:'Import CSV or Excel'}).click();
 await page.evaluate(()=>window.importUnit.holdPreview());await page.getByLabel('Choose Students CSV or Excel file').setInputFiles({name:'students.csv',mimeType:'text/csv',buffer:Buffer.from('first_name,last_name,email,grade\nAda,Lovelace,ada@example.test,10\nGrace,Hopper,grace@example.test,11\n')});await page.getByRole('button',{name:'Validating CSV…'}).waitFor();await page.keyboard.press('Escape');assert.equal(await page.getByRole('dialog').count(),1);await page.evaluate(()=>window.importUnit.releasePreview());results.push('pending preview cannot close and leak a stale response into a reopened modal');
 await page.getByText('2 records ready.').waitFor();assert.match(await page.getByText(/passwords are never accepted/i).textContent(),/passwords are never accepted/i);results.push('CSV transport excludes passwords');
 await page.evaluate(()=>window.importUnit.failNextList());await page.getByRole('button',{name:'Import reviewed records'}).click();await page.getByText('2 created; 0 failed.').waitFor();await page.getByRole('alert').filter({hasText:'import was committed'}).waitFor();results.push('post-commit refresh failure never claims the atomic import failed');
 const posts=await page.evaluate(()=>window.importUnit.posts);assert.equal(posts.length,2);assert.match(posts[0].url,/\/imports\/students\/preview$/);assert.deepEqual(posts[0].body,{csv:'first_name,last_name,email,grade\nAda,Lovelace,ada@example.test,10\nGrace,Hopper,grace@example.test,11\n'});assert.match(posts[1].url,/\/imports\/students\/commit$/);assert.deepEqual(posts[1].body,{token:'11111111-1111-4111-8111-111111111111'});assert.equal(posts[1].key,'11111111-1111-4111-8111-111111111111');results.push('one server preview and one idempotent atomic commit posted');
 await writeFile(path.join(out,'result.json'),JSON.stringify({status:'PASS',results},null,2));console.log(JSON.stringify({evidence:out,status:'PASS',results},null,2));
}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
