import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';

const root=resolve(import.meta.dirname,'../..');
const checks=[
 ['node','scripts/academic-imports/source-contract.mjs'],
 ['node','scripts/contact-sync/source-contract.mjs'],
 ['node','scripts/driver-documents/source-contract.mjs'],
 ['node','scripts/driver-incidents/source-contract.mjs'],
 ['node','scripts/experience/source-contract.mjs'],
 ['node','scripts/messaging/source-contract.mjs'],
 ['node','scripts/people-import/source-contract.mjs'],
 ['node','scripts/platform-workflows/source-contract.mjs'],
 ['node','scripts/school-profile/source-contract.mjs'],
 ['node','scripts/academic-imports/structured-document.test.mjs'],
 ['node','scripts/school-profile/pdf-extraction.test.mjs'],
 ['php','scripts/school-profile/registration-validator.test.php'],
 ['php','scripts/school-profile/settings-validator.test.php'],
 ['php','scripts/hosted-initialization/provider-disable-guard.test.php'],
];

for(const[runner,file]of checks){
 const command=runner==='node'?process.execPath:runner;
 const result=spawnSync(command,[file],{cwd:root,stdio:'inherit',shell:false,env:process.env});
 if(result.error){console.error(`Unable to run ${file}: ${result.error.message}`);process.exit(1);}
 if(result.status!==0){console.error(`FAILED ${file} (exit ${result.status??'unknown'})`);process.exit(result.status??1);}
}

console.log(`Recommended-feature source verification: PASS (${checks.length}/${checks.length})`);
console.log('Boundary: source contracts and local parser/validator tests only; MariaDB, API, browser, provider and production acceptance remain separate gates.');
