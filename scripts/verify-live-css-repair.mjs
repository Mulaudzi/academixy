import assert from 'node:assert/strict';
import {readdir, writeFile} from 'node:fs/promises';
import path from 'node:path';
import {chromium} from '@playwright/test';

const deploymentRoot=path.resolve('storage','deployments');
const repairs=(await readdir(deploymentRoot,{withFileTypes:true}))
  .filter(item=>item.isDirectory()&&item.name.endsWith('-css-repair'))
  .map(item=>item.name).sort();
assert.ok(repairs.length,'CSS repair evidence directory not found');
const evidence=path.join(deploymentRoot,repairs.at(-1));
const stamp=new Date().toISOString().replace(/[-:.]/g,'');
const report={status:'STARTED',verified_at:new Date().toISOString(),checks:[],console_errors:[],failed_requests:[]};
const browser=await chromium.launch({headless:true});
const context=await browser.newContext();
const page=await context.newPage();
page.on('console',message=>{if(message.type()==='error')report.console_errors.push(message.text());});
page.on('requestfailed',request=>report.failed_requests.push({url:request.url(),error:request.failure()?.errorText??'unknown'}));
try{
  const response=await page.goto(`https://academixy.com/?css-repair=${stamp}`,{waitUntil:'networkidle',timeout:30000});
  assert.equal(response?.status(),200);
  const browserState=await page.evaluate(()=>({
    title:document.title,
    styleSheets:[...document.styleSheets].map(sheet=>sheet.href).filter(Boolean),
    bodyFont:getComputedStyle(document.body).fontFamily,
    bodyDisplay:getComputedStyle(document.body).display,
    rootChildren:document.getElementById('root')?.children.length??0,
  }));
  assert.ok(browserState.styleSheets.some(href=>href.includes('/assets/index-Da-Z0qVf.css')));
  assert.ok(browserState.rootChildren>0);
  assert.doesNotMatch(browserState.bodyFont,/Times New Roman/i);
  report.checks.push({name:'Browser loaded compiled stylesheet and rendered React root',status:'PASS',...browserState});
  await page.screenshot({path:path.join(evidence,'live-home-after.png'),fullPage:true});

  const css=await context.request.get(`https://academixy.com/assets/index-Da-Z0qVf.css?verify=${stamp}`,{headers:{'Cache-Control':'no-cache'}});
  const cssBytes=await css.body();
  assert.equal(css.status(),200);assert.match(css.headers()['content-type']??'',/^text\/css/);assert.equal(cssBytes.length,117591);
  report.checks.push({name:'Stylesheet has expected HTTP identity',status:'PASS',http_status:css.status(),content_type:css.headers()['content-type'],bytes:cssBytes.length});

  const missing=await context.request.get(`https://academixy.com/assets/academixy-missing-${stamp}.css`,{headers:{'Cache-Control':'no-cache'}});
  assert.equal(missing.status(),404);
  report.checks.push({name:'Missing assets fail closed',status:'PASS',http_status:missing.status(),content_type:missing.headers()['content-type']??null});

  const dashboard=await context.request.get(`https://academixy.com/dashboard?verify=${stamp}`,{headers:{'Cache-Control':'no-cache'}});
  assert.equal(dashboard.status(),200);assert.match(dashboard.headers()['content-type']??'',/^text\/html/);
  report.checks.push({name:'SPA dashboard route remains available',status:'PASS',http_status:dashboard.status(),content_type:dashboard.headers()['content-type']});
  report.status='PASS';
}catch(error){report.status='FAIL';report.error=error.stack??error.message;process.exitCode=1;}
finally{
  report.completed_at=new Date().toISOString();
  await writeFile(path.join(evidence,'post-repair-verification.json'),JSON.stringify(report,null,2));
  await context.close();await browser.close();
  console.log(JSON.stringify({evidence,status:report.status,checks:report.checks,console_errors:report.console_errors.length,failed_requests:report.failed_requests.length},null,2));
}
