import {spawnSync} from 'node:child_process';
import {openSync,closeSync,existsSync} from 'node:fs';
import {mkdir,writeFile} from 'node:fs/promises';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw Error('Isolated realm required');
const attempt=process.env.CHECKPOINT_ATTEMPT;if(!/^phase3c-\d+$/.test(attempt))throw Error('Numbered artifact attempt required');
const out='/artifacts/'+attempt;await mkdir(out,{recursive:true});process.env.CHECKPOINT_ARTIFACT_DIR=out;
const stages=[];
if(!existsSync('/runtime/security-fixtures.json')){const r=spawnSync('php',['scripts/local/security-fixtures.php'],{encoding:'utf8'});await writeFile(out+'/fixture-setup.log',r.stdout+r.stderr,{flag:'wx'});if(r.status)throw Error('Synthetic fixture setup failed');}
for(const[name,args]of [['lifecycle',['scripts/checkpoint3c/lifecycle.mjs']],['role-after',['scripts/checkpoint3c/role-probe.mjs','after']],['actions',['scripts/checkpoint3c/actions.mjs']],['browser-actions',['scripts/checkpoint3c/browser-actions.mjs']]]){
 const fd=openSync(out+'/'+name+'.log','wx'),start=Date.now();let child;
 try{child=spawnSync(process.execPath,args,{stdio:['ignore',fd,fd]});}finally{closeSync(fd);}
 stages.push({name,command:[process.execPath,...args],exit_code:child.status,duration_ms:Date.now()-start});console.log(name+': '+child.status);
}
await writeFile(out+'/runner.json',JSON.stringify({scope:'Bounded 3C focused unit and genuine HTTP/SQL tests, classified separately',stages},null,2),{flag:'wx'});
if(stages.some(s=>s.exit_code!==0))process.exitCode=1;
