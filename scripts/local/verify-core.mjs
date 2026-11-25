import {waitForAdminLoginBudget} from './login-budget.mjs';
await waitForAdminLoginBudget(15);
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {writeFileSync} from 'node:fs';
const root=fileURLToPath(new URL('../../',import.meta.url));
const checks=[['php',['scripts/local/migrate-core.php']],['php',['scripts/local/check-database.php']],['php',['scripts/local/security-fixtures.php']],['php',['scripts/local/check-mail.php']],...['smoke','core-workflows','core-contracts','core-baseline','core-security','core-auth','core-advanced','core-people-import','core-registration','core-documents','core-archive','core-browser','core-forms','core-learning-browser','core-role-browser'].map(name=>[process.execPath,['scripts/local/'+name+'.mjs']])];
const results=[];
for(const [command,args] of checks){console.log('\nRunning '+args[0]);const start=Date.now();const child=spawnSync(command,args,{cwd:root,stdio:'inherit',windowsHide:true});results.push({check:args[0],status:child.status===0?'PASS':'FAIL',exit_code:child.status,duration_ms:Date.now()-start});if(child.status!==0)break;}
writeFileSync(root+'storage/local/core-verification-run.json',JSON.stringify({at:new Date().toISOString(),scope:'Local synthetic core checks; excludes accounting and communications',results},null,2));
if(results.some(r=>r.status==='FAIL'))process.exitCode=1;

if(results.length===checks.length&&results.every(r=>r.status==='PASS'))process.exitCode=0;
