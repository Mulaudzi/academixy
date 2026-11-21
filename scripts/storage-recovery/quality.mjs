import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
assert.equal(process.env.ACADEMIXY_CHECKPOINT,'isolated-synthetic-v1');const out=process.env.CHECKPOINT_ARTIFACT_DIR;fs.mkdirSync(out,{recursive:true});const results=[];
const commands=[['php-syntax',['python3','scripts/checkpoint/syntax.py']],...['app','node','checkpoint'].map(c=>['typescript-'+c,['node','node_modules/typescript/bin/tsc','--noEmit','-p','tsconfig.'+c+'.json']]),['lint',['node','node_modules/eslint/bin/eslint.js','.']],['production-build',['node','node_modules/vite/bin/vite.js','build']],['original-playwright-discovery',['node','node_modules/@playwright/test/cli.js','test','--list','--reporter=list']],['original-private-documents-lifecycle',['node','scripts/private-docs/lifecycle.mjs']]];
for(const[name,cmd]of commands){const fd=fs.openSync(out+'/'+name+'.log','wx'),start=Date.now();let r;try{r=spawnSync(cmd[0],cmd.slice(1),{stdio:['ignore',fd,fd],timeout:300000});}finally{fs.closeSync(fd);}results.push({name,command:cmd,exit_code:r.status,signal:r.signal,duration_ms:Date.now()-start});console.log(name+': '+r.status);fs.writeFileSync(out+'/results.json',JSON.stringify({scope:'Bounded quality and named original component regression only; full historical gate remains required',results},null,2));}
process.exitCode=results.some(r=>r.exit_code!==0)?1:0;
