import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {mkdirSync,writeFileSync} from 'node:fs';

const root=resolve(import.meta.dirname,'../..');
const checks=[
 ['node','scripts/academic-imports/source-contract.mjs'],
 ['node','scripts/contact-sync/source-contract.mjs'],
 ['node','scripts/driver-documents/source-contract.mjs'],
 ['node','scripts/driver-incidents/source-contract.mjs'],
 ['node','scripts/experience/source-contract.mjs'],
 ['node','scripts/messaging/source-contract.mjs'],
 ['php','scripts/messaging/contact-field-validator.test.php'],
 ['php','scripts/messaging/template-validator.test.php'],
 ['php','scripts/messaging/campaign-worker.test.php'],
 ['php','scripts/opportunities/date-policy.test.php'],
  ['php','scripts/experience/suggestion-policy.test.php'],
 ['node','scripts/people-import/source-contract.mjs'],
 ['php','scripts/people-import/field-validator.test.php'],
 ['php','scripts/people-import/workbook-reference-graph.test.php'],
 ['node','scripts/platform-workflows/source-contract.mjs'],
 ['node','scripts/school-profile/source-contract.mjs'],
 ['node','scripts/academic-imports/structured-document.test.mjs'],
 ['node','scripts/school-profile/pdf-extraction.test.mjs'],
 ['php','scripts/school-profile/registration-validator.test.php'],
 ['php','scripts/school-profile/auth-input-normalization.test.php'],
 ['node','scripts/school-profile/password-reset-source-contract.mjs'],
 ['php','scripts/school-profile/settings-validator.test.php'],
 ['php','scripts/school-profile/migration-definition.test.php'],
 ['php','scripts/hosted-initialization/provider-disable-guard.test.php'],
];
const startedAt=new Date();
const stamp=startedAt.toISOString().replace(/[-:]/g,'').replace(/\.\d{3}Z$/,'Z');
const outputDirectory=resolve(root,'storage/checkpoints',`${stamp}-recommended-feature-verification`);
mkdirSync(outputDirectory,{recursive:true});
const results=[];
const preserve=()=>writeFileSync(resolve(outputDirectory,'verification.json'),JSON.stringify({schemaVersion:1,generatedAt:new Date().toISOString(),repository:root,result:results.length===checks.length&&results.every(check=>check.exitCode===0)?'PASS':'FAIL',note:'Recommended-feature source contracts and local parser/validator tests only. This is not MariaDB, API, browser, provider or production acceptance.',checks:results},null,2)+'\n');

for(const[runner,file]of checks){
 const command=runner==='node'?process.execPath:runner;
 const checkStarted=new Date(),result=spawnSync(command,[file],{cwd:root,encoding:'utf8',shell:false,env:process.env,maxBuffer:10*1024*1024});
 if(result.stdout)process.stdout.write(result.stdout);if(result.stderr)process.stderr.write(result.stderr);
 results.push({file,runner,startedAt:checkStarted.toISOString(),durationMs:Date.now()-checkStarted.getTime(),exitCode:result.status,error:result.error?.message??null});
 if(result.error){preserve();console.error(`Unable to run ${file}: ${result.error.message}`);console.error(`Evidence: ${outputDirectory}`);process.exit(1);}
 if(result.status!==0){preserve();console.error(`FAILED ${file} (exit ${result.status??'unknown'})`);console.error(`Evidence: ${outputDirectory}`);process.exit(result.status??1);}
}

preserve();
console.log(`Recommended-feature source verification: PASS (${checks.length}/${checks.length})`);
console.log('Boundary: source contracts and local parser/validator tests only; MariaDB, API, browser, provider and production acceptance remain separate gates.');
console.log(`Evidence: ${outputDirectory}`);
