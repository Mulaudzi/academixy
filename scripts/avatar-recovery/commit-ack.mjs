// Real Apache/MariaDB/private files; the proxy only controls the COMMIT transport boundary.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import {spawnSync} from 'node:child_process';
import {randomBytes,createHash} from 'node:crypto';
assert.equal(process.env.ACADEMIXY_CHECKPOINT,'isolated-synthetic-v1');
const phase=process.argv[2];assert.ok(['negative','fixed'].includes(phase));
const fixture=JSON.parse(fs.readFileSync('/runtime/storage-recovery-accounts.json'));
assert.equal(fixture.run,process.env.CHECKPOINT_RUN);
const actor=fixture.actors.api,out=process.env.CHECKPOINT_ARTIFACT_DIR,base='http://127.0.0.1:8095/api',controlDir='/runtime/avatar-recovery-control',results=[];
fs.mkdirSync(out,{recursive:true});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn,ms=20000){const end=Date.now()+ms;while(Date.now()<end){const value=fn();if(value)return value;await sleep(50);}throw Error('Bounded local observation deadline');}
function sql(query,params=[]){const r=spawnSync('php',['scripts/checkpoint3/db-read.php'],{input:JSON.stringify({query,params}),encoding:'utf8'});assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout).data;}
async function control(mode){const nonce=randomBytes(12).toString('hex');fs.writeFileSync(controlDir+'/pending-'+nonce,JSON.stringify({nonce,mode}));fs.renameSync(controlDir+'/pending-'+nonce,controlDir+'/request.json');await until(()=>fs.existsSync(controlDir+'/response-'+nonce+'.json'));return JSON.parse(fs.readFileSync(controlDir+'/response-'+nonce+'.json'));}
async function request(url,options={}){try{const r=await fetch(base+url,{...options,signal:AbortSignal.timeout(15000)});return {status:r.status,body:await r.json()};}catch(error){return {status:0,error:error.name};}}
const login=await request('/auth/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email:actor.email,password:actor.password})});assert.equal(login.status,200);
const headers={Authorization:'Bearer '+login.body.data.token};
const generated=spawnSync('php',['scripts/autonomous/photo-fixtures.php'],{encoding:'utf8'});assert.equal(generated.status,0,generated.stderr);
async function upload(){const form=new FormData();form.set('file',new Blob([fs.readFileSync('/runtime/avatar-fixtures/photo.png')],{type:'image/png'}),'photo.png');return request('/users/'+actor.id+'/avatar',{method:'POST',headers,body:form});}
const current=()=>sql("SELECT u.avatar,f.* FROM users u JOIN uploaded_files f ON u.avatar=CONCAT('/api/users/',u.id,'/avatar/',f.id) WHERE u.id=? AND u.school_id=?",[actor.id,actor.school])[0];
async function test(name,fn){try{await fn();results.push({name,status:'PASS'});}catch(error){results.push({name,status:'FAIL',message:error.stack});}fs.writeFileSync(out+'/results.json',JSON.stringify({phase,scope:'Actual COMMIT transport fault with real Apache/MariaDB/files, independently read SQL and exact staged PNG custody; no payload/token/protocol logging',results},null,2));console.log(results.at(-1).status+' '+name);}
await test('Normal seed photo has committed metadata, audit and exact private download',async()=>{assert.equal((await upload()).status,201);const row=current();assert.ok(row);assert.ok(fs.existsSync(row.file_path));const r=await fetch('http://127.0.0.1:8095'+row.avatar,{headers});assert.equal(r.status,200);assert.equal(hash(Buffer.from(await r.arrayBuffer())),hash(fs.readFileSync(row.file_path)));assert.equal(sql("SELECT id FROM audit_logs WHERE entity_type='uploaded_file' AND entity_id=? AND action='uploaded'",[row.id]).length,1);});
if(results.some(r=>r.status!=='PASS'))process.exit(1);
const directory=path.dirname(current().file_path);assert.ok(directory.startsWith('/private/uploads/'));assert.ok(directory.endsWith('/users/'+actor.id+'/profile'));
async function fault(mode){
 const beforeFiles=new Set(fs.readdirSync(directory)),events=[],sockets=new Set();let armed=true,captured=null,observed=false;
 const server=net.createServer(client=>{const upstream=net.connect(3306,'127.0.0.1');sockets.add(client);sockets.add(upstream);let requestBytes=Buffer.alloc(0),reply=Buffer.alloc(0),commit=false;
  client.on('data',chunk=>{requestBytes=Buffer.concat([requestBytes,chunk]);while(requestBytes.length>=4){const size=requestBytes.readUIntLE(0,3);if(requestBytes.length<size+4)return;const whole=requestBytes.subarray(0,size+4),packet=whole.subarray(4);requestBytes=requestBytes.subarray(size+4);
   if(armed&&packet[0]===3&&packet.subarray(1).toString('utf8').trim().toUpperCase()==='COMMIT'){
    const added=fs.readdirSync(directory).filter(name=>!beforeFiles.has(name)&&/^avatar_[a-f0-9]{32}\.png$/.test(name));assert.equal(added.length,1,'Capture exactly the new owned stage BEFORE forwarding COMMIT');
    const file=path.join(directory,added[0]),stat=fs.statSync(file);assert.ok(stat.isFile());const bytes=fs.readFileSync(file);assert.ok(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])));
    const saved=out+'/'+mode+'-staged.png';fs.writeFileSync(saved,bytes,{flag:'wx',mode:0o600});captured={file,saved,sha256:hash(bytes),size:bytes.length,uid:stat.uid,gid:stat.gid,mode:stat.mode&0o777};events.push({phase:'exact_owned_stage_captured_before_commit',at:Date.now(),sha256:captured.sha256,size:bytes.length});
    if(mode==='disconnect-before-commit'){armed=false;observed=true;events.push({phase:'connection_closed_without_forwarding_commit',at:Date.now()});client.destroy();upstream.destroy();return;}
    commit=true;events.push({phase:'real_commit_forwarded',at:Date.now()});
   }upstream.write(whole);
  }});
  upstream.on('data',chunk=>{if(commit&&armed){reply=Buffer.concat([reply,chunk]);if(reply.length<4||reply.length<reply.readUIntLE(0,3)+4)return;if(reply[4]===0){armed=false;observed=true;events.push({phase:'real_mariadb_commit_ok_received_and_dropped',at:Date.now(),packet_bytes:reply.readUIntLE(0,3)+4});
   if(mode==='lost-ack-error'){
    // Explicit transport fault: replace the real COMMIT OK with an ERR packet,
    // retaining the real connection so the subsequent real ROLLBACK is a no-op.
    // This is not a database rejection: the actual database has already committed.
    const payload=Buffer.concat([Buffer.from([255,221,7,35]),Buffer.from('HY000Synthetic commit acknowledgement unavailable')]);const header=Buffer.alloc(4);header.writeUIntLE(payload.length,0,3);header[3]=reply[3];client.write(Buffer.concat([header,payload]));events.push({phase:'synthetic_transport_error_substituted_connection_retained',at:Date.now()});reply=Buffer.alloc(0);commit=false;return;
   }
   client.destroy();upstream.destroy();return;}client.write(reply);reply=Buffer.alloc(0);commit=false;}else client.write(chunk);});
  for(const socket of [client,upstream]){socket.on('error',error=>events.push({phase:'local_proxy_socket_error',code:error.code}));socket.on('close',()=>{sockets.delete(socket);if(socket===client)upstream.destroy();else client.destroy();});}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(3307,'127.0.0.1',resolve);});
 let response;
 try{await control('proxy');response=await upload();assert.equal(observed,true);assert.ok(captured);}
 finally{const restored=await control('restore');assert.equal(restored.canonical_config_restored,true);for(const socket of sockets)socket.destroy();await new Promise(resolve=>server.close(resolve));}
 const receipt={mode,response,captured,events};fs.writeFileSync(out+'/'+mode+'-fault.json',JSON.stringify(receipt,null,2));return receipt;
}
await test(phase==='negative'?'Reproduce committed avatar metadata pointing to bytes removed by unsafe catch; retain and repair only exact synthetic fixture':'Lost real COMMIT acknowledgement preserves committed current photo and honest uncertain response',async()=>{
 const previous=current(),r=await fault('lost-ack-error'),row=current();assert.notEqual(row.id,previous.id);assert.equal(row.file_path,r.captured.file);assert.equal(row.deleted_at,null);assert.equal(sql("SELECT id FROM audit_logs WHERE entity_type='uploaded_file' AND entity_id=? AND action='uploaded'",[row.id]).length,1);
 const exists=fs.existsSync(row.file_path);fs.writeFileSync(out+'/commit-readback-before-repair.json',JSON.stringify({file_id:row.id,avatar:row.avatar,file_present:exists,metadata_committed:true,sha256:r.captured.sha256,response:r.response},null,2));
 if(phase==='negative'){
  assert.equal(r.response.status,500);assert.equal(exists,false,'Actual committed-byte deletion must reproduce; source risk alone is insufficient');
  const retained=fs.readFileSync(r.captured.saved);assert.equal(hash(retained),r.captured.sha256);fs.writeFileSync(row.file_path,retained,{flag:'wx',mode:r.captured.mode});fs.chownSync(row.file_path,r.captured.uid,r.captured.gid);fs.chmodSync(row.file_path,r.captured.mode);
  fs.writeFileSync(out+'/owned-fixture-exact-byte-repair.json',JSON.stringify({scope:'Only the new synthetic committed PNG captured before this COMMIT; not a software repair',file:row.file_path,sha256:hash(fs.readFileSync(row.file_path)),uid:fs.statSync(row.file_path).uid,gid:fs.statSync(row.file_path).gid,mode:fs.statSync(row.file_path).mode&0o777},null,2));
 }else{assert.equal(r.response.status,503);assert.equal(r.response.body.data.outcome,'OUTCOME_UNKNOWN');assert.equal(exists,true);}
 assert.equal(hash(fs.readFileSync(row.file_path)),r.captured.sha256);assert.ok(fs.existsSync(previous.file_path),'Ambiguous commit must not delete prior photo');
 const download=await fetch('http://127.0.0.1:8095'+row.avatar,{headers});assert.equal(download.status,200);assert.equal(hash(Buffer.from(await download.arrayBuffer())),r.captured.sha256);
});
if(phase==='fixed')await test('Real COMMIT followed by connection close preserves bytes even when rollback itself fails',async()=>{const r=await fault('lost-ack'),row=current();assert.equal(r.response.status,503);assert.equal(r.response.body.data.outcome,'OUTCOME_UNKNOWN');assert.equal(row.file_path,r.captured.file);assert.equal(hash(fs.readFileSync(row.file_path)),r.captured.sha256);});
if(phase==='fixed')await test('Connection loss before forwarding COMMIT remains unknown; rollback cannot authorize deleting uncertain stage',async()=>{const old=current(),r=await fault('disconnect-before-commit');assert.equal(r.response.status,503);assert.equal(r.response.body.data.outcome,'OUTCOME_UNKNOWN');await until(()=>sql('SELECT id FROM uploaded_files WHERE file_path=?',[r.captured.file]).length===0);assert.equal(current().id,old.id);assert.ok(fs.existsSync(old.file_path));assert.equal(hash(fs.readFileSync(r.captured.file)),r.captured.sha256);});
if(phase==='fixed')await test('Later confirmed normal replacement deletes only its prior managed photo and remains privately downloadable',async()=>{const previous=current();assert.equal((await upload()).status,201);const row=current();assert.notEqual(row.id,previous.id);assert.equal(fs.existsSync(previous.file_path),false);assert.ok(sql('SELECT deleted_at FROM uploaded_files WHERE id=?',[previous.id])[0].deleted_at);const r=await fetch('http://127.0.0.1:8095'+row.avatar,{headers});assert.equal(r.status,200);assert.equal(hash(Buffer.from(await r.arrayBuffer())),hash(fs.readFileSync(row.file_path)));});
assert.equal(results.length,phase==='negative'?2:5);process.exitCode=results.some(r=>r.status!=='PASS')?1:0;
