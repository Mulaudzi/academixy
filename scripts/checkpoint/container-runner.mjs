import {readFile,writeFile,readdir,mkdir,copyFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import {openSync,closeSync} from 'node:fs';
const attempt=process.env.CHECKPOINT_ATTEMPT;if(attempt&&!/^[a-z0-9-]+$/.test(attempt))throw new Error('Invalid artifact attempt');
const root='/workspace',out=attempt?'/artifacts/'+attempt:'/artifacts',remaining=process.argv.includes('--remaining'),phase2a=process.argv.includes('--phase2a'),phase2b=process.argv.includes('--phase2b'),phase3a=process.argv.includes('--phase3a'),fresh=process.argv.includes('--fresh-smoke');await mkdir(out,{recursive:true});process.env.CHECKPOINT_ARTIFACT_DIR=out;const adapters=[];
// Preserve original assertions. Change only test endpoint/browser/database selection in the container copy.
for(const name of await readdir(root+'/scripts/local')){
 if(!/\.(mjs|php)$/.test(name))continue;
 const path=root+'/scripts/local/'+name,source=await readFile(path,'utf8');
 let changed=source.replaceAll('127.0.0.1:8090','127.0.0.1:8095').replaceAll('127.0.0.1:8082','127.0.0.1:8095').replace(/channel:\s*['"]msedge['"],?/g,"executablePath:'/usr/bin/chromium',");
 if(name==='check-database.php')changed=changed.replace("!== 'academixy_local'","!== 'academixy_local_checkpoint'");
 if(changed!==source){await writeFile(path,changed);adapters.push({file:'scripts/local/'+name,source_sha256:createHash('sha256').update(source).digest('hex'),adapted_sha256:createHash('sha256').update(changed).digest('hex'),changes:'URL/browser transport or explicit isolated DB name only; assertions retained'});}
}
await writeFile(out+(remaining?'/adapters-remaining.json':'/adapters.json'),JSON.stringify(adapters,null,2));
const mainChecks=[['php-syntax',['python3',['scripts/checkpoint/syntax.py']]],['legacy-browser-discovery',[process.execPath,['node_modules/@playwright/test/cli.js','test','--list','--reporter=list']]],['php-mail',['php',['scripts/local/check-mail.php']]],['typescript',[process.execPath,['node_modules/typescript/bin/tsc','--noEmit','-p','tsconfig.app.json']]],['tooling-typescript',[process.execPath,['node_modules/typescript/bin/tsc','--noEmit','-p','tsconfig.node.json']]],['test-typescript',[process.execPath,['node_modules/typescript/bin/tsc','--noEmit','-p','tsconfig.checkpoint.json']]],['lint',[process.execPath,['node_modules/eslint/bin/eslint.js','.']]],['build',[process.execPath,['node_modules/vite/bin/vite.js','build']]],['core-runner',[process.execPath,['scripts/local/verify-core.mjs']]],['built-browser',[process.execPath,['scripts/local/core-built-browser.mjs']]],['apache-boundaries',[process.execPath,['scripts/checkpoint/stack-checks.mjs']]],['launch-readonly',[process.execPath,['scripts/checkpoint/launch-readonly.mjs']]]];
const phase2Checks=[['phase2a-migrate',['php',['scripts/local/migrate-core.php']]],['phase2a-core-fixtures',['php',['scripts/local/security-fixtures.php']]],['phase2a-fixtures',['php',['scripts/checkpoint2/fixtures.php']]],...mainChecks,['phase2a-fixtures-refresh',['php',['scripts/checkpoint2/fixtures.php']]],['phase2a-security',[process.execPath,['scripts/checkpoint2/security.mjs']]]];
const phase2bChecks=[...phase2Checks.filter(([name])=>name!=='phase2a-security'),['phase2b-module-fixtures',['php',['scripts/checkpoint2/module-fixtures.php']]],['phase2b-security',[process.execPath,['scripts/checkpoint2/security.mjs']]],['phase2b-crud',[process.execPath,['scripts/checkpoint2/crud.mjs']]]];
const phase3aChecks=[...phase2bChecks.slice(0,3),['phase3a-fixtures',['php',['scripts/checkpoint3/fixtures.php']]],...phase2bChecks.slice(3),['phase3a-contracts',[process.execPath,['scripts/checkpoint3/contracts.mjs']]],['phase3a-malformed-json',[process.execPath,['scripts/checkpoint3/malformed-json.mjs']]],['people-import',[process.execPath,['scripts/autonomous/people-import.mjs']]],['driver-incidents',[process.execPath,['scripts/autonomous/driver-incidents.mjs']]],['driver-documents',[process.execPath,['scripts/autonomous/driver-documents.mjs']]],['playwright-browsers',[process.execPath,['node_modules/@playwright/test/cli.js','test']]]];
if(phase2b||phase3a)process.env.CHECKPOINT_PHASE='2b';
if(phase3a)process.env.CHECKPOINT_MALFORMED_LABEL='after';
const freshChecks=[...mainChecks.filter(([name])=>['php-syntax','php-mail','build','apache-boundaries'].includes(name)),['smoke',[process.execPath,['scripts/local/smoke.mjs']]]];
const checks=fresh?freshChecks:phase3a?phase3aChecks:phase2b?phase2bChecks:phase2a?phase2Checks:remaining?['core-registration','core-documents','core-archive','core-browser','core-forms','core-learning-browser','core-role-browser'].map(name=>[name,[process.execPath,['scripts/local/'+name+'.mjs']]]):mainChecks;
if(remaining){const {waitForAdminLoginBudget}=await import('./../local/login-budget.mjs');await waitForAdminLoginBudget(15);}
const results=[];
for(const[name,[cmd,args]]of checks){
 const start=Date.now(),fd=openSync(out+'/'+name+'.log','wx');let r;
 try{r=spawnSync(cmd,args,{cwd:root,stdio:['ignore',fd,fd]});}finally{closeSync(fd);}
 const receipt={name,command:[cmd,...args],exit_code:r.status,duration_ms:Date.now()-start};results.push(receipt);
 await writeFile(out+'/'+name+'.receipt.json',JSON.stringify(receipt,null,2));console.log(name+': exit '+r.status);
}
for(const name of await readdir('/runtime'))if(name.endsWith('.json')&&/^(core-|smoke-results|bootstrap|checkpoint-2b)/.test(name))await copyFile('/runtime/'+name,out+'/'+name);
if(out!=='/artifacts')await copyFile('/artifacts/php-syntax.json',out+'/php-syntax.json');
await writeFile(out+(fresh?'/run-fresh.json':phase3a?'/run-phase3a.json':phase2b?'/run-phase2b.json':phase2a?'/run-phase2a.json':remaining?'/run-remaining.json':'/run.json'),JSON.stringify({at:new Date().toISOString(),scope:'Fresh synthetic database, compiled frontend, Apache/PHP and container Chromium',results},null,2));
process.exitCode=results.some(r=>r.exit_code!==0)?1:0;
