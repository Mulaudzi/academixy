// Preserve the original26 assertions and wait threshold; add diagnostics only.
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1'||process.env.APP_ENV!=='local')throw Error('Local synthetic runner required');
const out=process.env.CHECKPOINT_ARTIFACT_DIR;assert.ok(out);await mkdir(out,{recursive:true});
const original=await readFile('scripts/local/core-browser.mjs','utf8');
let source=original.replaceAll('127.0.0.1:8090','127.0.0.1:8095').replace("channel:'msedge'","executablePath:'/usr/bin/chromium'");
for(const anchor of ['const page=await context.newPage();','}finally{await browser.close();}',"root+'storage/local/core-browser.json'",'message:e.message})'])assert.ok(source.includes(anchor),anchor);
source=source.replace("const base='http://127.0.0.1:8095';","const base='http://127.0.0.1:8095';const diagnosticOut=process.env.CHECKPOINT_ARTIFACT_DIR;let diagnosticContext;const pending=new Map(),diagnostic=[];");
source=source.replace('const page=await context.newPage();',"diagnosticContext=context;await context.tracing.start({screenshots:true,snapshots:true});context.on('request',r=>pending.set(r,{method:r.method(),path:new URL(r.url()).pathname,started:Date.now()}));const complete=r=>{const info=pending.get(r);if(info)diagnostic.push({...info,duration_ms:Date.now()-info.started,failure:r.failure()?.errorText??null});pending.delete(r);};context.on('requestfinished',complete);context.on('requestfailed',complete);const page=await context.newPage();");
source=source.replace('message:e.message})',"message:e.message,document_url:page.url(),pending_requests:[...pending.values()],recent_requests:diagnostic.slice(-30)})");
source=source.replace('}finally{await browser.close();}',"}finally{if(diagnosticContext)await diagnosticContext.tracing.stop({path:diagnosticOut+'/original-core-browser-trace.zip'});await browser.close();}");
source=source.replace("root+'storage/local/core-browser.json'","diagnosticOut+'/core-browser-diagnostic-results.json'");
await writeFile(out+'/diagnostic-adapter.json',JSON.stringify({scope:'Original assertions/30s wait unchanged; URL/browser/output adapters and trace/request diagnostics only',original_sha256:createHash('sha256').update(original).digest('hex'),adapted_sha256:createHash('sha256').update(source).digest('hex')},null,2),{flag:'wx'});
const path='scripts/local/core-browser-workflow-diagnostic.mjs';await writeFile(path,source,{flag:'wx'});
const result=spawnSync(process.execPath,[path],{stdio:'inherit'});process.exitCode=result.status??1;
