import {spawnSync} from 'node:child_process';
import {openSync,closeSync} from 'node:fs';
import {writeFile} from 'node:fs/promises';
const results=[];
for(const[name,command]of [['contracts',['node','scripts/checkpoint3/baseline.mjs']],['discovery',['node','node_modules/@playwright/test/cli.js','test','--list','--reporter=list']],['navigation',['node','scripts/checkpoint/launch-readonly.mjs']]]){
 const fd=openSync('/artifacts/baseline3-'+name+'.log','wx'),start=Date.now();let r;try{r=spawnSync(command[0],command.slice(1),{stdio:['ignore',fd,fd]});}finally{closeSync(fd);}
 results.push({name,command,exit_code:r.status,duration_ms:Date.now()-start});console.log(name+': '+r.status);
}
await writeFile('/artifacts/baseline3-receipts.json',JSON.stringify({results},null,2));process.exitCode=results.some(r=>r.exit_code!==0)?1:0;
