import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from 'playwright';

const stamp=new Date().toISOString().replaceAll(/[-:.]/g,''),out=path.resolve('storage','checkpoints',`${stamp}-school-pdf-browser`),app=path.join(out,'app'),fixture=path.join(out,'school-profile.pdf');
await mkdir(out,{recursive:false});
const made=spawnSync('php',['scripts/school-profile/create-pdf-fixture.php',fixture],{encoding:'utf8'});assert.equal(made.status,0,made.stderr);
const build=spawnSync('node',['node_modules/vite/bin/vite.js','build','--config','tests/pdf-profile/vite.config.ts'],{encoding:'utf8',env:{...process.env,PDF_PROFILE_TEST_OUT:app}});await writeFile(path.join(out,'build.log'),build.stdout+build.stderr);assert.equal(build.status,0,'PDF review harness build failed');
const server=createServer(async(req,res)=>{try{const target=path.join(app,req.url==='/'?'index.html':req.url.slice(1));const bytes=await readFile(target);res.writeHead(200,{'Content-Type':target.endsWith('.js')||target.endsWith('.mjs')?'text/javascript':target.endsWith('.css')?'text/css':'text/html'});res.end(bytes);}catch{res.writeHead(404);res.end();}});
await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));const port=server.address().port,browser=await chromium.launch({headless:true}),page=await browser.newPage(),results=[],errors=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',message=>{if(message.type()==='error')errors.push(message.text());});
try{
  await page.goto(`http://127.0.0.1:${port}`);await page.getByLabel('School information PDF').setInputFiles(fixture);
  await page.getByText('Document fingerprint:').waitFor();assert.equal(await page.locator('input[type=checkbox]').count(),13);results.push('text PDF produced thirteen selected reviewed proposals');
  await page.getByText('Cedar Combined School',{exact:false}).waitFor();await page.getByText('EMIS-12345',{exact:false}).waitFor();await page.getByText('501-1000',{exact:false}).waitFor();results.push('line-preserved identity, registration and enrolment proposals rendered');
  await page.getByRole('button',{name:'Apply selected suggestions to form'}).click();const applied=JSON.parse(await page.getByTestId('applied').textContent());assert.equal(applied.name,'Cedar Combined School');assert.equal(applied.school_type,'combined');assert.equal(applied.student_count,'501-1000');results.push('draft returned only after explicit apply');
  assert.deepEqual(errors,[]);await page.screenshot({path:path.join(out,'review.png'),fullPage:true});await writeFile(path.join(out,'result.json'),JSON.stringify({status:'PASS',results},null,2));console.log(JSON.stringify({evidence:out,status:'PASS',results},null,2));
}catch(error){await page.screenshot({path:path.join(out,'failure.png'),fullPage:true});await writeFile(path.join(out,'result.json'),JSON.stringify({status:'FAIL',message:error.message,errors,results},null,2));throw error;}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
