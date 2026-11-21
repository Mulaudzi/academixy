// Local synthetic transport faults; real MariaDB COMMIT and bytes are never mocked.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import {randomBytes,createHash} from 'node:crypto';
export const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));
async function until(fn){const end=Date.now()+20000;while(Date.now()<end){const result=fn();if(result)return result;await sleep(50);}throw Error('Local control deadline');}
async function control(mode){const dir=process.env.LEGACY_UPLOAD_CONTROL;assert.match(dir,/^\/runtime\/legacy-upload-(negative|fixed|browser)-1\/control$/);const nonce=randomBytes(12).toString('hex');fs.writeFileSync(dir+'/pending-'+nonce,JSON.stringify({nonce,mode}));fs.renameSync(dir+'/pending-'+nonce,dir+'/request.json');await until(()=>fs.existsSync(dir+'/response-'+nonce+'.json'));return JSON.parse(fs.readFileSync(dir+'/response-'+nonce+'.json'));}
export async function fault({directory,out,label,mode,target=1,expected,action}){
 assert.equal(process.env.ACADEMIXY_CHECKPOINT,'isolated-synthetic-v1');assert.ok(directory.startsWith('/private/uploads/'));assert.ok(['lost-ack-error','lost-ack','before-commit'].includes(mode));
 const known=new Set(fs.existsSync(directory)?fs.readdirSync(directory):[]),events=[],captured=[],sockets=new Set();let armed=true,observed=false,commits=0;
 const server=net.createServer(client=>{const upstream=net.connect(3306,'127.0.0.1');sockets.add(client);sockets.add(upstream);let request=Buffer.alloc(0),reply=Buffer.alloc(0),intercept=false;
  client.on('data',chunk=>{request=Buffer.concat([request,chunk]);while(request.length>=4){const size=request.readUIntLE(0,3);if(request.length<size+4)return;const whole=request.subarray(0,size+4),packet=whole.subarray(4);request=request.subarray(size+4);
   if(packet[0]===3&&packet.subarray(1).toString('utf8').trim().toUpperCase()==='ROLLBACK')events.push({phase:'real_rollback_forwarded',at:Date.now()});
   if(packet[0]===3&&packet.subarray(1).toString('utf8').trim().toUpperCase()==='COMMIT'){
    commits++;const added=fs.readdirSync(directory).filter(name=>!known.has(name));assert.equal(added.length,1,'Exactly one owned stage per independent commit');const file=path.join(directory,added[0]),stat=fs.lstatSync(file);assert.ok(stat.isFile()&&!stat.isSymbolicLink());const bytes=fs.readFileSync(file);assert.ok(bytes.equals(expected[commits-1]),'Stage matches exact synthetic request bytes');
    const saved=out+'/'+label+'-commit-'+commits+'.bin';fs.writeFileSync(saved,bytes,{flag:'wx',mode:0o600});known.add(added[0]);captured.push({commit:commits,file,saved,size:bytes.length,sha256:hash(bytes),uid:stat.uid,gid:stat.gid,mode:stat.mode&0o777});events.push({phase:'owned_bytes_captured_before_commit',commit:commits,sha256:hash(bytes),at:Date.now()});
    if(armed&&commits===target){if(mode==='before-commit'){armed=false;observed=true;events.push({phase:'connection_closed_without_forwarding_commit',at:Date.now()});client.destroy();upstream.destroy();return;}intercept=true;events.push({phase:'real_commit_forwarded',commit:commits,at:Date.now()});}
   }upstream.write(whole);
  }});
  upstream.on('data',chunk=>{if(intercept&&armed){reply=Buffer.concat([reply,chunk]);if(reply.length<4||reply.length<reply.readUIntLE(0,3)+4)return;if(reply[4]===0){armed=false;observed=true;events.push({phase:'real_commit_ok_received_and_suppressed',at:Date.now(),packet_bytes:reply.readUIntLE(0,3)+4});
    if(mode==='lost-ack-error'){const payload=Buffer.concat([Buffer.from([255,221,7,35]),Buffer.from('HY000Synthetic commit acknowledgement unavailable')]),header=Buffer.alloc(4);header.writeUIntLE(payload.length,0,3);header[3]=reply[3];client.write(Buffer.concat([header,payload]));events.push({phase:'synthetic_transport_error_connection_retained',at:Date.now()});reply=Buffer.alloc(0);intercept=false;return;}
    client.destroy();upstream.destroy();return;
   }client.write(reply);reply=Buffer.alloc(0);intercept=false;}else client.write(chunk);});
  for(const socket of [client,upstream]){socket.on('error',error=>events.push({phase:'proxy_socket_error',code:error.code}));socket.on('close',()=>{sockets.delete(socket);if(socket===client)upstream.destroy();else client.destroy();});}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(3307,'127.0.0.1',resolve);});let response;
 try{await control('proxy');response=await action();assert.equal(observed,true,'Real chosen commit boundary observed');}
 finally{const restored=await control('restore');assert.equal(restored.canonical_config_restored,true);for(const socket of sockets)socket.destroy();await new Promise(resolve=>server.close(resolve));}
 const receipt={mode,target,response,commits,captured,events};fs.writeFileSync(out+'/'+label+'-fault.json',JSON.stringify(receipt,null,2));return receipt;
}
