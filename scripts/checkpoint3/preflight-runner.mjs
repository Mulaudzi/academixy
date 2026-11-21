import {mkdir,writeFile} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
import {openSync,closeSync} from 'node:fs';
const label=process.env.CHECKPOINT_ATTEMPT;if(!/^preflight3-\d+$/.test(label))throw new Error('Explicit fresh preflight receipt required');
const out='/artifacts/'+label;await mkdir(out);process.env.CHECKPOINT_ARTIFACT_DIR=out;const results=[];
for(const[name,command]of [['fixtures',['php','scripts/checkpoint3/fixtures.php']],['contracts',['node','scripts/checkpoint3/contracts.mjs']]]){
 const fd=openSync(out+'/'+name+'.log','wx'),start=Date.now();let r;try{r=spawnSync(command[0],command.slice(1),{stdio:['ignore',fd,fd]});}finally{closeSync(fd);}
 results.push({name,command,exit_code:r.status,duration_ms:Date.now()-start});console.log(name+': '+r.status);if(r.status)break;
}
await writeFile(out+'/run-preflight3.json',JSON.stringify({results},null,2));process.exitCode=results.some(r=>r.exit_code!==0)?1:0;
