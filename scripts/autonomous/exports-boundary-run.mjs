// Isolated compiled component test server; never a substitute for real API/database integration.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1')throw Error('Synthetic runner required');
const out=process.env.CHECKPOINT_ARTIFACT_DIR;
if(!out)throw Error('CHECKPOINT_ARTIFACT_DIR required');
await mkdir(out,{recursive:true});
async function command(label,args,env=process.env){
 const child=spawn(process.execPath,args,{env,stdio:['ignore','pipe','pipe']});let log='';
 for(const stream of [child.stdout,child.stderr])stream.on('data',chunk=>{log+=chunk;process.stdout.write(chunk);});
 const code=await new Promise((resolve,reject)=>{child.on('error',reject);child.on('exit',resolve);});
 await writeFile(out+'/'+label+'.log',log,{flag:'wx'});await writeFile(out+'/'+label+'.receipt.json',JSON.stringify({command:[process.execPath,...args],exit_code:code},null,2),{flag:'wx'});
 assert.equal(code,0,label);
}
await command('exports-typecheck',['node_modules/typescript/bin/tsc','--noEmit','-p','tests/autonomous/exports/tsconfig.json']);
await command('exports-build',['node_modules/vite/bin/vite.js','build','--config','tests/autonomous/exports/vite.config.ts']);
const dir=resolve(out,'exports-app');
const server=createServer(async(req,res)=>{try{
 const name=new URL(req.url,'http://127.0.0.1').pathname;
 const file=resolve(dir,'.'+(name==='/'?'/index.html':decodeURIComponent(name)));
 if(!file.startsWith(dir+sep))throw Error('outside build');
 res.setHeader('Content-Type',extname(file)==='.js'?'text/javascript':extname(file)==='.css'?'text/css':'text/html');res.end(await readFile(file));
}catch{res.writeHead(404);res.end();}});
await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(5197,'127.0.0.1',resolve);});
try{await command('exports-browser',['scripts/autonomous/exports-browser.mjs'],{...process.env,EXPORT_TEST_BASE:'http://127.0.0.1:5197',EXPORT_CHROMIUM_PATH:process.env.EXPORT_CHROMIUM_PATH??'/usr/bin/chromium'});}
finally{await new Promise(resolve=>server.close(resolve));}
