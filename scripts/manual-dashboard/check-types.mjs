// Dedicated inherited project TypeScript gate for actual dashboard source plus controlled harness/config.
import assert from 'node:assert/strict';
import{readFile,writeFile,mkdir}from'node:fs/promises';
import{spawnSync}from'node:child_process';
import{dirname}from'node:path';
import{fileURLToPath,pathToFileURL}from'node:url';
import{createHash}from'node:crypto';
export async function checkDashboardTypes({here,out,source}){
 assert.equal(process.env.APP_ENV,'local');assert.equal(process.env.ACADEMIXY_CHECKPOINT,'isolated-synthetic-v1');assert.ok(out);await mkdir(out,{recursive:true});
 const config={extends:'/workspace/tsconfig.checkpoint.json',compilerOptions:{baseUrl:'/workspace',types:['node','vite/client'],typeRoots:['/workspace/node_modules/@types','/workspace/node_modules'],noEmit:true,tsBuildInfoFile:out+'/manual-dashboard.tsbuildinfo',paths:{'@test-dashboard-source':[source],'@/lib/testRunner':[here+'/harness/runner-control.ts'],'@/hooks/use-toast':[here+'/harness/toast-control.ts'],'@/components/dashboard/DashboardLayout':['/workspace/tests/resources/layout.tsx'],'@/*':['/workspace/src/*']}},include:[here+'/harness/**/*.ts',here+'/harness/**/*.tsx']};
 const path=out+'/manual-dashboard-tsconfig.json';await writeFile(path,JSON.stringify(config,null,2),{flag:'wx'});const args=['/workspace/node_modules/typescript/bin/tsc','--noEmit','-p',path];const r=spawnSync(process.execPath,args,{cwd:'/workspace',encoding:'utf8',timeout:120000});await writeFile(out+'/manual-dashboard-typescript.log',r.stdout+r.stderr,{flag:'wx'});await writeFile(out+'/manual-dashboard-typescript-receipt.json',JSON.stringify({command:[process.execPath,...args],exit_code:r.status,source_sha256:createHash('sha256').update(await readFile(source)).digest('hex'),scope:'Dedicated inherited project TypeScript check includes actual dashboard source via alias plus every controlled harness TS/TSX/config file. Does not invoke any test-suite callback.'},null,2),{flag:'wx'});assert.equal(r.status,0,'Dedicated dashboard/harness TypeScript gate must pass before build');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){const here=dirname(fileURLToPath(import.meta.url)),source=process.env.DASHBOARD_SOURCE_PATH||'/workspace/src/pages/developer/AutomatedTestDashboard.tsx';await checkDashboardTypes({here,out:process.env.CHECKPOINT_ARTIFACT_DIR,source});}
