import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
if(process.env.ACADEMIXY_CHECKPOINT!=='isolated-synthetic-v1'||process.env.APP_ENV!=='local')throw Error('Synthetic local runner required');
const out=process.env.CHECKPOINT_ARTIFACT_DIR;assert.ok(out);await mkdir(out,{recursive:true});
const marker="require 'api/config/db.php';$d=getDB();exit($d->query('SELECT DATABASE()')->fetchColumn()==='academixy_local_checkpoint'&&$d->query('SELECT run_id FROM checkpoint_environment LIMIT 1')->fetchColumn()===getenv('CHECKPOINT_RUN')?0:78);";
const stages=[];
for(const[name,args]of [['exact-marker',['-r',marker]],['core-security-fixtures',['scripts/local/security-fixtures.php']],['independent-actors',['scripts/checkpoint3/fixtures.php']]]){
 const r=spawnSync('php',args,{encoding:'utf8'});await writeFile(out+'/'+name+'.log',r.stdout+r.stderr,{flag:'wx'});stages.push({name,command:['php',...args],exit_code:r.status});await writeFile(out+'/fixture-results.json',JSON.stringify({scope:'Only exact newly isolated synthetic run; idempotent existing fixtures, no schema changes or external credentials',stages},null,2));assert.equal(r.status,0,name);
}
